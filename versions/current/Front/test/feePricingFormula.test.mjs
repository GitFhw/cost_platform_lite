import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { parse, compileScript } from "@vue/compiler-sfc";
import { transform } from "esbuild";
import * as operators from "../src/operatorPolicy.js";

const require = createRequire(import.meta.url);
const vue = require("vue");
const filename = new URL("../src/FeePricingFormula.vue", import.meta.url);
const descriptor = parse(fs.readFileSync(filename, "utf8"), { filename: filename.pathname }).descriptor;
const compiled = compileScript(descriptor, { id: "fee-pricing-test" });
const { code } = await transform(compiled.content, { loader: "ts", format: "cjs" });
const validationSource = fs.readFileSync(new URL("../src/costExpressionValidation.ts", import.meta.url), "utf8");
const validationCode = (await transform(validationSource, { loader: "ts", format: "cjs" })).code;
const validationModule = { exports: {} };
new Function("module", "exports", validationCode)(validationModule, validationModule.exports);

function harness(overrides = {}, apiOverrides = {}) {
  const calls = [];
  const notifications = [];
  const ui = {
    ElMessage: Object.fromEntries(["success", "warning", "error"].map((kind) => [kind, (message) => notifications.push({ kind, message })])),
    ElMessageBox: { confirm: async () => true },
  };
  const module = { exports: {} };
  new Function("require", "module", "exports", code)((name) => {
    if (name === "vue") return vue;
    if (name === "element-plus") return ui;
    if (name === "./operatorPolicy.js") return operators;
    if (name === "./costExpressionValidation") return validationModule.exports;
    if (name.endsWith(".vue")) return { default: {} };
    throw new Error(`Unexpected component dependency: ${name}`);
  }, module, module.exports);
  const api = {
    getFormula: async (formulaId) => ({ formulaId, formulaExpr: "V.quantity * 3", returnType: "NUMBER", status: "0" }),
    createFormula: async (payload) => { calls.push({ operation: "createFormula", payload }); },
    testFormula: async (payload) => { calls.push({ operation: "testFormula", payload }); return { result: 30 }; },
    previewRule: async (payload) => { calls.push({ operation: "previewRule", payload }); return { matched: true, amount: 30 }; },
    previewRuleConflict: async (payload) => { calls.push({ operation: "conflicts", payload }); return []; },
    saveRulesBatch: async (payload) => {
      calls.push({ operation: "saveRulesBatch", payload });
      return { sceneId: 1, feeId: 2, fingerprint: "new-fingerprint", rules: payload.rules.map((rule) => ({ ...rule, ruleId: rule.ruleId || 77 })) };
    },
    ...apiOverrides,
  };
  const props = vue.reactive({
    api, sceneId: 1, fee: { feeId: 2, feeName: "装卸费" }, rules: [], formulas: [],
    variables: [{ variableCode: "quantity", variableName: "结算吨数", dataType: "NUMBER" }],
    dictionaries: {}, optionMap: {}, optionLoading: {}, fingerprint: "original-fingerprint", blocked: false,
    ...overrides,
  });
  const events = [];
  const scope = vue.effectScope();
  let exposed;
  const state = scope.run(() => module.exports.default.setup(props, {
    expose: (value) => { exposed = value; }, emit: (...event) => events.push(event),
  }));
  return { state, props, calls, events, notifications, exposed, stop: () => scope.stop() };
}

test("visiting formula maintenance creates no rules or assets", async () => {
  const h = harness();
  try {
    await vue.nextTick();
    assert.equal(h.state.selection.value, "");
    assert.equal(h.calls.length, 0);
    assert.equal(h.exposed.hasUnsavedChanges.value, false);
  } finally { h.stop(); }
});

test("an unsaved formula can be tested with its current expression and applicability", async () => {
  const h = harness();
  try {
    await h.state.addFormulaRule();
    h.state.draft.formulaExpr = "V.quantity * 3";
    h.state.testJson.value = '{"quantity":10}';
    await h.state.test();
    assert.deepEqual(h.calls.map((call) => call.operation), ["testFormula", "previewRule"]);
    assert.equal(h.calls[0].payload.formulaExpr, "V.quantity * 3");
    assert.equal(h.calls[1].payload.rule.amountFormulaCode, "");
    assert.equal(h.calls[1].payload.rule.amountFormula, "V.quantity * 3");
    assert.deepEqual(h.calls[1].payload.inputValues, { quantity: 10 });
    assert.equal(h.exposed.hasUnsavedChanges.value, true);
  } finally { h.stop(); }
});

