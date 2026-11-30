import assert from "node:assert/strict";
import test from "node:test";

import {
  MATRIX_WILDCARD_VALUE,
  createEmptyMatrixRow,
  compareMatrixExecutionOrder,
  isMatrixCompatibleRule,
  matrixConditionSummary,
  matrixColumnsFromVariables,
  matrixRowToRulePayload,
  matrixVariableExclusionReason,
  ruleToMatrixRow,
  isStrictFiniteDecimal,
  validateMatrixRows,
} from "./rateMatrix.js";
import { operatorOptionsForVariable } from "./operatorPolicy.js";

const variables = [
  {
    variableCode: "tradeType",
    variableName: "贸易类型",
    dataType: "STRING",
    optionSourceType: "PLATFORM_DICT",
    dictType: "cost_trade_type",
    options: [
      { label: "外贸", value: "OUT" },
      { label: "内贸", value: "IN" },
      { label: "国内", value: "DOM" },
      { label: "停用", value: "DISABLED", disabled: true },
    ],
    hasOptionSnapshot: true,
    sortNo: 20,
  },
  {
    variableCode: "cargoType",
    variableName: "货类",
    dataType: "STRING",
    optionSourceType: "BUSINESS_MASTER",
    sortNo: 30,
  },
  {
    variableCode: "quantity",
    variableName: "数量",
    dataType: "NUMBER",
    relationType: "TIER_BASIS",
    sortNo: 10,
  },
  {
    variableCode: "occurDate",
    variableName: "作业日期",
    dataType: "DATE",
    optionSourceType: "NONE",
    sortNo: 40,
  },
];

const fixedRule = {
  ruleId: 11,
  ruleCode: "R-OUT",
  ruleName: "外贸费率",
  ruleType: "FIXED_RATE",
  pricingMode: "TYPED",
  conditionLogic: "AND",
  priority: 100,
  quantityVariableCode: "quantity",
  pricingConfig: { rateValue: 12.5 },
  conditions: [
    {
      groupNo: 1,
      operatorCode: "EQ",
      variableCode: "tradeType",
      displayName: "贸易类型",
      compareValue: "OUT",
    },
  ],
};

test("matrix columns include scalar dates and numeric tier roles while protecting remote master dimensions", () => {
  const columns = matrixColumnsFromVariables(variables);
  assert.deepEqual(columns.map((item) => item.variableCode), ["quantity", "tradeType", "occurDate"]);
  assert.equal(columns[1].matrixType, "option");
  assert.deepEqual(columns[1].operators.map((item) => item.value), ["EQ", "IN", "CONTAINS_ANY", "CONTAINS_ALL"]);
});

test("business dictionary keeps dictionary matrix semantics when runtime value is INPUT", () => {
  const columns = matrixColumnsFromVariables([{
    variableCode: "companyCode",
    variableName: "协力公司",
    variableType: "DICT",
    sourceType: "INPUT",
    dataType: "STRING",
    optionSourceType: "BUSINESS_DICT",
    options: [
      { label: "振达", value: "ZHENDA" },
      { label: "德康", value: "DEKANG" },
    ],
    hasOptionSnapshot: true,
  }]);
  assert.equal(columns.length, 1);
  assert.equal(columns[0].matrixType, "option");
  assert.equal(columns[0].optionSourceType, "BUSINESS_DICT");
  assert.deepEqual(columns[0].operators.map((item) => item.value), ["EQ", "IN", "CONTAINS_ANY", "CONTAINS_ALL"]);
});

test("simple fixed rule maps to explicit wildcard cells and round-trips to EQ conditions", () => {
  const columns = matrixColumnsFromVariables(variables);
  const row = ruleToMatrixRow(fixedRule, columns);
  assert.ok(row);
  assert.deepEqual(row.cells.tradeType, { operatorCode: "EQ", value: "OUT" });
  assert.equal(row.cells.missing, undefined);

  const payload = matrixRowToRulePayload(row, columns, { sceneId: 7, feeId: 8 });
  assert.equal(payload.sceneId, 7);
  assert.equal(payload.feeId, 8);
  assert.deepEqual(payload.conditions.map((item) => [item.variableCode, item.operatorCode, item.compareValue]), [
    ["tradeType", "EQ", "OUT"],
  ]);
  assert.equal(payload.pricingConfig.rateValue, 12.5);
});

test("only the explicit ALL token is omitted from persisted conditions", () => {
  const columns = matrixColumnsFromVariables([variables[0]]);
  const row = createEmptyMatrixRow(columns, { ruleCode: "R-ALL", ruleName: "全部", priority: 10 });
  assert.deepEqual(row.cells.tradeType, { operatorCode: "ALL", value: MATRIX_WILDCARD_VALUE });
  const payload = matrixRowToRulePayload(row, columns, { sceneId: 7, feeId: 8 });
  assert.deepEqual(payload.conditions, []);

  row.cells.tradeType = "";
  const invalidPayload = matrixRowToRulePayload(row, columns, { sceneId: 7, feeId: 8 });
  assert.equal(invalidPayload.conditions[0].compareValue, "");
  assert.ok(validateMatrixRows([row], columns).errors.some((item) => item.code === "MISSING_CELL"));
});

