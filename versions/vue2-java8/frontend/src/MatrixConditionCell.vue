<template>

  <div class="matrix-condition-cell">
    <template v-if="column.matrixType === 'option'">
      <div v-if="hasOperatorSetting && !wildcard" class="matrix-operator-setting">
        <span>{{ operatorLabel(normalized.operatorCode) }}</span>
        <el-popover trigger="click" placement="bottom" :width="210" :persistent="false">
          <template #reference>
            <el-button link icon="el-icon-setting" title="设置此费率行的匹配方式" aria-label="设置匹配方式" />
          </template>
          <el-select :value="normalized.operatorCode" @input="setOperator(0, $event)">
            <el-option
              v-for="operator in column.operators || []"
              :key="operator.value"
              :label="operator.label"
              :value="operator.value"
              :disabled="operator.value === 'EQ' && optionValues.length > 1"
            />
          </el-select>
        </el-popover>
      </div>
      <el-select
        :value="wildcard ? [] : optionValues"
        multiple filterable collapse-tags collapse-tags-tooltip
        :remote="column.remoteOptions === true"
        :remote-method="column.remoteOptions === true ? handleRemoteSearch : undefined"
        :loading="column.optionsLoading === true"
        :placeholder="wildcard ? '不限，勾选后任一匹配' : column.remoteOptions ? '输入关键字检索主数据' : '请选择，或勾选不限'"
        @input="setOptions"
      >
        <el-option v-for="option in optionItems" :key="option.value" :label="option.label" :value="option.value" :disabled="option.disabled === true" />
      </el-select>
      <el-button v-if="column.remoteOptions && !column.optionsComplete && !wildcard" link type="primary"
        :loading="column.optionsLoading === true" @click="emit('load-more-options')">加载更多</el-button>
      <small v-if="!wildcard" class="matrix-cell-hint">{{ optionHint }}</small>
    </template>
    <template v-else>
      <div v-for="(comparison, comparisonIndex) in editableComparisons" :key="comparisonIndex" class="matrix-comparison">
        <div v-if="ordered" class="matrix-comparison__operator">
          <span v-if="!wildcard">{{ operatorLabel(comparison.operatorCode) }}</span>
          <el-popover v-if="hasOperatorSetting && !wildcard" trigger="click" placement="bottom" :width="210" :persistent="false">
            <template #reference>
              <el-button link icon="el-icon-setting" title="设置此费率行的匹配方式" aria-label="设置匹配方式" />
            </template>
            <el-select :value="comparison.operatorCode" @input="value => setOperator(comparisonIndex, value)">
              <el-option v-for="operator in column.operators || []" :key="operator.value" :label="operator.label" :value="operator.value" />
            </el-select>
          </el-popover>
          <el-button v-if="editableComparisons.length > 1" link type="danger" @click="removeComparison(comparisonIndex)">移除</el-button>
        </div>
        <div :class="{ 'matrix-comparison__range': comparison.operatorCode === 'BETWEEN' }">
          <span v-for="endpoint in (comparison.operatorCode === 'BETWEEN' ? 2 : 1)" :key="endpoint">
            <span v-if="endpoint === 2" class="matrix-range-to">至</span>
            <el-select v-if="column.matrixType === 'boolean'" :value="partValue(comparison, endpoint - 1)" placeholder="选择是/否" @input="value => setValue(comparisonIndex, endpoint - 1, value)">
              <el-option v-for="option in column.options || []" :key="option.value" :label="option.label" :value="option.value" />
            </el-select>
            <el-date-picker
              v-else-if="column.matrixType === 'date' || column.matrixType === 'datetime'"
              :value="partValue(comparison, endpoint - 1)"
              :type="pickerType"
              :value-format="pickerFormat"
              :placeholder="comparison.operatorCode === 'BETWEEN' ? (endpoint === 1 ? '起点（含）' : '终点（含）') : '请选择'"
              @input="value => setValue(comparisonIndex, endpoint - 1, value)"
            />
            <el-time-picker
              v-else-if="column.matrixType === 'time'"
              :value="partValue(comparison, endpoint - 1)"
              value-format="HH:mm:ss"
              :placeholder="comparison.operatorCode === 'BETWEEN' ? (endpoint === 1 ? '起点（含）' : '终点（含）') : '请选择时刻'"
              @input="value => setValue(comparisonIndex, endpoint - 1, value)"
            />
            <el-input
              v-else
              :value="partValue(comparison, endpoint - 1)"
              :inputmode="column.matrixType === 'number' ? 'decimal' : 'text'"
              :maxlength="column.maxLength || undefined"
              :placeholder="column.matrixType === 'number' ? (comparison.operatorCode === 'BETWEEN' ? (endpoint === 1 ? '起点（含）' : '终点（含）') : '请输入数值') : '等于此文本'"
              @input="value => setValue(comparisonIndex, endpoint - 1, value)"
            />
          </span>
        </div>
      </div>
      <small v-if="column.matrixType === 'time' && editableComparisons.some(item => item.operatorCode === 'BETWEEN')" class="matrix-cell-hint">起点晚于终点表示跨午夜，如 22:00 至 02:00</small>
      <el-button v-if="ordered && !wildcard" link type="primary" class="matrix-add-condition" @click="addComparison">+ 同时满足另一个条件</el-button>
    </template>
    <el-checkbox :value="wildcard" @input="setWildcard">不限</el-checkbox>
  </div>

