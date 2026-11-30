<template>

  <section class="formula-calculator" :class="{ 'is-disabled': disabled }">
    <div class="formula-calculator__workspace">
      <div class="formula-calculator__editor-column">
        <div class="formula-calculator__display" aria-live="polite">
          <span>计算表达式</span>
          <strong>{{ modelValue || "0" }}</strong>
          <small>{{ resultText ? `试算结果：${resultText}` : "点按“试算”查看结果" }}</small>
        </div>
        <textarea
          ref="expressionInput"
          class="formula-calculator__expression"
          :value="modelValue"
          :placeholder="placeholder"
          :disabled="disabled"
          spellcheck="false"
          rows="2"
          aria-label="公式表达式"
          @input="handleInput"
          @click="captureSelection"
          @keyup="captureSelection"
          @select="captureSelection"
          @blur="captureSelection"
        />
        <div v-if="String(modelValue || '').trim() && validationResult.issues.length" class="formula-calculator__validation is-warning" role="alert">
          <div class="formula-calculator__validation-head">
            <strong>预检查发现 {{ validationResult.issues.length }} 项问题</strong>
            <span>点击问题可定位到表达式</span>
          </div>
          <button
            v-for="(issue, index) in validationResult.issues"
            :key="`${issue.message}-${issue.start}`"
            type="button"
            class="formula-calculator__issue"
            @mousedown.prevent
            @click="focusIssue(issue)"
          ><b>{{ index + 1 }}.</b><span>{{ issue.message }}</span><em>定位</em></button>
        </div>
        <div v-else-if="String(modelValue || '').trim()" class="formula-calculator__validation is-success" role="status">
          表达式预检查通过；试算仍会由服务端验证函数、数据类型和计算结果。
        </div>
        <div class="formula-calculator__helpers">
          <div class="formula-calculator__helper-head">
            <strong>常用公式函数</strong>
            <span>点击插入到光标位置</span>
          </div>
          <div class="formula-calculator__function-list">
            <button
              v-for="key in functionKeys"
              :key="key.label"
              type="button"
              class="formula-calculator__function-key"
              :title="key.title"
              :disabled="disabled"
              @mousedown.prevent
              @click="runKey(key)"
            >{{ key.label }}</button>
          </div>
        </div>
        <div class="formula-calculator__helpers formula-calculator__comparisons">
          <div class="formula-calculator__helper-head">
            <strong>条件运算</strong>
            <span>用于 if(条件, 成立值, 不成立值)</span>
          </div>
          <div class="formula-calculator__function-list">
            <button
              v-for="key in compareKeys"
              :key="key.label"
              type="button"
              class="formula-calculator__function-key"
              :title="key.title || key.token"
              :disabled="disabled"
              @mousedown.prevent
              @click="runKey(key)"
            >{{ key.label }}</button>
          </div>
        </div>
        <div class="formula-calculator__variables">
          <div class="formula-calculator__helper-head">
            <strong>可用要素</strong>
            <span>插入 {{ namespace }}.要素编码</span>
          </div>
          <input
            v-model="variableSearch"
            class="formula-calculator__search"
            type="search"
            placeholder="搜索要素名称或编码"
            :disabled="disabled"
          />
          <div v-if="filteredVariables.length" class="formula-calculator__variable-list">
            <button
              v-for="variable in filteredVariables"
              :key="variable.variableCode"
              type="button"
              class="formula-calculator__variable-key"
              :disabled="disabled"
              :title="`${variable.variableName || variable.variableCode} · ${namespace}.${variable.variableCode}`"
              @mousedown.prevent
              @click="insertVariable(variable)"
            >
              <span>{{ variable.variableName || variable.variableCode }}</span>
              <code>{{ namespace }}.{{ variable.variableCode }}</code>
            </button>
          </div>
          <div v-else class="formula-calculator__empty">没有匹配的要素；可以直接输入 I.字段编码。</div>
        </div>
      </div>

      <div class="formula-calculator__keypad" aria-label="公式计算器按键">
        <div v-for="(row, rowIndex) in keypadRows" :key="rowIndex" class="formula-calculator__key-row">
          <button
            v-for="key in row"
            :key="key.label"
            type="button"
            class="formula-calculator__key"
            :class="[`is-${key.tone || 'number'}`]"
            :title="key.title || key.token"
            :disabled="disabled"
            @mousedown.prevent
            @click="runKey(key)"
          >{{ key.label }}</button>
        </div>
        <button
          v-if="showEvaluateButton"
          type="button"
          class="formula-calculator__key formula-calculator__evaluate"
          :disabled="disabled || !String(modelValue || '').trim() || validationResult.issues.length > 0"
          :title="validationResult.issues.length ? '请先点击上方问题定位并修正表达式' : '按服务端公式引擎试算当前内容'"
          @mousedown.prevent
          @click="emit('evaluate')"
        >试算</button>
      </div>
    </div>
    <p class="formula-calculator__hint">运算符和函数按公式语言生成标准表达式；试算由服务端执行，和正式计费使用同一套计算规则。</p>
  </section>