test("grouped, tiered and unknown-column rules stay in advanced mode", () => {
  const columns = matrixColumnsFromVariables([variables[0]]);
  assert.equal(isMatrixCompatibleRule({ ...fixedRule, pricingMode: "GROUPED" }, columns), false);
  assert.equal(isMatrixCompatibleRule({ ...fixedRule, ruleType: "TIER_RATE" }, columns), false);
  assert.equal(isMatrixCompatibleRule({
    ...fixedRule,
    conditions: [{ ...fixedRule.conditions[0], variableCode: "cargoType" }],
  }, columns), false);
  assert.equal(ruleToMatrixRow({ ...fixedRule, pricingMode: "GROUPED" }, columns), null);
});

test("dictionary matrix supports IN with multiple active values and round-trips it", () => {
  const columns = matrixColumnsFromVariables([variables[0]]);
  const rule = {
    ...fixedRule,
    conditions: [{ ...fixedRule.conditions[0], operatorCode: "IN", compareValue: "OUT,IN" }],
  };
  assert.equal(isMatrixCompatibleRule(rule, columns), true);
  const row = ruleToMatrixRow(rule, columns);
  assert.deepEqual(row.cells.tradeType, { operatorCode: "IN", value: "OUT,IN" });
  assert.equal(validateMatrixRows([row], columns).errors.length, 0);
  const payload = matrixRowToRulePayload(row, columns, { sceneId: 7, feeId: 8 });
  assert.deepEqual(payload.conditions.map((item) => [item.operatorCode, item.compareValue]), [["IN", "OUT,IN"]]);
});

test("dictionary IN overlap uses set intersection and canonical signatures", () => {
  const columns = matrixColumnsFromVariables([variables[0]]);
  const first = createEmptyMatrixRow(columns, { ruleCode: "R-IN-1", priority: 100 });
  first.cells.tradeType = { operatorCode: "IN", value: "OUT,IN" };
  const sameSet = createEmptyMatrixRow(columns, { ruleCode: "R-IN-2", priority: 100 });
  sameSet.cells.tradeType = { operatorCode: "IN", value: "IN,OUT" };
  const disjoint = createEmptyMatrixRow(columns, { ruleCode: "R-EQ-DISJOINT", priority: 100 });
  disjoint.cells.tradeType = { operatorCode: "EQ", value: "DOM" };
  const duplicateResult = validateMatrixRows([first, sameSet], columns);
  assert.ok(duplicateResult.errors.some((item) => item.code === "DUPLICATE"));
  const disjointResult = validateMatrixRows([first, disjoint], columns);
  assert.equal(disjointResult.errors.length, 0);
});

test("rate summaries translate option labels and operators without exposing stored codes", () => {
  const columns = matrixColumnsFromVariables([variables[0], variables[2]]);
  const row = createEmptyMatrixRow(columns);
  row.cells.tradeType = { operatorCode: "IN", value: "OUT,IN" };
  row.cells.quantity = { comparisons: [
    { operatorCode: "GE", value: "10" },
    { operatorCode: "LT", value: "20" },
  ] };
  const summary = matrixConditionSummary(row, columns);
  assert.equal(summary, "数量：大于等于 10 且 小于 20；贸易类型：属于任一 外贸、内贸");
  assert.equal(summary.includes("OUT"), false);

  row.cells.tradeType = { operatorCode: "IN", value: "REMOVED" };
  assert.equal(matrixConditionSummary(row, [columns[1]]), "贸易类型：属于任一 选项已失效");
  row.cells.tradeType = { operatorCode: "EQ", value: "" };
  assert.equal(matrixConditionSummary(row, [columns[1]]), "贸易类型：等于 待填写");
});

test("rate summaries omit wildcard cells and show all-business rules clearly", () => {
  const columns = matrixColumnsFromVariables([variables[0]]);
  const row = createEmptyMatrixRow(columns);
  assert.equal(matrixConditionSummary(row, columns), "全部业务");
  row.cells.tradeType = { operatorCode: "EQ", value: "OUT" };
  assert.equal(matrixConditionSummary(row, columns), "贸易类型：等于 外贸");
});

