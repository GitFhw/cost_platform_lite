<template>
  <div class="matrix-condition-cell">
    <template v-if="column.matrixType === 'option'">
      <div v-if="hasOperatorSetting && !wildcard" class="matrix-operator-setting">
        <span>{{ operatorLabel(normalized.operatorCode) }}</span>
        <el-popover trigger="click" placement="bottom" :width="210" :persistent="false">
          <template #reference>
            <el-button link :icon="Setting" title="设置此费率行的匹配方式" aria-label="设置匹配方式" />
          </template>
          <el-select :model-value="normalized.operatorCode" @update:model-value="setOperator(0, $event)">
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
        :model-value="wildcard ? [] : optionValues"
        multiple filterable collapse-tags collapse-tags-tooltip
        :remote="column.remoteOptions === true"
        :remote-method="column.remoteOptions === true ? handleRemoteSearch : undefined"
        :loading="column.optionsLoading === true"
        :placeholder="wildcard ? '不限，勾选后任一匹配' : column.remoteOptions ? '输入关键字检索主数据' : '请选择，或勾选不限'"
        @update:model-value="setOptions"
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
              <el-button link :icon="Setting" title="设置此费率行的匹配方式" aria-label="设置匹配方式" />
            </template>
            <el-select :model-value="comparison.operatorCode" @update:model-value="value => setOperator(comparisonIndex, value)">
              <el-option v-for="operator in column.operators || []" :key="operator.value" :label="operator.label" :value="operator.value" />
            </el-select>
          </el-popover>
          <el-button v-if="editableComparisons.length > 1" link type="danger" @click="removeComparison(comparisonIndex)">移除</el-button>
        </div>
        <div :class="{ 'matrix-comparison__range': comparison.operatorCode === 'BETWEEN' }">
          <template v-for="endpoint in (comparison.operatorCode === 'BETWEEN' ? 2 : 1)" :key="endpoint">
            <span v-if="endpoint === 2" class="matrix-range-to">至</span>
            <el-select v-if="column.matrixType === 'boolean'" :model-value="partValue(comparison, endpoint - 1)" placeholder="选择是/否" @update:model-value="value => setValue(comparisonIndex, endpoint - 1, value)">
              <el-option v-for="option in column.options || []" :key="option.value" :label="option.label" :value="option.value" />
            </el-select>
            <el-date-picker
              v-else-if="column.matrixType === 'date' || column.matrixType === 'datetime'"
              :model-value="partValue(comparison, endpoint - 1)"
              :type="pickerType"
              :value-format="pickerFormat"
              :placeholder="comparison.operatorCode === 'BETWEEN' ? (endpoint === 1 ? '起点（含）' : '终点（含）') : '请选择'"
              @update:model-value="value => setValue(comparisonIndex, endpoint - 1, value)"
            />
            <el-time-picker
              v-else-if="column.matrixType === 'time'"
              :model-value="partValue(comparison, endpoint - 1)"
              value-format="HH:mm:ss"
              :placeholder="comparison.operatorCode === 'BETWEEN' ? (endpoint === 1 ? '起点（含）' : '终点（含）') : '请选择时刻'"
              @update:model-value="value => setValue(comparisonIndex, endpoint - 1, value)"
            />
            <el-input
              v-else
              :model-value="partValue(comparison, endpoint - 1)"
              :inputmode="column.matrixType === 'number' ? 'decimal' : 'text'"
              :maxlength="column.maxLength || undefined"
              :placeholder="column.matrixType === 'number' ? (comparison.operatorCode === 'BETWEEN' ? (endpoint === 1 ? '起点（含）' : '终点（含）') : '请输入数值') : '等于此文本'"
              @update:model-value="value => setValue(comparisonIndex, endpoint - 1, value)"
            />
          </template>
        </div>
      </div>
      <small v-if="column.matrixType === 'time' && editableComparisons.some(item => item.operatorCode === 'BETWEEN')" class="matrix-cell-hint">起点晚于终点表示跨午夜，如 22:00 至 02:00</small>
      <el-button v-if="ordered && !wildcard" link type="primary" class="matrix-add-condition" @click="addComparison">+ 同时满足另一个条件</el-button>
    </template>
    <el-checkbox :model-value="wildcard" @update:model-value="setWildcard">不限</el-checkbox>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { Setting } from "@element-plus/icons-vue";
import { operatorLabel } from "./operatorPolicy.js";
import { MATRIX_WILDCARD_OPERATOR, MATRIX_WILDCARD_VALUE, matrixCellComparisons, normalizeMatrixCell } from "./rateMatrix.js";

