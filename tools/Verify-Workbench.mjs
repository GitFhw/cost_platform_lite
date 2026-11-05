import assert from "node:assert/strict";

const args = process.argv.slice(2);
const argument = (name, fallback) => {
  const index = args.indexOf(name);
  return index < 0 ? fallback : args[index + 1];
};
const baseUrl = argument("--base-url", "http://127.0.0.1:18080").replace(/\/$/, "");
const base = new URL(baseUrl);
const mutating = args.includes("--create-fixture");
if (mutating && !["127.0.0.1", "localhost", "[::1]"].includes(base.hostname)) {
  throw new Error("带写入的验收仅允许本机地址；请通过本地开发服务运行。");
}
const token = process.env.COST_LITE_ADMIN_TOKEN;
const report = { baseUrl, checks: [], fixture: null };
async function call(method, path, data) {
  const response = await fetch(baseUrl + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { "X-Cost-Lite-Token": token } : {}) },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  const body = await response.json();
  if (!response.ok || body.code !== undefined && ![0, 200].includes(body.code)) {
    throw new Error(body.msg || body.message || `HTTP ${response.status}`);
  }
  return body.data === undefined ? body : body.data;
}
function checked(name) {
  report.checks.push(name);
  console.log(`PASS ${name}`);
}
async function mustReject(name, action) {
  let rejected = false;
  try { await action(); } catch { rejected = true; }
  assert.ok(rejected, name);
  checked(name);
}
const health = await call("GET", "/cost/lite/health");
assert.equal(health.service, "UP");
assert.equal(health.database, "UP");
checked(`health: ${health.databaseProduct}`);
const types = await call("GET", "/cost/dictionary/options?types=cost_variable_data_type");
for (const type of ["DATE", "DATETIME", "TIME_OF_DAY"]) {
  assert.ok(types.cost_variable_data_type.some((item) => item.value === type), `missing ${type}`);
}
checked("date/time editor dictionaries");
if (!mutating) {
  console.log(JSON.stringify(report, null, 2));
  process.exit(0);
}

const cargoOptions = await call("GET", "/cost/dictionary/options?types=cost_workbench_demo_cargo");
assert.ok(cargoOptions.cost_workbench_demo_cargo?.some((item) => item.value === "COAL"),
  "请先在开发库执行 tools/fixtures/workbench-dictionary-<database>.sql");
const suffix = new Date().toISOString().replace(/\D/g, "").slice(0, 17);
const sceneCode = `WB_ACCEPT_${suffix}`;
await call("POST", "/cost/scene", {
  sceneCode, sceneName: "工作台验收：货类矩阵与金额公式", businessDomain: "PORT",
  sceneType: "CONTRACT", defaultObjectDimension: "ORDER", status: "0", remark: "自动验收示例；与真实业务配置隔离",
});
const scenes = await call("GET", `/cost/scene/list?sceneCode=${sceneCode}&pageSize=200`);
const sceneId = scenes.rows.find((item) => item.sceneCode === sceneCode)?.sceneId;
assert.ok(sceneId, "created scene");
report.fixture = { sceneId, sceneCode };
console.log(`FIXTURE ${JSON.stringify(report.fixture)}`);

async function createFee(feeCode, feeName, sortNo) {
  await call("POST", "/cost/fee", { sceneId, feeCode, feeName, unitCode: "吨", objectDimension: "ORDER", status: "0", sortNo });
  const fees = await call("GET", `/cost/fee/list?sceneId=${sceneId}&pageSize=200`);
  return fees.rows.find((item) => item.feeCode === feeCode).feeId;
}
const matrixFeeId = await createFee("CARGO_RATE", "货类同价费率表", 1);
const formulaFeeId = await createFee("AMOUNT_FORMULA", "金额公式示例", 2);
const variableSpecs = [
  { variableCode: "cargoType", variableName: "货类", variableType: "DICT", sourceType: "DICT", dataType: "STRING", optionSourceType: "PLATFORM_DICT", optionSourceCode: "cost_workbench_demo_cargo", dictType: "cost_workbench_demo_cargo" },
  { variableCode: "quantity", variableName: "结算吨数", variableType: "NUMBER", dataType: "NUMBER" },
  { variableCode: "operationDate", variableName: "作业日期", variableType: "DATE", dataType: "DATE" },
];
for (const spec of variableSpecs) {
  await call("POST", "/cost/variable", { sceneId, sourceType: "INPUT", requiredFlag: "0", status: "0", scaleNum: 2, ...spec });
}
const variables = (await call("GET", `/cost/variable/list?sceneId=${sceneId}&pageSize=200`)).rows;
const bindings = variables.map((variable, index) => ({ variableId: variable.variableId, relationType: "REQUIRED", sortNo: index + 1 }));
await call("PUT", `/cost/fee/${matrixFeeId}/variables`, bindings);
await call("PUT", `/cost/fee/${formulaFeeId}/variables`, bindings.filter((binding) =>
  binding.variableId === variables.find((variable) => variable.variableCode === "quantity").variableId));