test("typed formula results can be scalar conditions while structured date/time values stay protected", () => {
  const columns = matrixColumnsFromVariables([
    {
      variableCode: "formulaAmount",
      variableName: "公式金额",
      dataType: "NUMBER",
      sourceType: "FORMULA_INPUT",
      sortNo: 10,
    },
    {
      variableCode: "workDateRange",
      variableName: "作业日期区间",
      dataType: "DATE_RANGE",
      optionSourceType: "PLATFORM_DICT",
      options: [{ label: "今天", value: "TODAY" }],
      sortNo: 20,
    },
    {
      variableCode: "workTimeRange",
      variableName: "作业时间区间",
      dataType: "TIME_OF_DAY_RANGE",
      optionSourceType: "PLATFORM_DICT",
      options: [{ label: "白班", value: "DAY" }],
      sortNo: 30,
    },
  ]);
  assert.deepEqual(columns.map((column) => [column.variableCode, column.matrixType]), [["formulaAmount", "number"]]);
});

test("scalar temporal data owns the typed matrix editor even with dictionary metadata", () => {
  const columns = matrixColumnsFromVariables([
    {
      variableCode: "workDateTime",
      variableName: "作业时间",
      dataType: "DATETIME",
      optionSourceType: "PLATFORM_DICT",
      dictType: "cost_datetime",
      sortNo: 10,
    },
    {
      variableCode: "workTime",
      variableName: "作业时段",
      dataType: "TIME_OF_DAY_RANGE",
      optionSourceType: "BUSINESS_DICT",
      optionSourceCode: "work_time",
      sortNo: 20,
    },
  ], {
    workDateTime: {
      options: [{ label: "今天", value: "TODAY" }],
      total: 1,
      hasMore: false,
      hasOptionSnapshot: true,
    },
    workTime: {
      options: [{ label: "白班", value: "DAY" }],
      total: 1,
      hasMore: false,
      hasOptionSnapshot: true,
    },
  });
  assert.equal(columns.length, 1);
  assert.equal(columns[0].variableCode, "workDateTime");
  assert.equal(columns[0].matrixType, "datetime");
  assert.ok(columns[0].operators.some((item) => item.value === "BETWEEN"));
});

test("platform dictionary without a complete option snapshot is excluded", () => {
  const variable = {
    variableCode: "platformTradeType",
    variableName: "平台贸易类型",
    dataType: "STRING",
    optionSourceType: "PLATFORM_DICT",
  };
  assert.deepEqual(matrixColumnsFromVariables([variable], {
    platformTradeType: {
      options: [],
      total: 0,
      hasMore: false,
      hasOptionSnapshot: false,
    },
  }), []);
});

test("dictionary variables without any option snapshot are excluded", () => {
  assert.deepEqual(matrixColumnsFromVariables([{
    variableCode: "missingDictionarySnapshot",
    variableName: "缺失字典快照",
    dataType: "STRING",
    optionSourceType: "PLATFORM_DICT",
  }]), []);
});

test("inline dictionary options require an explicit authoritative snapshot marker", () => {
  assert.deepEqual(matrixColumnsFromVariables([{
    variableCode: "inlineWithoutMarker",
    variableName: "未声明快照的内嵌字典",
    dataType: "STRING",
    optionSourceType: "BUSINESS_DICT",
    options: [{ label: "值", value: "VALUE" }],
  }]), []);
});

test("strict finite decimal validation rejects blank and non-numeric values", () => {
  assert.equal(isStrictFiniteDecimal(""), false);
  assert.equal(isStrictFiniteDecimal(" "), false);
  assert.equal(isStrictFiniteDecimal("NaN"), false);
  assert.equal(isStrictFiniteDecimal("Infinity"), false);
  assert.equal(isStrictFiniteDecimal("0x10"), false);
  assert.equal(isStrictFiniteDecimal("1.25"), true);
  assert.equal(isStrictFiniteDecimal(0), true);
});

test("dictionary-backed numeric variables use bounded options instead of numeric input", () => {
  const columns = matrixColumnsFromVariables([{
    variableCode: "numericDict",
    variableName: "数值字典",
    dataType: "NUMBER",
    optionSourceType: "BUSINESS_DICT",
  }], {
    numericDict: {
      options: [{ label: "一", value: "1" }],
      total: 1,
      hasMore: false,
      hasOptionSnapshot: true,
    },
  });
  assert.equal(columns[0]?.matrixType, "option");
  assert.deepEqual(columns[0]?.options, [{ label: "一", value: "1" }]);
});

test("a real dictionary value reserved for the wildcard keeps the column in advanced mode", () => {
  const columns = matrixColumnsFromVariables([{
    variableCode: "reservedCode",
    variableName: "保留字冲突",
    dataType: "STRING",
    optionSourceType: "PLATFORM_DICT",
  }], {
    reservedCode: {
      options: [{ label: "业务值", value: MATRIX_WILDCARD_VALUE }],
      total: 1,
      hasMore: false,
      hasOptionSnapshot: true,
    },
  });
  assert.deepEqual(columns, []);
});

