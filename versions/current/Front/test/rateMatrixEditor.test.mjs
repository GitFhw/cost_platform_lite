import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { parse, compileScript } from "@vue/compiler-sfc";
import { transform } from "esbuild";
import * as matrix from "../src/rateMatrix.js";

const require = createRequire(import.meta.url);
const vue = require("vue");
const filename = new URL("../src/RateMatrixEditor.vue", import.meta.url);
const descriptor = parse(fs.readFileSync(filename, "utf8"), { filename: filename.pathname }).descriptor;
const compiled = compileScript(descriptor, { id: "rate-matrix-editor-test" });
const { code } = await transform(compiled.content, { loader: "ts", format: "cjs" });
const module = { exports: {} };
new Function("require", "module", "exports", code)((name) => {
  if (name === "vue") return vue;
  if (name === "element-plus/es/locale/lang/zh-cn") return { default: {} };
  if (name === "./rateMatrix.js") return matrix;
  if (name.endsWith(".vue")) return { default: {} };
  throw new Error(`Unexpected component dependency: ${name}`);
}, module, module.exports);

function rows(count = 182) {
  return Array.from({ length: count }, (_, index) => ({
    ruleId: index + 1, ruleCode: `RATE_${index + 1}`, ruleName: `费率${index + 1}`,
    ruleType: "FIXED_RATE", priority: 100, sortNo: index * 10, status: "0",
    quantityVariableCode: "workWeight", rateValue: 1,
    cells: { beginArea: { operatorCode: "EQ", value: `AREA${index + 1}` } },
  }));
}
function harness(source = rows(), onEmit = () => {}) {
  const props = vue.reactive({ rows: source, columns: [], quantityVariables: [], feeOptions: [], advancedRules: [] });
  const events = [];
  const scope = vue.effectScope();
  const state = scope.run(() => module.exports.default.setup(props, {
    expose: () => {},
    emit: (...event) => { events.push(event); onEmit(props, ...event); },
  }));
  return { props, state, events, stop: () => scope.stop() };
}

test("large matrix mounts one page and retains edits across all 182 draft rules", async () => {
  const h = harness();
  try {
    assert.equal(h.state.pageRows.value.length, 10);
    assert.equal(h.state.pageRows.value[0].ruleId, 1);
    h.state.setPriceValue(h.state.pageRows.value[0], 3.25);
    h.state.currentPage.value = 19;
    assert.deepEqual(h.state.pageRows.value.map(row => row.ruleId), [181, 182]);
    assert.equal(h.state.pageRowIndex(1), 181);
    h.state.setPriceValue(h.state.pageRows.value[1], 9.5);
    h.state.setCell(h.state.pageRows.value[1], "beginArea", { operatorCode: "EQ", value: "K3" });
    h.state.currentPage.value = 1;
    assert.equal(h.state.pageRows.value[0].rateValue, 3.25);
    const payloads = h.props.rows.map(row => matrix.matrixRowToRulePayload(row, [
      { variableCode: "beginArea", variableName: "起始货区", matrixType: "text" },
    ]));
    assert.equal(payloads.length, 182, "saving must still include rules outside the visible page");
    assert.equal(payloads[0].pricingConfig.rateValue, 3.25);
    assert.equal(payloads[181].pricingConfig.rateValue, 9.5);
    assert.equal(payloads[181].conditions[0].compareValue, "K3");
    assert.equal(h.props.rows[100].cells.beginArea.value, "AREA101");
    await vue.nextTick();
  } finally { h.stop(); }
});

test("adding or copying a rule reveals it and deleting the final page keeps navigation valid", async () => {
  const h = harness(rows(180));
  try {
    const added = { ...rows(1)[0], ruleId: undefined, ruleCode: "NEW_RATE", sortNo: 9999 };
    h.props.rows.push(added);
    await vue.nextTick();
    assert.equal(h.state.currentPage.value, 19);
    assert.equal(h.state.pageRows.value[0].ruleCode, "NEW_RATE");
    h.props.rows.pop();
    await vue.nextTick();
    assert.equal(h.state.currentPage.value, 18);
    assert.equal(h.state.pageRows.value.length, 10);
    assert.equal(h.state.pageRows.value[9].ruleId, 180);
  } finally { h.stop(); }
});

test("a rule added before opening the dialog is visible on its matching page", () => {
  const source = rows(180);
  source.push({ ...rows(1)[0], ruleId: undefined, ruleCode: "ADDED_FROM_TOOLBAR", sortNo: 9999 });
  const h = harness(source);
  try {
    assert.equal(h.state.currentPage.value, 19);
    assert.equal(h.state.pageRows.value[0].ruleCode, "ADDED_FROM_TOOLBAR");
  } finally { h.stop(); }
});

test("editing a new rule code keeps its row identity and editor focus", () => {
  const source = rows(1);
  source[0].ruleId = undefined;
  const h = harness(source);
  try {
    const originalKey = h.state.matrixRowKey(h.state.pageRows.value[0]);
    h.state.pageRows.value[0].ruleCode = "RENAMED_RATE";
    assert.equal(h.state.matrixRowKey(h.state.pageRows.value[0]), originalKey);
  } finally { h.stop(); }
});

test("moving across a page boundary follows global execution order", () => {
  const h = harness(rows(), (props, event, row, direction) => {
    if (event !== "move") return;
    const ordered = props.rows.slice().sort(matrix.compareMatrixExecutionOrder);
    const target = ordered[ordered.indexOf(row) + direction];
    if (target) [row.sortNo, target.sortNo] = [target.sortNo, row.sortNo];
  });
  try {
    const row = h.state.pageRows.value[9];
    h.state.moveRow(row, 1);
    assert.equal(h.state.currentPage.value, 2);
    assert.equal(h.state.pageRows.value[0].ruleId, 10);
    assert.equal(h.state.pageRowIndex(0), 10);
    h.state.moveRow(row, -1);
    assert.equal(h.state.currentPage.value, 1);
    assert.equal(h.state.pageRows.value[9].ruleId, 10);
    assert.equal(h.props.rows.length, 182);
  } finally { h.stop(); }
});

test("page size changes and a smaller replacement draft do not leave an empty invalid page", async () => {
  const h = harness();
  try {
    h.state.currentPage.value = 19;
    h.state.pageSize.value = 20;
    await vue.nextTick();
    assert.equal(h.state.currentPage.value, 1);
    assert.equal(h.state.pageRows.value.length, 20);
    h.state.currentPage.value = 10;
    h.props.rows = rows(5);
    await vue.nextTick();
    assert.equal(h.state.currentPage.value, 1);
    assert.equal(h.state.pageRows.value.length, 5);
    h.props.rows = [];
    await vue.nextTick();
    assert.equal(h.state.currentPage.value, 1);
    assert.equal(h.state.pageRows.value.length, 0);
  } finally { h.stop(); }
});
