import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildSgmtgsDictionarySql } from "./sgmtgs-equipment-config.mjs";

const configPath = process.argv[2];
if (!configPath) throw new Error("Pass the local equipment draft JSON path as the first argument.");
const baseUrl = (process.env.COST_LITE_BASE_URL || "http://127.0.0.1:18081").replace(/\/$/, "");
const base = new URL(baseUrl);
if (!["127.0.0.1", "localhost", "[::1]"].includes(base.hostname)) {
  throw new Error("设备草稿只允许导入本机轻量计费开发服务。");
}
const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
if (config.scenes.length !== 1 || config.scenes[0]?.scene?.sceneCode !== "SGMTGS_EQUIPMENT_2026") {
  throw new Error("SGMTGS 设备外付导入必须使用唯一场景 SGMTGS_EQUIPMENT_2026。");
}
const token = process.env.COST_LITE_ADMIN_TOKEN;
const checks = [];
const managedScenes = new Map();
function checked(name) {
  checks.push(name);
  console.log(`PASS ${name}`);
}
async function call(method, route, body) {
  const response = await fetch(`${baseUrl}${route}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { "X-Cost-Lite-Token": token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let result;
  try { result = await response.json(); } catch { throw new Error(`${method} ${route} 返回非JSON，HTTP ${response.status}`); }
  if (!response.ok || result.code !== undefined && ![0, 200].includes(result.code)) {
    throw new Error(result.msg || result.message || `${method} ${route} HTTP ${response.status}`);
  }
  return result.data === undefined ? result : result.data;
}
function tableRows(result) {
  return result.rows || result.data?.rows || [];
}
function normalizedRule(rule) {
  return {
    ruleCode: rule.ruleCode,
    ruleName: rule.ruleName || "",
    ruleType: rule.ruleType,
    conditionLogic: rule.conditionLogic || "AND",
    quantityVariableCode: rule.quantityVariableCode || "",
    pricingMode: rule.pricingMode || "TYPED",
    rateValue: Number(rule.pricingConfig?.rateValue ?? rule.pricingConfig?.unitPrice),
    prerequisiteFeeCodes: [...(rule.pricingConfig?.prerequisiteFeeCodes || [])].sort(),
    prerequisiteMode: rule.pricingConfig?.prerequisiteMode || "ANY",
    status: String(rule.status ?? "0"),
    priority: Number(rule.priority ?? 0),
    conditions: (rule.conditions || []).map((condition) => [
      condition.variableCode,
      condition.operatorCode,
      String(condition.compareValue ?? ""),
      Number(condition.groupNo ?? 1),
    ]).sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right))),
  };
}
function assertSameRule(actual, expected) {
  assert.deepEqual(normalizedRule(actual), normalizedRule(expected), `existing rule drift: ${expected.ruleCode}`);
}
async function setSceneStatus(sceneId, scenePayload, status) {
  await call("PUT", "/cost/scene", { ...scenePayload, sceneId, status });
}

const health = await call("GET", "/cost/lite/health");
assert.equal(health.service, "UP");
assert.equal(health.database, "UP");
assert.equal(health.databaseName, "cost_platform_lite");
checked(`local database: ${health.databaseProduct}/${health.databaseName}`);

const dictionarySql = buildSgmtgsDictionarySql(config);
execFileSync("docker", [
  "exec", "-i", "mysql-dev", "sh", "-c",
  'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql --default-character-set=utf8mb4 --user=root cost_platform_lite',
], { input: dictionarySql, stdio: ["pipe", "pipe", "pipe"] });
const dictionaryTypes = Object.keys(config.dictionaries || {}).join(",");
const dictionaryOptions = await call("GET", `/cost/dictionary/options?types=${encodeURIComponent(dictionaryTypes)}`);
for (const [dictType, entries] of Object.entries(config.dictionaries)) {
  const found = new Set((dictionaryOptions[dictType] || []).map((entry) => String(entry.value)));
  for (const [, value] of entries) assert.ok(found.has(String(value)), `${dictType}:${value} missing after local dictionary upsert`);
}
checked(`${Object.keys(config.dictionaries).length} translated business dictionaries`);

const allSceneRows = tableRows(await call("GET", "/cost/scene/list?pageSize=1000"));
try {
for (const sceneConfig of config.scenes) {
  const { scene: scenePayload } = sceneConfig;
  let scene = allSceneRows.find((row) => row.sceneCode === scenePayload.sceneCode);
  const legacyScenes = allSceneRows.filter((row) => sceneConfig.legacySceneCodes?.includes(row.sceneCode));
  const otherManagedScenes = legacyScenes.filter((row) => row.sceneCode !== scenePayload.sceneCode);
  if (scene && otherManagedScenes.length) {
    throw new Error(`唯一场景已存在，但仍有旧版分场景未合并：${otherManagedScenes.map((row) => row.sceneCode).join(", ")}`);
  }
  if (!scene && legacyScenes.length) {
    assert.equal(legacyScenes.length, 1, "发现多条旧版分场景草稿，无法在不丢失费目关系的情况下自动合并");
    const legacy = legacyScenes[0];
    await call("PUT", "/cost/scene", { ...scenePayload, sceneId: legacy.sceneId, status: "2" });
    checked(`migrated partial scene ${legacy.sceneCode} to ${scenePayload.sceneCode} (sceneId ${legacy.sceneId})`);
  }
  scene = tableRows(await call("GET", `/cost/scene/list?sceneCode=${encodeURIComponent(scenePayload.sceneCode)}&pageSize=1000`))
    .find((row) => row.sceneCode === scenePayload.sceneCode);
  if (!scene) {
    await call("POST", "/cost/scene", { ...scenePayload, status: "0" });
  } else {
    assert.equal(scene.businessDomain, scenePayload.businessDomain, `${scenePayload.sceneCode} has a different owner domain`);
    assert.equal(scene.orgCode, scenePayload.orgCode, `${scenePayload.sceneCode} has a different owner organization`);
  }
  const sceneRows = tableRows(await call("GET", `/cost/scene/list?sceneCode=${encodeURIComponent(scenePayload.sceneCode)}&pageSize=1000`));
  scene = sceneRows.find((row) => row.sceneCode === scenePayload.sceneCode);
  assert.ok(scene?.sceneId, `scene ${scenePayload.sceneCode} was not persisted`);
  const sceneId = scene.sceneId;
  managedScenes.set(sceneId, scenePayload);
  if (String(scene.status) !== "0") await setSceneStatus(sceneId, scenePayload, "0");

  const currentVariables = tableRows(await call("GET", `/cost/variable/list?sceneId=${sceneId}&pageSize=1000`));
  for (const [variableCode, spec] of Object.entries(sceneConfig.variables)) {
    const existing = currentVariables.find((row) => row.variableCode === variableCode);
    const payload = { ...spec, sceneId, variableCode, variableName: spec.variableName, precisionScale: spec.dataType === "NUMBER" ? 6 : undefined };
    if (existing) {
      assert.equal(existing.dataType, spec.dataType, `${variableCode} has a different data type`);
      assert.equal(existing.dictType || "", spec.dictType || "", `${variableCode} has a different display dictionary`);
    } else {
      await call("POST", "/cost/variable", payload);
    }
  }
  const variables = tableRows(await call("GET", `/cost/variable/list?sceneId=${sceneId}&pageSize=1000`));
  const variableByCode = new Map(variables.map((variable) => [variable.variableCode, variable]));

  const existingFees = tableRows(await call("GET", `/cost/fee/list?sceneId=${sceneId}&pageSize=1000`));
  const feeIds = new Map();
  for (const feeConfig of sceneConfig.fees) {
    let fee = existingFees.find((row) => row.feeCode === feeConfig.feeCode);
    if (!fee) {
      await call("POST", "/cost/fee", {
        sceneId,
        feeCode: feeConfig.feeCode,
        feeName: feeConfig.feeName,
        unitCode: feeConfig.unitCode,
        feeCategory: feeConfig.feeCategory,
        objectDimension: feeConfig.objectDimension,
        sortNo: feeConfig.sortNo,
        status: feeConfig.status,
        scopeDescription: feeConfig.pricingHint,
      });
      const freshFees = tableRows(await call("GET", `/cost/fee/list?sceneId=${sceneId}&pageSize=1000`));
      fee = freshFees.find((row) => row.feeCode === feeConfig.feeCode);
    }
    assert.ok(fee?.feeId, `fee ${feeConfig.feeCode} was not persisted`);
    assert.equal(fee.feeName, feeConfig.feeName, `${feeConfig.feeCode} has a different name`);
    feeIds.set(feeConfig.feeCode, fee.feeId);
    const bindings = [...new Set(feeConfig.variableCodes)].map((code, index) => {
      const variable = variableByCode.get(code);
      assert.ok(variable?.variableId, `fee ${feeConfig.feeCode} refers to missing variable ${code}`);
      return { variableId: variable.variableId, relationType: "REQUIRED", sortNo: index + 1 };
    });
    await call("PUT", `/cost/fee/${fee.feeId}/variables`, bindings);
  }

  let totalRuleCount = 0;
  for (const feeConfig of sceneConfig.fees) {
    const feeId = feeIds.get(feeConfig.feeCode);
    const current = await call("GET", `/cost/rule/batch?sceneId=${sceneId}&feeId=${feeId}`);
    const currentRules = current.rules || [];
    const byCode = new Map(currentRules.map((rule) => [rule.ruleCode, rule]));
    const missing = [];
    for (const rule of feeConfig.rules) {
      const existing = byCode.get(rule.ruleCode);
      if (existing) assertSameRule(existing, rule);
      else missing.push({
        sceneId,
        feeId,
        ...rule,
        conditions: (rule.conditions || []).map((condition) => ({ ...condition, sceneId })),
      });
    }
    if (missing.length) {
      await call("POST", "/cost/rule/batch-save", {
        sceneId,
        feeId,
        expectedFingerprint: current.fingerprint,
        rules: [...currentRules, ...missing],
      });
    }
    totalRuleCount += feeConfig.rules.length;
  }
  await setSceneStatus(sceneId, scenePayload, "2");
  checked(`${scenePayload.sceneCode}: ${sceneConfig.fees.length} fees, ${totalRuleCount} managed rules, draft only`);
}
} catch (error) {
  for (const [sceneId, scenePayload] of managedScenes) {
    try { await setSceneStatus(sceneId, scenePayload, "2"); } catch { /* keep the original import failure */ }
  }
  throw error;
}

const finalScenes = tableRows(await call("GET", "/cost/scene/list?pageSize=1000"));
const manifest = config.scenes.map(({ scene }) => {
  const found = finalScenes.find((row) => row.sceneCode === scene.sceneCode);
  return { sceneCode: scene.sceneCode, sceneName: scene.sceneName, sceneId: found?.sceneId, status: found?.status };
});
const managedSceneCodes = new Set(config.scenes.flatMap(({ legacySceneCodes = [], scene }) => [scene.sceneCode, ...legacySceneCodes]));
const persistedManagedScenes = finalScenes.filter((row) => managedSceneCodes.has(row.sceneCode));
assert.equal(persistedManagedScenes.length, 1, "SGMTGS 设备外付最终必须只有一个统一场景");
for (const entry of manifest) assert.equal(String(entry.status), "2", `${entry.sceneCode} must remain a draft`);
const reportPath = process.env.COST_LITE_IMPORT_REPORT || path.join(os.tmpdir(), "cost-lite-sgmtgs-2026", "import-report.json");
fs.mkdirSync(path.dirname(reportPath), { recursive: true });
fs.writeFileSync(reportPath, `${JSON.stringify({ configurationCode: config.configurationCode, baseUrl, scenes: manifest, omissions: config.omissions, importedAt: new Date().toISOString() }, null, 2)}\n`, "utf8");
checked(`verified one unified unpublished draft scene with ${manifest.length} scene configuration`);
console.log(JSON.stringify({ checks, reportPath, scenes: manifest }, null, 2));