test("a rule whose detail could not be loaded stays in advanced mode", () => {
  const columns = matrixColumnsFromVariables([variables[0]]);
  assert.equal(isMatrixCompatibleRule({
    ...fixedRule,
    matrixDetailUnavailable: true,
    conditions: [],
  }, columns), false);
});

test("invalid numeric cells and disabled dictionary options are blocked", () => {
  const optionColumns = matrixColumnsFromVariables([variables[0]]);
  assert.equal(optionColumns[0].options.find((item) => item.value === "DISABLED")?.disabled, true);
  const disabledRow = createEmptyMatrixRow(optionColumns, { ruleCode: "R-DISABLED", ruleName: "停用" });
  disabledRow.cells.tradeType = "DISABLED";
  assert.ok(validateMatrixRows([disabledRow], optionColumns).errors.some((item) => item.code === "STALE_OPTION"));

  const numericColumns = [{ variableCode: "quantity", variableName: "数量", matrixType: "number", options: [] }];
  const numericRow = createEmptyMatrixRow(numericColumns, { ruleCode: "R-NAN", ruleName: "非法数值" });
  numericRow.cells.quantity = "not-a-number";
  assert.ok(validateMatrixRows([numericRow], numericColumns).errors.some((item) => item.code === "INVALID_NUMBER"));
  numericRow.cells.quantity = "0x10";
  assert.ok(validateMatrixRows([numericRow], numericColumns).errors.some((item) => item.code === "INVALID_NUMBER"));
});

test("historical dictionary values and the structural wildcard stay in advanced mode", () => {
  const columns = matrixColumnsFromVariables([variables[0]]);
  assert.equal(isMatrixCompatibleRule({
    ...fixedRule,
    conditions: [{ ...fixedRule.conditions[0], compareValue: "REMOVED" }],
  }, columns), false);
  assert.equal(isMatrixCompatibleRule({
    ...fixedRule,
    conditions: [{ ...fixedRule.conditions[0], compareValue: MATRIX_WILDCARD_VALUE }],
  }, columns), false);
});

test("duplicate and same-priority wildcard overlaps are blocking conflicts", () => {
  const columns = matrixColumnsFromVariables([variables[0]]);
  const all = createEmptyMatrixRow(columns, { ruleId: 1, ruleCode: "ALL", priority: 100 });
  const specific = createEmptyMatrixRow(columns, { ruleId: 2, ruleCode: "OUT", priority: 100 });
  specific.cells.tradeType = "OUT";
  const duplicate = createEmptyMatrixRow(columns, { ruleId: 3, ruleCode: "ALL-2", priority: 100 });
  const duplicateResult = validateMatrixRows([all, duplicate], columns);
  assert.ok(duplicateResult.errors.some((item) => item.code === "DUPLICATE"));
  const overlapResult = validateMatrixRows([all, specific], columns);
  assert.ok(overlapResult.errors.some((item) => item.code === "OVERLAP"));
});

test("different priorities make an explicit fallback override a warning, not an ambiguous match", () => {
  const columns = matrixColumnsFromVariables([variables[0]]);
  const fallback = createEmptyMatrixRow(columns, { ruleId: 1, ruleCode: "ALL", priority: 10 });
  const specific = createEmptyMatrixRow(columns, { ruleId: 2, ruleCode: "OUT", priority: 100 });
  specific.cells.tradeType = "OUT";
  const result = validateMatrixRows([fallback, specific], columns);
  assert.equal(result.errors.length, 0);
  assert.ok(result.warnings.some((item) => item.code === "PRIORITY_OVERRIDE"));
});

test("plain text is a text input column and does not inherit dictionary operators", () => {
  const columns = matrixColumnsFromVariables([{
    variableCode: "jobRemark",
    variableName: "作业备注",
    dataType: "STRING",
    optionSourceType: "NONE",
    sortNo: 1,
  }]);
  assert.equal(columns[0].matrixType, "text");
  assert.deepEqual(columns[0].operators.map((item) => item.value), ["EQ"]);
  assert.equal(operatorOptionsForVariable({ dataType: "STRING" }).some((item) => item.value === "GT"), false);
});

test("numeric cells preserve the row-level comparison operator in the payload", () => {
  const columns = matrixColumnsFromVariables([{
    variableCode: "quantity",
    variableName: "数量",
    dataType: "NUMBER",
    sortNo: 1,
  }]);
  const row = createEmptyMatrixRow(columns, { ruleCode: "R-GT", ruleName: "大于十" });
  row.cells.quantity = { operatorCode: "GT", value: "10" };
  const validation = validateMatrixRows([row], columns);
  assert.equal(validation.errors.length, 0);
  const payload = matrixRowToRulePayload(row, columns, { sceneId: 7, feeId: 8 });
  assert.deepEqual(payload.conditions.map((item) => [item.operatorCode, item.compareValue]), [["GT", "10"]]);
});