</template>
<script>
import { defineComponent as _defineComponent } from "@vue/composition-api";
import { computed } from "@vue/composition-api";
import { Setting } from "./icons";
import { operatorLabel } from "./operatorPolicy.js";
import { MATRIX_WILDCARD_OPERATOR, MATRIX_WILDCARD_VALUE, matrixCellComparisons, normalizeMatrixCell } from "./rateMatrix.js";
var stdin_default = /* @__PURE__ */ _defineComponent({
  components: { Setting },
  model: { prop: "modelValue", event: "update:modelValue" },
  __name: "MatrixConditionCell",
  props: {
    modelValue: { type: null, required: true },
    column: { type: Object, required: true }
  },
  emits: ["update:modelValue", "search-options", "load-more-options"],
  setup(__props, { expose: __expose, emit: __emit }) {
    const props = __props;
    const emit = __emit;
    const normalized = computed(() => normalizeMatrixCell(props.modelValue));
    const wildcard = computed(() => normalized.value.operatorCode === MATRIX_WILDCARD_OPERATOR);
    const ordered = computed(() => ["number", "date", "datetime", "time"].includes(props.column.matrixType || ""));
    const hasOperatorSetting = computed(() => (props.column.operators?.length || 0) > 1);
    const editableComparisons = computed(() => wildcard.value ? [{ operatorCode: "EQ", value: "" }] : matrixCellComparisons(props.modelValue));
    const optionValues = computed(() => String(normalized.value.value || "").split(",").map((value) => value.trim()).filter(Boolean));
    const optionItems = computed(() => {
      const items = [...props.column.options || []];
      if (!props.column.remoteOptions) return items;
      const seen = new Set(items.map((item) => String(item.value)));
      optionValues.value.forEach((value) => {
        if (!seen.has(value)) items.push({ value, label: value });
      });
      return items;
    });
    const optionHint = computed(() => normalized.value.operatorCode === "CONTAINS_ALL" ? "完工内容需包含所选全部项目，按完整名称匹配" : normalized.value.operatorCode === "CONTAINS_ANY" ? "完工内容包含所选任一项目即匹配，支持中英文逗号分隔" : "业务值属于所选任意一项即匹配");
    const month = computed(() => ["MONTH", "YEAR_MONTH"].includes(props.column.dataType || ""));
    const pickerType = computed(() => month.value ? "month" : props.column.matrixType === "datetime" ? "datetime" : "date");
    const pickerFormat = computed(() => month.value ? "yyyy-MM" : props.column.matrixType === "datetime" ? "yyyy-MM-dd HH:mm:ss" : "yyyy-MM-dd");
    function commit(comparisons) {
      emit("update:modelValue", comparisons.length === 1 ? comparisons[0] : { comparisons });
    }
    function setWildcard(value) {
      emit("update:modelValue", value ? { operatorCode: MATRIX_WILDCARD_OPERATOR, value: MATRIX_WILDCARD_VALUE } : { operatorCode: props.column.defaultOperator || "EQ", value: "" });
    }
    function setOptions(values) {
      const previous = normalized.value.operatorCode;
      const operatorCode = ["CONTAINS_ANY", "CONTAINS_ALL"].includes(previous) ? previous : values.length === 1 && previous === "EQ" ? "EQ" : "IN";
      emit("update:modelValue", { operatorCode, value: values.join(",") });
    }
    function handleRemoteSearch(keyword) {
      emit("search-options", String(keyword || "").trim());
    }
    function partValue(comparison, endpoint) {
      return comparison.operatorCode === "BETWEEN" ? comparison.value.split(",")[endpoint]?.trim() || "" : comparison.value;
    }
    function setValue(index, endpoint, value) {
      const comparisons = editableComparisons.value.map((item) => ({ ...item }));
      const current = comparisons[index];
      const text = value === null || value === void 0 ? "" : String(value);
      if (current.operatorCode === "BETWEEN") {
        const values = [partValue(current, 0), partValue(current, 1)];
        values[endpoint] = text;
        current.value = values.join(",");
      } else current.value = text;
      commit(comparisons);
    }
    function setOperator(index, value) {
      const comparisons = editableComparisons.value.map((item) => ({ ...item }));
      const current = comparisons[index];
      const next = String(value || "EQ");
      if (current.operatorCode !== next) {
        current.value = next === "BETWEEN" ? current.value + "," : partValue(current, 0);
        current.operatorCode = next;
      }
      commit(comparisons);
    }
    function addComparison() {
      const current = editableComparisons.value.map((item) => ({ ...item }));
      current.push({ operatorCode: "LE", value: "", _sourceIndex: -1 });
      commit(current);
    }
    function removeComparison(index) {
      commit(editableComparisons.value.filter((_, comparisonIndex) => comparisonIndex !== index));
    }
    const __returned__ = { props, emit, normalized, wildcard, ordered, hasOperatorSetting, editableComparisons, optionValues, optionItems, optionHint, month, pickerType, pickerFormat, commit, setWildcard, setOptions, handleRemoteSearch, partValue, setValue, setOperator, addComparison, removeComparison, get Setting() {
      return Setting;
    }, get operatorLabel() {
      return operatorLabel;
    } };
    Object.defineProperty(__returned__, "__isScriptSetup", { enumerable: false, value: true });
    return __returned__;
  }
});
export {
  stdin_default as default
};

</script>
<style scoped>

.matrix-condition-cell, .matrix-comparison { display: grid; gap: 6px; }
.matrix-operator-setting { min-height: 22px; display: flex; align-items: center; gap: 4px; color: var(--el-text-color-secondary); font-size: 12px; }
.matrix-comparison { padding-bottom: 6px; }
.matrix-comparison + .matrix-comparison { border-top: 1px dashed var(--el-border-color); padding-top: 8px; }
.matrix-comparison__operator { min-height: 22px; display: flex; gap: 4px; align-items: center; color: var(--el-text-color-secondary); font-size: 12px; }
.matrix-comparison__range { display: grid; grid-template-columns: minmax(0, 1fr); gap: 4px; }
.matrix-cell-hint, .matrix-range-to { color: var(--el-text-color-secondary); font-size: 11px; }
.matrix-add-condition { justify-self: start; font-size: 12px; }
.matrix-condition-cell ::v-deep .el-select, .matrix-condition-cell ::v-deep .el-input, .matrix-condition-cell ::v-deep .el-date-editor { width: 100%; min-width: 0; }

</style>