const empty = await call("GET", `/cost/rule/batch?sceneId=${sceneId}&feeId=${matrixFeeId}`);
const rule = {
  sceneId, feeId: matrixFeeId, ruleCode: "CARGO_SAME_RATE", ruleName: "焦煤或矿石，10至20吨，10月作业",
  ruleType: "FIXED_RATE", conditionLogic: "AND", quantityVariableCode: "quantity", pricingMode: "TYPED",
  pricingConfig: { rateValue: 3 }, status: "0", priority: 100, sortNo: 10,
  conditions: [
    { sceneId, variableCode: "cargoType", operatorCode: "IN", compareValue: "COAL,ORE", groupNo: 1, sortNo: 1, status: "0" },
    { sceneId, variableCode: "quantity", operatorCode: "GE", compareValue: "10", groupNo: 1, sortNo: 2, status: "0" },
    { sceneId, variableCode: "quantity", operatorCode: "LT", compareValue: "20", groupNo: 1, sortNo: 3, status: "0" },
    { sceneId, variableCode: "operationDate", operatorCode: "BETWEEN", compareValue: "2026-10-01,2026-10-31", groupNo: 1, sortNo: 4, status: "0" },
  ],
};
let batch = await call("POST", "/cost/rule/batch-save", { sceneId, feeId: matrixFeeId, rules: [rule], expectedFingerprint: empty.fingerprint });
assert.equal(batch.rules.length, 1);
assert.equal(batch.rules[0].conditions.length, 4);
checked("atomic matrix save and typed condition reload");
const stale = batch.fingerprint;
batch = await call("POST", "/cost/rule/batch-save", {
  sceneId, feeId: matrixFeeId, expectedFingerprint: batch.fingerprint,
  rules: [{ ...batch.rules[0], pricingConfig: { rateValue: 4 } }],
});
await mustReject("stale fingerprint rejected", () => call("POST", "/cost/rule/batch-save", {
  sceneId, feeId: matrixFeeId, rules: [rule], expectedFingerprint: stale,
}));
await mustReject("later invalid row rejects whole batch", () => call("POST", "/cost/rule/batch-save", {
  sceneId, feeId: matrixFeeId, expectedFingerprint: batch.fingerprint,
  rules: [
    { ...batch.rules[0], pricingConfig: { rateValue: 99 } },
    { ...rule, ruleCode: "INVALID_SECOND_ROW", quantityVariableCode: "notBound" },
  ],
}));
batch = await call("GET", `/cost/rule/batch?sceneId=${sceneId}&feeId=${matrixFeeId}`);
assert.equal(Number(batch.rules[0].pricingConfig.rateValue), 4);
assert.equal(batch.rules.length, 1);
checked("failed batch leaves original rate unchanged");
batch = await call("POST", "/cost/rule/batch-save", {
  sceneId, feeId: matrixFeeId, rules: [{ ...batch.rules[0], pricingConfig: { rateValue: 3 } }], expectedFingerprint: batch.fingerprint,
});

const formulaCode = "QUANTITY_TIMES_THREE";
await call("POST", "/cost/formula", {
  sceneId, formulaCode, formulaName: "结算吨数乘三", formulaExpr: "V.quantity * 3",
  businessFormula: "结算吨数 × 3", returnType: "NUMBER", status: "0", assetType: "FORMULA",
});
const formulaBatch = await call("GET", `/cost/rule/batch?sceneId=${sceneId}&feeId=${formulaFeeId}`);
await call("POST", "/cost/rule/batch-save", {
  sceneId, feeId: formulaFeeId, expectedFingerprint: formulaBatch.fingerprint,
  rules: [{ sceneId, feeId: formulaFeeId, ruleCode: "FORMULA_DEFAULT", ruleName: "默认金额公式",
    ruleType: "FORMULA", amountFormulaCode: formulaCode, pricingMode: "TYPED", conditionLogic: "AND",
    status: "0", priority: 100, sortNo: 10, conditions: [], pricingConfig: {} }],
});
checked("amount formula asset and fee binding");

async function simulate(name, feeId, values, amount) {
  const result = await call("POST", "/cost/run/simulation/execute", {
    sceneId, feeId, billMonth: "2026-10", includeExplain: true,
    inputJson: JSON.stringify({ bizNo: name, objectCode: name, ...values }),
  });
  const amountTotal = Number(result.result?.amountTotal);
  assert.equal(amountTotal, amount, `${name}: ${JSON.stringify(result)}`);
  checked(name);
}
const businessInput = { quantity: 10, operationDate: "2026-10-20" };
await simulate("coal matches same rate", matrixFeeId, { ...businessInput, cargoType: "COAL" }, 30);
await simulate("ore matches same rate", matrixFeeId, { ...businessInput, cargoType: "ORE" }, 30);
await simulate("other cargo does not match", matrixFeeId, { ...businessInput, cargoType: "OTHER" }, 0);
await simulate("exclusive upper quantity boundary", matrixFeeId, { ...businessInput, cargoType: "COAL", quantity: 20 }, 0);
await simulate("date outside range does not match", matrixFeeId, { ...businessInput, cargoType: "COAL", operationDate: "2026-11-01" }, 0);
await simulate("formula returns final amount without multiplying twice", formulaFeeId, { quantity: 10 }, 30);
await call("POST", "/cost/publish", { sceneId, publishDesc: "工作台自动验收：矩阵与金额公式", activateNow: true });
await simulate("published matrix gives same amount", matrixFeeId, { ...businessInput, cargoType: "ORE" }, 30);
await simulate("published formula gives same amount", formulaFeeId, { quantity: 10 }, 30);
checked("publish and active snapshot round trip");
console.log(JSON.stringify(report, null, 2));