</template>
<script>
import { defineComponent as _defineComponent } from "@vue/composition-api";
import { computed, ref } from "@vue/composition-api";
import { validateCostExpression } from "./costExpressionValidation";
var stdin_default = /* @__PURE__ */ _defineComponent({
  model: { prop: "modelValue", event: "update:modelValue" },
  __name: "FormulaCalculatorEditor",
  props: {
    modelValue: { type: String, required: false, default: "" },
    variables: { type: Array, required: false, default: () => [] },
    availableVariableCodes: { type: Array, required: false, default: () => [] },
    feeCodes: { type: Array, required: false, default: () => [] },
    namespace: { type: String, required: false, default: "V" },
    namespaceScope: { type: String, required: false, default: "V,C,I,F,T" },
    placeholder: { type: String, required: false, default: "点按计算器或直接输入算式，例如：V.quantity * 2.5" },
    resultText: { type: String, required: false, default: "" },
    showEvaluateButton: { type: Boolean, required: false, default: true },
    disabled: { type: Boolean, required: false, default: false }
  },
  emits: ["update:modelValue", "evaluate", "variable-inserted"],
  setup(__props, { expose: __expose, emit: __emit }) {
    const props = __props;
    const emit = __emit;
    const expressionInput = ref();
    const variableSearch = ref("");
    const lastSelection = ref({ start: props.modelValue.length, end: props.modelValue.length });
    const validationResult = computed(() => validateCostExpression({
      expression: props.modelValue,
      namespaceScope: props.namespaceScope,
      variableCodes: props.availableVariableCodes.length ? props.availableVariableCodes : props.variables.map((item) => String(item.variableCode || "")),
      feeCodes: props.feeCodes,
      validateVariableRefs: true,
      validateFeeRefs: true
    }));
    const filteredVariables = computed(() => {
      const keyword = variableSearch.value.trim().toLocaleLowerCase();
      return props.variables.filter((item) => item.variableCode).filter((item) => !keyword || [item.variableCode, item.variableName].some((value) => String(value || "").toLocaleLowerCase().includes(keyword))).slice(0, 40);
    });
    const keypadRows = [
      [
        { label: "AC", action: "clear", tone: "utility", title: "清空算式" },
        { label: "⌫", action: "backspace", tone: "utility", title: "删除光标前一个字符" },
        { label: "(", token: "(" },
        { label: ")", token: ")" }
      ],
      [
        { label: "7", token: "7" },
        { label: "8", token: "8" },
        { label: "9", token: "9" },
        { label: "÷", token: "/", tone: "operator", title: "除法 /" }
      ],
      [
        { label: "4", token: "4" },
        { label: "5", token: "5" },
        { label: "6", token: "6" },
        { label: "×", token: "*", tone: "operator", title: "乘法 *" }
      ],
      [
        { label: "1", token: "1" },
        { label: "2", token: "2" },
        { label: "3", token: "3" },
        { label: "−", token: "-", tone: "operator", title: "减法 -" }
      ],
      [
        { label: "0", token: "0" },
        { label: ".", token: "." },
        { label: "%", token: "%", title: "取余" },
        { label: "+", token: "+", tone: "operator", title: "加法" }
      ]
    ];
    const compareKeys = [
      { label: "<", token: " < " },
      { label: "≤", token: " <= " },
      { label: ">", token: " > " },
      { label: "≥", token: " >= " },
      { label: "=", token: " == ", title: "比较相等" },
      { label: "≠", token: " != ", title: "比较不相等" },
      { label: "且", token: " && " },
      { label: "或", token: " || " }
    ];
    const functionKeys = [
      { label: "如果", token: "if(, , )", title: "if(条件, 成立值, 不成立值)", cursorOffset: 3 },
      { label: "最大值", token: "max(, )", title: "max(数值1, 数值2)", cursorOffset: 4 },
      { label: "最小值", token: "min(, )", title: "min(数值1, 数值2)", cursorOffset: 4 },
      { label: "四舍五入", token: "round(, 2)", title: "round(数值, 小数位)", cursorOffset: 6 },
      { label: "取首个非空", token: "coalesce(, )", title: "coalesce(值1, 值2)", cursorOffset: 9 },
      { label: "区间判断", token: "between(, , )", title: "between(数值, 下限, 上限)", cursorOffset: 8 }
    ];
    function captureSelection(event) {
      const target = event?.target || expressionInput.value;
      if (!target) return;
      lastSelection.value = { start: target.selectionStart, end: target.selectionEnd };
    }
    function focusIssue(issue) {
      const input = expressionInput.value;
      if (!input) return;
      const start = Math.min(issue.start, props.modelValue.length);
      const end = Math.min(Math.max(issue.end, start + 1), props.modelValue.length);
      input.focus();
      input.setSelectionRange(start, end);
      input.scrollIntoView({ block: "nearest", behavior: "smooth" });
      lastSelection.value = { start, end };
    }
    function insertionRange() {
      const input = expressionInput.value;
      if (input && document.activeElement === input) {
        return { start: input.selectionStart, end: input.selectionEnd };
      }
      return {
        start: Math.min(lastSelection.value.start, props.modelValue.length),
        end: Math.min(lastSelection.value.end, props.modelValue.length)
      };
    }
    function replaceSelection(text, cursorOffset = text.length) {
      if (props.disabled) return;
      const { start, end } = insertionRange();
      const nextValue = `${props.modelValue.slice(0, start)}${text}${props.modelValue.slice(end)}`;
      emit("update:modelValue", nextValue);
      const cursor = start + cursorOffset;
      lastSelection.value = { start: cursor, end: cursor };
      requestAnimationFrame(() => {
        const input = expressionInput.value;
        if (!input) return;
        input.focus();
        input.setSelectionRange(cursor, cursor);
      });
    }
    function handleInput(event) {
      const input = event.target;
      emit("update:modelValue", input.value);
      captureSelection(event);
    }
    function runKey(key) {
      if (props.disabled) return;
      if (key.action === "clear") {
        emit("update:modelValue", "");
        lastSelection.value = { start: 0, end: 0 };
        requestAnimationFrame(() => expressionInput.value?.focus());
        return;
      }
      if (key.action === "backspace") {
        const { start: selectedStart, end } = insertionRange();
        const start = selectedStart === end ? Math.max(0, selectedStart - 1) : selectedStart;
        const nextValue = `${props.modelValue.slice(0, start)}${props.modelValue.slice(end)}`;
        emit("update:modelValue", nextValue);
        lastSelection.value = { start, end: start };
        requestAnimationFrame(() => {
          expressionInput.value?.focus();
          expressionInput.value?.setSelectionRange(start, start);
        });
        return;
      }
      if (key.token !== void 0) replaceSelection(key.token, key.cursorOffset);
    }
    function insertVariable(variable) {
      replaceSelection(`${props.namespace}.${variable.variableCode}`);
      emit("variable-inserted", variable);
    }
    const __returned__ = { props, emit, expressionInput, variableSearch, lastSelection, validationResult, filteredVariables, keypadRows, compareKeys, functionKeys, captureSelection, focusIssue, insertionRange, replaceSelection, handleInput, runKey, insertVariable };
    Object.defineProperty(__returned__, "__isScriptSetup", { enumerable: false, value: true });
    return __returned__;
  }
});
export {
  stdin_default as default
};

