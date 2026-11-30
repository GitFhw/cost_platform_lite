import assert from "node:assert/strict";
import test from "node:test";
import { normalizedOptionSourceType } from "./operatorPolicy.js";
import { matrixColumnsFromVariables, ruleToMatrixRow, matrixRowToRulePayload, matrixConditionSummary, validateMatrixRows } from "./rateMatrix.js";

test("legacy zero-work dictionaries with NONE source remain editable matrix dimensions", () => {
  const variables = [
    { variableCode: "workProject", variableName: "作业项目", dictType: "cost_sgmtgs_work_project" },
    { variableCode: "isksFlag", variableName: "是否矿三", dictType: "cost_sgmtgs_yes_no" },
    { variableCode: "workUnit", variableName: "完工证计量单位", dictType: "cost_sgmtgs_work_unit" },
  ].map(variable => ({ ...variable, variableType: "DICT", dataType: "STRING", optionSourceType: "NONE", sourceType: "MANUAL_REQUIRED", variableSourceType: "DICT" }));
  const state = Object.fromEntries([
    ["workProject", [{ label: "铲车零工", value: "665089828246167685" }]],
    ["isksFlag", [{ label: "是", value: "Y" }, { label: "否", value: "N" }]],
    ["workUnit", [{ label: "小时", value: "HOUR" }, { label: "次", value: "TIME" }]],
  ].map(([code, options]) => [code, { options, total: options.length, hasOptionSnapshot: true }]));
  variables.forEach(variable => assert.equal(normalizedOptionSourceType(variable), "PLATFORM_DICT"));
  const columns = matrixColumnsFromVariables(variables, state);
  assert.equal(columns.length, 3);
  const rule = { ruleType: "FIXED_RATE", quantityVariableCode: "workWeight", pricingConfig: { rateValue: 105 }, conditions: [
    { variableCode: "workProject", operatorCode: "EQ", compareValue: "665089828246167685" },
    { variableCode: "isksFlag", operatorCode: "IN", compareValue: "Y,N" },
    { variableCode: "workUnit", operatorCode: "EQ", compareValue: "HOUR" },
  ] };
  const row = ruleToMatrixRow(rule, columns);
  assert.ok(row);
  assert.equal(validateMatrixRows([row], columns).valid, true);
  assert.match(matrixConditionSummary(row, columns), /作业项目：等于 铲车零工/);
  assert.match(matrixConditionSummary(row, columns), /是否矿三：属于任一 是、否/);
  assert.deepEqual(matrixRowToRulePayload(row, columns).conditions.map(c => [c.variableCode, c.operatorCode, c.compareValue]), rule.conditions.map(c => [c.variableCode, c.operatorCode, c.compareValue]));
  assert.equal(matrixColumnsFromVariables(variables).length, 0, "missing dictionary snapshots still fail closed");
});

test("content membership and prerequisite configuration round-trip without becoming advanced rules", () => {
  const columns = matrixColumnsFromVariables([{ variableCode: "contentType", variableName: "完工内容", dataType: "STRING", dictType: "content", options: [{ label: "攒垛", value: "攒垛" }, { label: "装车", value: "装车" }], hasOptionSnapshot: true }]);
  const rule = { ruleType: "FIXED_RATE", quantityVariableCode: "workWeight", pricingConfig: { rateValue: 0.65, prerequisiteFeeCodes: ["BASE"], prerequisiteMode: "ANY" }, conditions: [{ variableCode: "contentType", operatorCode: "CONTAINS_ANY", compareValue: "攒垛" }] };
  const row = ruleToMatrixRow(rule, columns);
  assert.ok(row);
  assert.deepEqual(matrixRowToRulePayload(row, columns).pricingConfig, rule.pricingConfig);
  assert.match(matrixConditionSummary(row, columns), /包含任一项目 攒垛/);
  const other = ruleToMatrixRow({ ...rule, conditions: [{ variableCode: "contentType", operatorCode: "CONTAINS_ALL", compareValue: "装车" }] }, columns);
  assert.equal(validateMatrixRows([row, other], columns).valid, false, "one business record may contain both disjoint selected sets");
});