test("numeric interval boundaries distinguish disjoint and overlapping rows", () => {
  const columns = matrixColumnsFromVariables([{
    variableCode: "quantity",
    variableName: "数量",
    dataType: "NUMBER",
    sortNo: 1,
  }]);
  const greaterThanTen = createEmptyMatrixRow(columns, { ruleCode: "R-GT", priority: 100 });
  greaterThanTen.cells.quantity = { operatorCode: "GT", value: "10" };
  const atMostTen = createEmptyMatrixRow(columns, { ruleCode: "R-LE", priority: 100 });
  atMostTen.cells.quantity = { operatorCode: "LE", value: "10" };
  assert.equal(validateMatrixRows([greaterThanTen, atMostTen], columns).errors.length, 0);

  const fromTen = createEmptyMatrixRow(columns, { ruleCode: "R-GE", priority: 100 });
  fromTen.cells.quantity = { operatorCode: "GE", value: "10" };
  assert.ok(validateMatrixRows([fromTen, atMostTen], columns).errors.some((item) => item.code === "OVERLAP"));
});

test("numeric interval comparisons preserve decimal precision beyond safe integers", () => {
  const columns = matrixColumnsFromVariables([{
    variableCode: "quantity",
    variableName: "数量",
    dataType: "NUMBER",
    sortNo: 1,
  }]);
  const first = createEmptyMatrixRow(columns, { ruleCode: "R-9007199254740992", priority: 100 });
  first.cells.quantity = { operatorCode: "EQ", value: "9007199254740992" };
  const second = createEmptyMatrixRow(columns, { ruleCode: "R-9007199254740993", priority: 100 });
  second.cells.quantity = { operatorCode: "EQ", value: "9007199254740993" };
  assert.equal(validateMatrixRows([first, second], columns).errors.length, 0);
});

test("unknown variable metadata fails closed for advanced operators", () => {
  assert.deepEqual(operatorOptionsForVariable({ variableCode: "missingType" }), []);
});

test("date and time variables expose typed advanced comparison operators", () => {
  assert.deepEqual(
    operatorOptionsForVariable({ dataType: "DATE" }).map((item) => item.value),
    ["EQ", "NE", "GT", "GE", "LT", "LE", "BETWEEN", "IS_NULL", "IS_NOT_NULL"],
  );
  assert.deepEqual(
    operatorOptionsForVariable({ dataType: "TIME_OF_DAY" }).map((item) => item.value),
    ["EQ", "NE", "GT", "GE", "LT", "LE", "BETWEEN", "IS_NULL", "IS_NOT_NULL"],
  );
  assert.deepEqual(
    operatorOptionsForVariable({ dataType: "TIMESTAMP" }).map((item) => item.value),
    ["EQ", "NE", "GT", "GE", "LT", "LE", "BETWEEN", "IS_NULL", "IS_NOT_NULL"],
  );
  assert.deepEqual(
    operatorOptionsForVariable({ dataType: "LOCALTIME" }).map((item) => item.value),
    ["EQ", "NE", "GT", "GE", "LT", "LE", "BETWEEN", "IS_NULL", "IS_NOT_NULL"],
  );
});

test("numeric aliases use the same typed matrix policy as NUMBER", () => {
  for (const dataType of ["NUMERIC", "FLOAT", "INT", "INT64", "BIGINT"]) {
    const columns = matrixColumnsFromVariables([{
      variableCode: `amount_${dataType}`,
      variableName: dataType,
      dataType,
    }]);
    assert.equal(columns[0]?.matrixType, "number", dataType);
    assert.deepEqual(columns[0]?.operators.map((item) => item.value), ["EQ", "GT", "GE", "LT", "LE", "BETWEEN"]);
  }
});

test("焦煤和矿石共享一条IN费率，其他货类不在适用集合", () => {
  const columns = matrixColumnsFromVariables([{
    variableCode: "cargo", variableName: "货类", dataType: "STRING", optionSourceType: "BUSINESS_DICT",
    options: [{ value: "COKING_COAL", label: "焦煤" }, { value: "ORE", label: "矿石" }, { value: "OTHER", label: "其他" }],
    hasOptionSnapshot: true,
  }]);
  assert.equal(columns[0].defaultOperator, "IN");
  const row = createEmptyMatrixRow(columns, { ruleCode: "CARGO_3", rateValue: 3, quantityVariableCode: "tonnage" });
  row.cells.cargo = { operatorCode: "IN", value: "COKING_COAL,ORE" };
  assert.equal(validateMatrixRows([row], columns).valid, true);
  const payload = matrixRowToRulePayload(row, columns);
  assert.equal(payload.conditions.length, 1);
  assert.deepEqual(payload.conditions[0].compareValue.split(","), ["COKING_COAL", "ORE"]);
  assert.equal(payload.quantityVariableCode, "tonnage");
  assert.equal(payload.pricingConfig.rateValue, 3);
  // A disjoint cargo row is valid at the same execution position.
  const other = createEmptyMatrixRow(columns, { priority: row.priority, sortNo: row.sortNo });
  other.cells.cargo = { operatorCode: "EQ", value: "OTHER" };
  assert.equal(validateMatrixRows([row, other], columns).valid, true);
});