interface Comparison { operatorCode: string; value: string; _sourceIndex?: number; }
interface Column {
  matrixType?: string;
  dataType?: string;
  maxLength?: number;
  defaultOperator?: string;
  operators?: { value: string; label: string }[];
  options?: { value: string; label: string; disabled?: boolean }[];
  remoteOptions?: boolean;
  optionsComplete?: boolean;
  optionsLoading?: boolean;
}
const props = defineProps<{ modelValue: unknown; column: Column }>();
const emit = defineEmits<{
  (event: "update:modelValue", value: unknown): void;
  (event: "search-options", keyword: string): void;
  (event: "load-more-options"): void;
}>();
const normalized = computed(() => normalizeMatrixCell(props.modelValue));
const wildcard = computed(() => normalized.value.operatorCode === MATRIX_WILDCARD_OPERATOR);
const ordered = computed(() => ["number", "date", "datetime", "time"].includes(props.column.matrixType || ""));
const hasOperatorSetting = computed(() => (props.column.operators?.length || 0) > 1);
const editableComparisons = computed<Comparison[]>(() => wildcard.value
  ? [{ operatorCode: "EQ", value: "" }]
  : matrixCellComparisons(props.modelValue));
const optionValues = computed(() => String(normalized.value.value || "").split(",").map((value: string) => value.trim()).filter(Boolean));
const optionItems = computed(() => {
  const items = [...(props.column.options || [])];
  if (!props.column.remoteOptions) return items;
  const seen = new Set(items.map((item) => String(item.value)));
  optionValues.value.forEach((value) => {
    if (!seen.has(value)) items.push({ value, label: value });
  });
  return items;
});
const optionHint = computed(() => normalized.value.operatorCode === "CONTAINS_ALL"
  ? "完工内容需包含所选全部项目，按完整名称匹配"
  : normalized.value.operatorCode === "CONTAINS_ANY"
  ? "完工内容包含所选任一项目即匹配，支持中英文逗号分隔"
  : "业务值属于所选任意一项即匹配");
const month = computed(() => ["MONTH", "YEAR_MONTH"].includes(props.column.dataType || ""));
const pickerType = computed(() => month.value ? "month" : props.column.matrixType === "datetime" ? "datetime" : "date");
const pickerFormat = computed(() => month.value ? "YYYY-MM" : props.column.matrixType === "datetime" ? "YYYY-MM-DD HH:mm:ss" : "YYYY-MM-DD");

function commit(comparisons: Comparison[]): void {
  emit("update:modelValue", comparisons.length === 1 ? comparisons[0] : { comparisons });
}
function setWildcard(value: boolean): void {
  emit("update:modelValue", value
    ? { operatorCode: MATRIX_WILDCARD_OPERATOR, value: MATRIX_WILDCARD_VALUE }
    : { operatorCode: props.column.defaultOperator || "EQ", value: "" });
}
function setOptions(values: string[]): void {
  // Preserve an existing scalar EQ until the user actually changes the cell.
  const previous = normalized.value.operatorCode;
  const operatorCode = ["CONTAINS_ANY", "CONTAINS_ALL"].includes(previous)
    ? previous : values.length === 1 && previous === "EQ" ? "EQ" : "IN";
  emit("update:modelValue", { operatorCode, value: values.join(",") });
}
function handleRemoteSearch(keyword: string): void {
  emit("search-options", String(keyword || "").trim());
}
function partValue(comparison: Comparison, endpoint: number): string {
  return comparison.operatorCode === "BETWEEN" ? (comparison.value.split(",")[endpoint]?.trim() || "") : comparison.value;
}
function setValue(index: number, endpoint: number, value: unknown): void {
  const comparisons = editableComparisons.value.map(item => ({ ...item }));
  const current = comparisons[index];
  const text = value === null || value === undefined ? "" : String(value);
  if (current.operatorCode === "BETWEEN") {
    const values = [partValue(current, 0), partValue(current, 1)];
    values[endpoint] = text;
    current.value = values.join(",");
  } else current.value = text;
  commit(comparisons);
}
function setOperator(index: number, value: unknown): void {
  const comparisons = editableComparisons.value.map(item => ({ ...item }));
  const current = comparisons[index];
  const next = String(value || "EQ");
  if (current.operatorCode !== next) {
    current.value = next === "BETWEEN" ? current.value + "," : partValue(current, 0);
    current.operatorCode = next;
  }
  commit(comparisons);
}
function addComparison(): void {
  const current = editableComparisons.value.map(item => ({ ...item }));
  // Bind existing conditions by source index so removing one comparison cannot
  // shift its neighbour onto the wrong persisted condition metadata.
  current.push({ operatorCode: "LE", value: "", _sourceIndex: -1 });
  commit(current);
}
function removeComparison(index: number): void {
  commit(editableComparisons.value.filter((_, comparisonIndex) => comparisonIndex !== index));
}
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
.matrix-condition-cell :deep(.el-select), .matrix-condition-cell :deep(.el-input), .matrix-condition-cell :deep(.el-date-editor) { width: 100%; min-width: 0; }
</style>
