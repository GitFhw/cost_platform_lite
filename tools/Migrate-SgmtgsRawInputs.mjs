import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { migrateSgmtgsRawInputs, buildSgmtgsDictionarySql } from "./sgmtgs-equipment-config.mjs";

const baseUrl = process.env.COST_LITE_BASE_URL || "http://127.0.0.1:18081";
if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(baseUrl).hostname)) throw new Error("仅允许迁移本机开发草稿");
async function call(method, route, body) {
  const response = await fetch(baseUrl + route, { method, headers: { "Content-Type": "application/json", ...(process.env.COST_LITE_ADMIN_TOKEN ? { "X-Cost-Lite-Token": process.env.COST_LITE_ADMIN_TOKEN } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const payload = await response.json();
  if (!response.ok || payload.code !== undefined && ![0, 200].includes(payload.code)) throw new Error(payload.msg || payload.message || route);
  return payload.data ?? payload;
}
const health = await call("GET", "/cost/lite/health");
assert.equal(health.databaseName, "cost_platform_lite");
const sceneCode = "SGMTGS_EQUIPMENT_2026";
const scene = (await call("GET", "/cost/scene/list?pageSize=1000")).rows.find(row => row.sceneCode === sceneCode);
assert.ok(scene?.sceneId, "统一场景不存在");
assert.ok(!scene.activeVersionId, "此工具仅用于尚未发布的本地草稿");
assert.equal(String(scene.status), "2", "迁移开始前场景应为草稿");
const sceneId = scene.sceneId;
const variables = (await call("GET", "/cost/variable/list?sceneId=" + sceneId + "&pageSize=1000")).rows;
const fees = (await call("GET", "/cost/fee/list?sceneId=" + sceneId + "&pageSize=1000")).rows;
const feeSnapshots = [];
for (const fee of fees) {
  const batch = await call("GET", "/cost/rule/batch?sceneId=" + sceneId + "&feeId=" + fee.feeId);
  feeSnapshots.push({ ...fee, rules: batch.rules, fingerprint: batch.fingerprint, bindings: await call("GET", "/cost/fee/" + fee.feeId + "/variables") });
}
const configPath = process.argv[2];
if (!configPath) throw new Error("Pass the local equipment draft JSON path as the first argument.");
const fixture = JSON.parse(fs.readFileSync(configPath, "utf8"));
assert.deepEqual(fees.map(fee => fee.feeCode).sort(), fixture.scenes[0].fees.map(fee => fee.feeCode).sort());
const backup = { capturedAt: new Date().toISOString(), baseUrl, scene, variables, fees: feeSnapshots, formulas: await call("GET", "/cost/formula/list?sceneId=" + sceneId + "&pageSize=1000") };
const backupDir = path.join(os.tmpdir(), "cost-lite-sgmtgs-2026");
fs.mkdirSync(backupDir, { recursive: true });
const backupPath = path.join(backupDir, "raw-input-backup-" + Date.now() + ".json");
fs.writeFileSync(backupPath, JSON.stringify(backup, null, 2), "utf8");
console.log("Backup: " + backupPath);
const migrated = migrateSgmtgsRawInputs({ ...fixture, scenes: [{ scene, variables: Object.fromEntries(variables.map(variable => [variable.variableCode, variable])), fees: feeSnapshots }] });
const config = migrated.scenes[0];
execFileSync("docker", ["exec", "-i", "mysql-dev", "sh", "-c", 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql --default-character-set=utf8mb4 --user=root cost_platform_lite'], { input: buildSgmtgsDictionarySql(migrated), stdio: ["pipe", "pipe", "pipe"] });
let migratedRules = 0;
try {
  // 母体变量保存校验要求场景处于可维护状态，迁移结束恢复草稿。
  await call("PUT", "/cost/scene", { ...scene, status: "0" });
  for (const code of ["contentType", "certType"]) {
    const existing = variables.find(variable => variable.variableCode === code);
    if (!existing) await call("POST", "/cost/variable", { ...config.variables[code], sceneId });
    else assert.equal(existing.dictType, config.variables[code].dictType);
  }
  const currentVariables = (await call("GET", "/cost/variable/list?sceneId=" + sceneId + "&pageSize=1000")).rows;
  for (const fee of config.fees) {
    const bindings = fee.variableCodes.map((code, index) => ({ variableId: currentVariables.find(variable => variable.variableCode === code)?.variableId, relationType: "REQUIRED", sortNo: index + 1 }));
    assert.ok(bindings.every(binding => binding.variableId));
    await call("PUT", "/cost/fee/" + fee.feeId + "/variables", bindings);
    const fresh = await call("GET", "/cost/rule/batch?sceneId=" + sceneId + "&feeId=" + fee.feeId);
    assert.equal(fresh.fingerprint, fee.fingerprint, "迁移期间规则已被其他用户修改，停止以保护修改");
    await call("POST", "/cost/rule/batch-save", { sceneId, feeId: fee.feeId, expectedFingerprint: fresh.fingerprint, rules: fee.rules });
    migratedRules += fee.rules.length;
  }
  // 规则与手工绑定都完成后，复用母体删除治理校验清理不再引用的占位要素。
  for (const variable of variables.filter(item => ["hasBaseFee", "hasStoring", "hasLoading"].includes(item.variableCode))) {
    await call("DELETE", "/cost/variable/" + variable.variableId);
  }
} finally {
  await call("PUT", "/cost/scene", { ...scene, status: "2" });
}
const afterVariables = (await call("GET", "/cost/variable/list?sceneId=" + sceneId + "&pageSize=1000")).rows;
assert.ok(afterVariables.every(variable => !["hasBaseFee", "hasStoring", "hasLoading"].includes(variable.variableCode)));
console.log(JSON.stringify({ sceneCode, sceneId, fees: fees.length, rules: migratedRules, variables: afterVariables.length, status: "DRAFT", backupPath }, null, 2));