test("numeric inclusive BETWEEN preserves equal endpoints and rejects reversed or incomplete ranges", () => {
  const columns = matrixColumnsFromVariables([{ variableCode: "weight", dataType: "NUMBER" }]);
  const row = createEmptyMatrixRow(columns);
  for (const value of ["10,20", "10,10", "9007199254740992.01,9007199254740992.02"]) {
    row.cells.weight = { operatorCode: "BETWEEN", value };
    assert.equal(validateMatrixRows([row], columns).valid, true, value);
    assert.equal(matrixRowToRulePayload(row, columns).conditions[0].compareValue, value);
  }
  for (const value of ["20,10", "10,", ",20", "10,20,30", "10,NaN"]) {
    row.cells.weight = { operatorCode: "BETWEEN", value };
    assert.equal(validateMatrixRows([row], columns).valid, false, value);
  }
});

test("multiple comparisons for one number round-trip and preserve each condition metadata", () => {
  const columns = matrixColumnsFromVariables([{ variableCode: "weight", dataType: "NUMBER" }]);
  const source = {
    ...fixedRule, sortNo: 27, remark: "保留的业务说明", effectiveStart: "2026-10-01", customMeta: { owner: "billing" },
    pricingConfig: { rateValue: 3, customRounding: "HALF_UP" },
    conditions: [
      { conditionId: 81, variableCode: "weight", groupNo: 1, sortNo: 30, operatorCode: "GT", compareValue: " 10.00 ", status: "0", remark: "下界" },
      { conditionId: 82, variableCode: "weight", groupNo: 1, sortNo: 40, operatorCode: "LE", compareValue: "20", status: "0", remark: "上界" },
    ],
  };
  assert.equal(isMatrixCompatibleRule(source, columns), true);
  const row = ruleToMatrixRow(source, columns);
  assert.equal(row.cells.weight.comparisons.length, 2);
  assert.equal(validateMatrixRows([row], columns).valid, true);
  row.rateValue = 4;
  const payload = matrixRowToRulePayload(row, columns);
  assert.deepEqual(payload.conditions, source.conditions);
  assert.deepEqual(payload.customMeta, source.customMeta);
  assert.equal(payload.remark, source.remark);
  assert.equal(payload.sortNo, source.sortNo);
  assert.equal(payload.pricingConfig.customRounding, "HALF_UP");
  assert.equal(payload.pricingConfig.rateValue, 4);
  row.cells.weight.comparisons = row.cells.weight.comparisons.slice(1);
  const removedLower = matrixRowToRulePayload(row, columns);
  assert.equal(removedLower.conditions[0].conditionId, 82);
  assert.equal(removedLower.conditions[0].remark, "上界");
});

test("contradictory AND comparisons are blocked instead of silently saving an empty range", () => {
  const columns = matrixColumnsFromVariables([{ variableCode: "weight", dataType: "NUMBER" }]);
  const row = createEmptyMatrixRow(columns);
  row.cells.weight = { comparisons: [{ operatorCode: "GT", value: "20" }, { operatorCode: "LE", value: "10" }] };
  assert.ok(validateMatrixRows([row], columns).errors.some((item) => item.code === "EMPTY_INTERVAL"));
});

test("dates, date times and daily times use typed scalar matrix columns", () => {
  const columns = matrixColumnsFromVariables([
    { variableCode: "day", dataType: "DATE" },
    { variableCode: "at", dataType: "DATETIME" },
    { variableCode: "clock", dataType: "TIME_OF_DAY" },
  ]);
  assert.deepEqual(columns.map((item) => item.matrixType), ["date", "datetime", "time"]);
  const row = createEmptyMatrixRow(columns);
  row.cells.day = { operatorCode: "BETWEEN", value: "2026-10-01,2026-10-31" };
  row.cells.at = { operatorCode: "GE", value: "2026-10-20 12:30:00" };
  row.cells.clock = { operatorCode: "BETWEEN", value: "22:00:00,02:00:00" };
  assert.equal(validateMatrixRows([row], columns).valid, true);
  const payload = matrixRowToRulePayload(row, columns);
  assert.equal(isMatrixCompatibleRule(payload, columns), true);
  assert.deepEqual(ruleToMatrixRow(payload, columns).cells, row.cells);
  row.cells.day.value = "2026-02-30,2026-10-31";
  assert.ok(validateMatrixRows([row], columns).errors.some((item) => item.code === "INVALID_TEMPORAL"));
  row.cells.day.value = "2026-10-31,2026-10-01";
  assert.equal(validateMatrixRows([row], columns).valid, false);
});