</script>
<style scoped>

.formula-calculator {
  border: 1px solid #dcdfe6;
  border-radius: 8px;
  background: #fff;
  overflow: hidden;
}
.formula-calculator__workspace {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 252px;
  gap: 12px;
  padding: 10px;
}
.formula-calculator__editor-column { min-width: 0; }
.formula-calculator__display {
  min-height: 60px;
  padding: 7px 10px;
  border-radius: 7px;
  background: #f3f6fa;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  justify-content: center;
  gap: 3px;
  color: #667085;
}
.formula-calculator__display span { align-self: flex-start; font-size: 12px; }
.formula-calculator__display strong {
  max-width: 100%;
  color: #182230;
  font: 600 16px/1.4 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  overflow-wrap: anywhere;
  text-align: right;
}
.formula-calculator__display small { align-self: flex-start; font-size: 11px; }
.formula-calculator__expression {
  width: 100%;
  min-height: 64px;
  margin-top: 7px;
  padding: 8px 10px;
  resize: vertical;
  border: 1px solid #c0c4cc;
  border-radius: 6px;
  color: #1f2937;
  background: #fff;
  font: 14px/1.65 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  outline: none;
}
.formula-calculator__expression:focus { border-color: #409eff; box-shadow: 0 0 0 2px rgb(64 158 255 / 12%); }
.formula-calculator__expression::placeholder { color: #a8abb2; font: 13px/1.6 "Microsoft YaHei", sans-serif; }
.formula-calculator__validation {
  margin-top: 7px;
  padding: 8px 10px;
  border: 1px solid transparent;
  border-radius: 6px;
  font-size: 12px;
  line-height: 1.5;
}
.formula-calculator__validation.is-warning { border-color: #f3d19e; background: #fdf6ec; color: #8a5a14; }
.formula-calculator__validation.is-success { border-color: #c2e7b0; background: #f0f9eb; color: #4f7a38; }
.formula-calculator__validation-head { display: flex; justify-content: space-between; gap: 8px; margin-bottom: 3px; }
.formula-calculator__validation-head span { color: #a16207; }
.formula-calculator__issue {
  display: flex;
  width: 100%;
  gap: 6px;
  padding: 3px 0;
  border: 0;
  color: inherit;
  background: transparent;
  text-align: left;
  cursor: pointer;
}
.formula-calculator__issue b { flex: 0 0 auto; }
.formula-calculator__issue span { flex: 1; }
.formula-calculator__issue em { flex: 0 0 auto; color: #1677d2; font-style: normal; }
.formula-calculator__issue:hover em { text-decoration: underline; }
.formula-calculator__helpers, .formula-calculator__variables { margin-top: 9px; }
.formula-calculator__comparisons { margin-top: 7px; }
.formula-calculator__helper-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 5px; }
.formula-calculator__helper-head strong { color: #344054; font-size: 12px; }
.formula-calculator__helper-head span { color: #98a2b3; font-size: 11px; }
.formula-calculator__function-list { display: flex; flex-wrap: wrap; gap: 6px; }
.formula-calculator__function-key {
  border: 1px solid #d9e6f5;
  border-radius: 5px;
  padding: 4px 7px;
  color: #35689a;
  background: #f5f9ff;
  font-size: 12px;
  cursor: pointer;
}
.formula-calculator__function-key:hover { border-color: #409eff; color: #1677d2; }
.formula-calculator__search {
  width: 100%;
  height: 30px;
  margin-bottom: 7px;
  padding: 0 9px;
  border: 1px solid #dcdfe6;
  border-radius: 5px;
  outline: none;
  color: #344054;
  font-size: 12px;
}
.formula-calculator__search:focus { border-color: #409eff; }
.formula-calculator__variable-list { display: flex; flex-wrap: wrap; gap: 5px; max-height: 86px; overflow: auto; align-content: flex-start; }
.formula-calculator__variable-key {
  display: grid;
  gap: 1px;
  max-width: 100%;
  padding: 4px 7px;
  border: 1px solid #e4e7ed;
  border-radius: 5px;
  color: #344054;
  background: #fff;
  text-align: left;
  cursor: pointer;
}
.formula-calculator__variable-key:hover { border-color: #409eff; background: #f5f9ff; }
.formula-calculator__variable-key span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; }
.formula-calculator__variable-key code { color: #98a2b3; font-size: 10px; }
.formula-calculator__empty { padding: 8px 0; color: #98a2b3; font-size: 12px; }
.formula-calculator__keypad { display: flex; flex-direction: column; gap: 6px; }
.formula-calculator__key-row { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
.formula-calculator__key {
  min-width: 0;
  height: 36px;
  border: 0;
  border-radius: 7px;
  background: #f0f2f6;
  color: #344054;
  font-size: 15px;
  cursor: pointer;
  transition: background .12s ease, transform .12s ease;
}
.formula-calculator__key:hover { background: #e4e9f1; }
.formula-calculator__key:active { transform: translateY(1px); }
.formula-calculator__key.is-operator { color: #1769aa; background: #eaf3ff; font-size: 19px; }
.formula-calculator__key.is-utility { color: #475467; background: #f5f6f8; font-size: 13px; }
.formula-calculator__evaluate { height: 38px; color: #fff; background: #409eff; font-weight: 600; }
.formula-calculator__evaluate:hover { background: #337ecc; }
.formula-calculator__hint { margin: 0; padding: 0 10px 8px; color: #98a2b3; font-size: 11px; }
.formula-calculator.is-disabled { opacity: .65; }
.formula-calculator button:disabled { cursor: not-allowed; opacity: .55; }
@media (max-width: 760px) {
  .formula-calculator__workspace { grid-template-columns: minmax(0, 1fr); }
  .formula-calculator__keypad { display: grid; grid-template-columns: 1fr; }
  .formula-calculator__key { height: 38px; }
}

</style>