test("saving a new amount formula tests the expression, creates one asset, and links one FORMULA rule", async () => {
  const h = harness();
  try {
    await h.state.addFormulaRule();
    h.state.draft.formulaExpr = "V.quantity * 3";
    await h.state.save();
    assert.deepEqual(h.calls.map((call) => call.operation), ["testFormula", "createFormula", "conflicts", "saveRulesBatch"]);
    const asset = h.calls.find((call) => call.operation === "createFormula").payload;
    const save = h.calls.find((call) => call.operation === "saveRulesBatch").payload;
    assert.equal(save.rules.length, 1);
    assert.equal(save.rules[0].ruleType, "FORMULA");
    assert.equal(save.rules[0].amountFormulaCode, asset.formulaCode);
    assert.equal(save.rules[0].feeId, 2);
    assert.equal(save.expectedFingerprint, "original-fingerprint");
    assert.equal(h.state.source.value.ruleId, 77);
    assert.equal(h.exposed.hasUnsavedChanges.value, false);
  } finally { h.stop(); }
});

test("a failed rule save retains the created asset and retry does not create a duplicate", async () => {
  let attempts = 0;
  const h = harness({}, {
    saveRulesBatch: async (payload) => {
      attempts++;
      if (attempts === 1) throw new Error("并发配置已变化");
      return { sceneId: 1, feeId: 2, fingerprint: "retry-fingerprint", rules: payload.rules.map((rule) => ({ ...rule, ruleId: 78 })) };
    },
  });
  try {
    await h.state.addFormulaRule();
    h.state.draft.formulaExpr = "V.quantity * 3";
    await h.state.save();
    assert.equal(h.state.assetMode.value, "existing");
    const createdCode = h.state.draft.amountFormulaCode;
    assert.ok(createdCode);
    await h.state.save();
    assert.equal(h.calls.filter((call) => call.operation === "createFormula").length, 1);
    assert.equal(attempts, 2);
    assert.equal(h.state.source.value.ruleId, 78);
    assert.equal(h.state.source.value.amountFormulaCode, createdCode);
  } finally { h.stop(); }
});

test("multiple existing formula rules stay independent and only the selected rule is updated", async () => {
  const rules = [
    { ruleId: 10, ruleCode: "A", ruleName: "甲费率", ruleType: "FORMULA", amountFormulaCode: "FORMULA_A", conditions: [], priority: 100, status: "0" },
    { ruleId: 11, ruleCode: "B", ruleName: "乙费率", ruleType: "FORMULA", amountFormulaCode: "FORMULA_B", conditions: [], priority: 90, status: "0" },
  ];
  const h = harness({ rules, formulas: [{ formulaId: 1, formulaCode: "FORMULA_A", returnType: "NUMBER", status: "0" }, { formulaId: 2, formulaCode: "FORMULA_B", returnType: "NUMBER", status: "0" }] });
  try {
    await h.state.selectRule("11");
    h.state.draft.ruleName = "乙费率调整";
    await h.state.save();
    const save = h.calls.find((call) => call.operation === "saveRulesBatch").payload;
    assert.equal(save.rules.length, 1);
    assert.equal(save.rules[0].ruleId, 11);
    assert.equal(save.rules[0].amountFormulaCode, "FORMULA_B");
    assert.equal(h.props.rules[0].ruleName, "甲费率");
    assert.equal(h.calls.some((call) => call.operation === "createFormula"), false);
  } finally { h.stop(); }
});

test("complex legacy conditions stay protected from conversion in the simple editor", async () => {
  const original = { ruleId: 15, ruleCode: "OLD", ruleType: "FORMULA", amountFormulaCode: "OLD_F", conditionLogic: "OR", conditions: [{ groupNo: 1, variableCode: "cargo", operatorCode: "IN", compareValue: "煤,矿", status: "1" }] };
  const h = harness({ rules: [original] });
  try {
    assert.equal(h.state.complexSource.value, true);
    await h.state.save();
    assert.equal(h.calls.length, 0);
    assert.deepEqual(JSON.parse(JSON.stringify(h.state.source.value)), original);
  } finally { h.stop(); }
});

test("generated samples preserve date, datetime, time, month, numeric and boolean types", () => {
  const h = harness({ variables: [
    { variableCode: "day", dataType: "DATE" },
    { variableCode: "dateTime", dataType: "DATETIME" },
    { variableCode: "clock", dataType: "TIME_OF_DAY" },
    { variableCode: "month", dataType: "YEAR_MONTH" },
    { variableCode: "weight", dataType: "DECIMAL", optionSourceType: "BUSINESS_DICT" },
    { variableCode: "yesNo", dataType: "BOOLEAN", optionSourceType: "BUSINESS_DICT" },
  ], optionMap: { weight: [{ label: "十吨", value: "10" }], yesNo: [{ label: "否", value: "false" }] } });
  try {
    const sample = JSON.parse(h.state.seedSample());
    assert.match(sample.day, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(sample.dateTime, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    assert.match(sample.clock, /^\d{2}:\d{2}:\d{2}$/);
    assert.match(sample.month, /^\d{4}-\d{2}$/);
    assert.equal(sample.weight, 10);
    assert.equal(sample.yesNo, false);
    assert.equal(sample.day.slice(0, 4), String(new Date().getFullYear()));
  } finally { h.stop(); }
});