test("daily overnight time ranges detect overlap on both sides of midnight", () => {
  const columns = matrixColumnsFromVariables([{ variableCode: "clock", dataType: "TIME" }]);
  const night = createEmptyMatrixRow(columns, { priority: 100 });
  night.cells.clock = { operatorCode: "BETWEEN", value: "22:00:00,02:00:00" };
  const other = createEmptyMatrixRow(columns, { priority: 100 });
  other.cells.clock = { operatorCode: "EQ", value: "01:00:00" };
  assert.ok(validateMatrixRows([night, other], columns).errors.some((item) => item.code === "OVERLAP"));
  other.cells.clock.value = "23:00:00";
  assert.equal(validateMatrixRows([night, other], columns).valid, false);
  other.cells.clock.value = "12:00:00";
  assert.equal(validateMatrixRows([night, other], columns).valid, true);
});

test("overlap resolution follows priority then sortNo, independent of condition specificity", () => {
  const columns = matrixColumnsFromVariables([{ variableCode: "weight", dataType: "NUMBER" }]);
  const earlier = createEmptyMatrixRow(columns, { priority: 100, sortNo: 10 });
  earlier.cells.weight = { operatorCode: "GE", value: "10" };
  const later = createEmptyMatrixRow(columns, { priority: 90, sortNo: 10 });
  later.cells.weight = { operatorCode: "LE", value: "20" };
  let result = validateMatrixRows([earlier, later], columns);
  assert.equal(result.valid, true);
  assert.equal(result.warnings[0].code, "PRIORITY_OVERRIDE");
  later.priority = 100;
  later.sortNo = 20;
  assert.equal(validateMatrixRows([earlier, later], columns).valid, true);
  assert.ok(compareMatrixExecutionOrder(earlier, later) < 0);
  later.sortNo = 10;
  assert.ok(validateMatrixRows([earlier, later], columns).errors.some((item) => item.code === "OVERLAP"));
});

test("inactive rows do not create matching conflicts and inactive source conditions stay protected", () => {
  const columns = matrixColumnsFromVariables([variables[0]]);
  const active = ruleToMatrixRow(fixedRule, columns);
  const inactive = ruleToMatrixRow({ ...fixedRule, ruleId: 12, status: "1" }, columns);
  assert.equal(validateMatrixRows([active, inactive], columns).valid, true);
  assert.equal(matrixRowToRulePayload(inactive, columns).status, "1");
  const inactiveCondition = { ...fixedRule, conditions: [{ ...fixedRule.conditions[0], status: "1", conditionId: 90 }] };
  assert.equal(isMatrixCompatibleRule(inactiveCondition, columns), false);
  assert.equal(ruleToMatrixRow(inactiveCondition, columns), null);
});

test("date metadata and existing condition source order survive matrix rate edits", () => {
  const columns = matrixColumnsFromVariables([{ variableCode: "date", dataType: "DATE" }, variables[0]]);
  const source = {
    ...fixedRule,
    conditions: [
      { conditionId: 2, variableCode: "tradeType", groupNo: 1, sortNo: 90, operatorCode: "IN", compareValue: " OUT,IN ", status: "0", displayName: "历史贸易名" },
      { conditionId: 1, variableCode: "date", groupNo: 1, sortNo: 20, operatorCode: "BETWEEN", compareValue: "2026-10-01,2026-10-31", status: "0", displayName: "作业日期" },
    ],
  };
  const row = ruleToMatrixRow(source, columns);
  assert.ok(row);
  row.rateValue = 5;
  assert.deepEqual(matrixRowToRulePayload(row, columns).conditions, source.conditions);
});

test("unsupported left arrays, zoned instants and structured temporal values are never coerced", () => {
  const columns = matrixColumnsFromVariables([{ variableCode: "date", dataType: "DATE" }]);
  assert.equal(isMatrixCompatibleRule({ ...fixedRule, conditions: [{ variableCode: "date", operatorCode: "EQ", compareValue: "2026-10-01,2026-10-31" }] }, columns), false);
  assert.deepEqual(matrixColumnsFromVariables([
    { variableCode: "instant", dataType: "INSTANT" },
    { variableCode: "zoned", dataType: "ZONEDDATETIME" },
    { variableCode: "range", dataType: "DATE_RANGE" },
    { variableCode: "json", dataType: "JSON" },
    { variableCode: "array", dataType: "ARRAY" },
  ]), []);
});

test("dictionary codes with structural delimiters cannot accidentally broaden an IN condition", () => {
  for (const code of ["COAL,ORE", "COAL，ORE"]) {
    assert.deepEqual(matrixColumnsFromVariables([{
      variableCode: "cargo", dataType: "STRING", optionSourceType: "BUSINESS_DICT", hasOptionSnapshot: true,
      options: [{ label: "组合编码", value: code }, { label: "焦煤", value: "COAL" }, { label: "矿石", value: "ORE" }],
    }]), []);
  }
});

test("a new comparison after removing an original comparison receives no inherited condition ID", () => {
  const columns = matrixColumnsFromVariables([{ variableCode: "weight", dataType: "NUMBER" }]);
  const row = ruleToMatrixRow({ ...fixedRule, conditions: [{ conditionId: 81, variableCode: "weight", operatorCode: "GT", compareValue: "10", status: "0" }] }, columns);
  row.cells.weight = { operatorCode: "LE", value: "20", _sourceIndex: -1 };
  const payload = matrixRowToRulePayload(row, columns);
  assert.equal(payload.conditions.length, 1);
  assert.equal(payload.conditions[0].conditionId, undefined);
  assert.equal(payload.conditions[0].operatorCode, "LE");
  assert.equal(payload.conditions[0].status, "0");
});

test("a numeric tier basis can also be the quantity and a matrix range condition without changing its role", () => {
  const variable = { variableCode: "tonnage", variableName: "结算吨数", dataType: "NUMBER", relationType: "TIER_BASIS" };
  const columns = matrixColumnsFromVariables([variable]);
  assert.equal(columns[0]?.matrixType, "number");
  const row = createEmptyMatrixRow(columns, { quantityVariableCode: "tonnage", rateValue: 3 });
  row.cells.tonnage = { operatorCode: "BETWEEN", value: "10,20" };
  assert.equal(validateMatrixRows([row], columns).valid, true);
  const payload = matrixRowToRulePayload(row, columns);
  assert.equal(payload.quantityVariableCode, "tonnage");
  assert.equal(payload.conditions[0].variableCode, "tonnage");
  assert.equal(variable.relationType, "TIER_BASIS");
  assert.equal(matrixColumnsFromVariables([{ ...variable, relationType: "TIER" }]).length, 1);
});

test("clearing a price stays empty so validation catches it instead of restoring the old value", () => {
  const columns = matrixColumnsFromVariables([{ variableCode: "kind", variableName: "货类", dataType: "STRING", sourceType: "DICT", options: [{ value: "COAL", label: "焦煤" }], hasOptionSnapshot: true }]);
  const source = { ruleCode: "R1", ruleName: "费率", ruleType: "FIXED_RATE", pricingConfig: { rateValue: 3 }, conditions: [] };
  const row = ruleToMatrixRow(source, columns);
  row.rateValue = undefined;
  const payload = matrixRowToRulePayload(row, columns);
  assert.equal(payload.pricingConfig.rateValue, undefined);
  assert.equal(validateMatrixRows([row], columns).valid, false);
});

test("declared formula result types have the same scalar editors and operators as direct inputs", () => {
  for (const [dataType, matrixType] of [["NUMBER", "number"], ["TEXT", "text"], ["BOOLEAN", "boolean"], ["DATE", "date"]]) {
    const variable = { variableCode: "derived", variableType: "FORMULA", sourceType: "FORMULA", dataType };
    const columns = matrixColumnsFromVariables([variable]);
    assert.equal(columns[0]?.matrixType, matrixType, dataType);
    assert.deepEqual(columns[0].operators, operatorOptionsForVariable({ dataType }, "matrix"));
  }
  assert.deepEqual(matrixColumnsFromVariables([{ variableCode: "unknownFormula", sourceType: "FORMULA" }]), []);
});

test("excluded columns expose concrete reasons instead of silently disappearing", () => {
  assert.match(matrixVariableExclusionReason({ variableCode: "json", dataType: "JSON" }), /JSON/);
  assert.match(matrixVariableExclusionReason({ variableCode: "dict", dataType: "STRING", optionSourceType: "BUSINESS_DICT" }), /字典选项/);
  assert.match(matrixVariableExclusionReason({ variableCode: "range", dataType: "DATE_RANGE" }), /区间语义/);
  assert.equal(matrixVariableExclusionReason({ variableCode: "qty", dataType: "NUMBER", relationType: "TIER_BASIS" }), "");
});

test("legacy DICT runtime sources still use their authoritative option snapshot", () => {
  const columns = matrixColumnsFromVariables([{ variableCode: "cargo", dataType: "STRING", sourceType: "DICT" }], {
    cargo: { options: [{ value: "COAL", label: "焦煤" }, { value: "ORE", label: "矿石" }], total: 2, hasOptionSnapshot: true },
  });
  assert.equal(columns[0].matrixType, "option");
  assert.equal(columns[0].defaultOperator, "IN");
});
