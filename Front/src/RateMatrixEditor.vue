<template>
  <div class="rate-matrix-editor" v-loading="loading">
    <div class="rate-matrix-toolbar">
      <div class="rate-matrix-toolbar__summary">
        <strong>费率表</strong>
        <span>{{ rows.length }} 行 · {{ columns.length }} 个条件要素</span>
      </div>
      <div class="rate-matrix-toolbar__actions">
        <el-checkbox v-model="showTechnical">规则明细</el-checkbox>
        <el-button type="primary" plain :disabled="saving || disabled" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" @click="emit('add')">新增费率</el-button>
      </div>
    </div>
    <el-alert v-if="!columns.length" title="当前没有条件要素，新增的费率对全部业务生效。可在费目中绑定条件要素后维护分项费率。" type="info" :closable="false" />
    <el-table :data="pageRows" :row-key="matrixRowKey" border stripe max-height="56vh" class="rate-matrix-table" :class="{ 'rate-matrix-table--disabled': disabled || saving }" empty-text="点击“新增费率”并填写适用条件">
      <el-table-column fixed="left" label="匹配顺序" width="108">
        <template #default="{ row, $index }">
          <div class="rate-matrix-order">
            <strong>{{ pageRowIndex($index) + 1 }}</strong>
            <el-button link :disabled="pageRowIndex($index) === 0" aria-label="上移费率" title="向前匹配" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" @click="moveRow(row, -1)">↑</el-button>
            <el-button link :disabled="pageRowIndex($index) === orderedRows.length - 1" aria-label="下移费率" title="向后匹配" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" @click="moveRow(row, 1)">↓</el-button>
          </div>
        </template>
      </el-table-column>
      <el-table-column v-if="showTechnical" label="规则编码" width="180">
        <template #default="{ row }"><el-input v-model="row.ruleCode" maxlength="64" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" @change="emit('change', row)" /></template>
      </el-table-column>
      <el-table-column v-if="showTechnical" label="规则名称" width="180">
        <template #default="{ row }"><el-input v-model="row.ruleName" maxlength="128" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" @change="emit('change', row)" /></template>
      </el-table-column>
      <el-table-column v-if="showTechnical" label="优先级（大者先）" width="150">
        <template #default="{ row }"><el-input-number v-model="row.priority" :min="0" :max="999999" :precision="0" controls-position="right" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" @change="emit('change', row)" /></template>
      </el-table-column>
      <el-table-column v-if="showTechnical" label="同级顺序（小者先）" width="160">
        <template #default="{ row }"><el-input-number v-model="row.sortNo" :min="0" :max="999999" :precision="0" controls-position="right" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" @change="emit('change', row)" /></template>
      </el-table-column>
      <el-table-column v-for="column in columns" :key="column.variableCode" :label="column.variableName || column.variableCode" :min-width="['number', 'date', 'datetime', 'time'].includes(column.matrixType || '') ? 255 : 225">
        <template #header>
          <span class="rate-matrix-column-title">{{ column.variableName || column.variableCode }}</span>
          <small>{{ matrixTypeLabel(column) }}</small>
        </template>
        <template #default="{ row }">
          <MatrixConditionCell
            :model-value="row.cells?.[column.variableCode]"
            :column="column"
            v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']"
            @update:model-value="value => setCell(row, column.variableCode, value)"
            @search-options="keyword => emit('option-search', column.variableCode, keyword)"
            @load-more-options="emit('option-load-more', column.variableCode)"
          />
        </template>
      </el-table-column>
      <el-table-column label="计价方式" width="180">
        <template #default="{ row }">
          <el-select v-model="row.ruleType" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" @change="emit('change', row)">
            <el-option label="单价 × 数量" value="FIXED_RATE" />
          </el-select>
          <FeePrerequisiteEditor :model-value="row.pricingConfig" :fees="feeOptions" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" @update:model-value="value => setPrerequisites(row, value)" />
        </template>
      </el-table-column>
      <el-table-column label="单价（元）" width="170">
        <template #default="{ row }">
          <el-input-number v-if="!row.pricingConfig?.rateVariableCode" :model-value="priceValue(row)" :precision="6" :min="0" :controls="false" placeholder="固定单价" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" @update:model-value="setPriceValue(row, $event)" />
          <span v-else class="rate-matrix-muted">单价来自：{{ quantityVariables.find(item => item.variableCode === row.pricingConfig?.rateVariableCode)?.variableName || row.pricingConfig.rateVariableCode }}</span>
          <el-select :model-value="row.pricingConfig?.rateVariableCode || ''" clearable placeholder="使用绑定数值要素作为单价" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" @update:model-value="value => { row.pricingConfig = { ...row.pricingConfig, rateVariableCode: value }; if (value && row.rateValue == null) row.rateValue = 0; emit('change', row); }">
            <el-option v-for="variable in quantityVariables" :key="variable.variableCode" :label="variable.variableName || variable.variableCode" :value="variable.variableCode" />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="计量要素" width="170">
        <template #default="{ row }">
          <el-select v-model="row.quantityVariableCode" filterable placeholder="请选择计量数量要素" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" @change="emit('change', row)">
            <el-option v-for="variable in quantityVariables" :key="variable.variableCode" :label="variable.variableName || variable.variableCode" :value="variable.variableCode" />
            <el-option v-if="row.quantityVariableCode && !quantityVariables.some(item => item.variableCode === row.quantityVariableCode)" :label="String(row.quantityVariableCode)" :value="row.quantityVariableCode" />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="启用" width="80">
        <template #default="{ row }"><el-switch v-model="row.status" active-value="0" inactive-value="1" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" @change="emit('change', row)" /></template>
      </el-table-column>
      <el-table-column fixed="right" label="操作" width="140">
        <template #default="{ row }">
          <el-button link type="primary" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" @click="emit('copy', row)">复制</el-button>
          <el-button link type="danger" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" @click="emit('remove', row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>
    <div v-if="orderedRows.length > 10" class="rate-matrix-pagination">
      <span class="rate-matrix-muted">跨页修改一起保存</span>
      <el-config-provider :locale="zhCn">
        <el-pagination
          v-model:current-page="currentPage"
          v-model:page-size="pageSize"
          :total="orderedRows.length"
          :page-sizes="[10, 20]"
          :pager-count="5"
          :disabled="disabled || saving"
          layout="total, sizes, prev, pager, next, jumper"
          size="small"
          background
        />
      </el-config-provider>
    </div>
    <p class="rate-matrix-execution-note">按匹配顺序执行：优先级由高到低，同级顺序由小到大。上移、下移会保存为实际执行顺序；是否只取首条由费目的命中策略决定。</p>
    <el-alert v-if="advancedRules.length" title="存在待迁移规则，请先完成迁移" type="error" :closable="false" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import zhCn from "element-plus/es/locale/lang/zh-cn";
import MatrixConditionCell from "./MatrixConditionCell.vue";
import FeePrerequisiteEditor from "./FeePrerequisiteEditor.vue";
import { compareMatrixExecutionOrder } from "./rateMatrix.js";

interface MatrixColumn {
  variableCode: string;
  variableName?: string;
  matrixType?: string;
  dataType?: string;
  options?: { label: string; value: string; disabled?: boolean }[];
  remoteOptions?: boolean;
  optionsLoading?: boolean;
  operators?: { value: string; label: string }[];
  maxLength?: number;
}
interface MatrixRow {
  ruleType?: string;
  rateValue?: number | string;
  amountValue?: number | string;
  cells?: Record<string, unknown>;
  [key: string]: any;
}
const props = withDefaults(defineProps<{
  columns: MatrixColumn[];
  rows: MatrixRow[];
  quantityVariables?: MatrixColumn[];
  feeOptions?: { feeCode: string; feeName?: string }[];
  advancedRules?: MatrixRow[];
  loading?: boolean;
  saving?: boolean;
  disabled?: boolean;
}>(), {
  quantityVariables: () => [], feeOptions: () => [], advancedRules: () => [], loading: false, saving: false, disabled: false,
});
const emit = defineEmits<{
  (event: "add"): void;
  (event: "change", row: MatrixRow): void;
  (event: "copy", row: MatrixRow): void;
  (event: "move", row: MatrixRow, direction: -1 | 1): void;
  (event: "advanced", row: MatrixRow): void;
  (event: "advanced-rule", row: MatrixRow): void;
  (event: "remove", row: MatrixRow): void;
  (event: "option-search", variableCode: string, keyword: string): void;
  (event: "option-load-more", variableCode: string): void;
}>();
const showTechnical = ref(false);
const orderedRows = computed(() => props.rows.slice().sort(compareMatrixExecutionOrder));
// Keep the full draft in the parent. Only mount editors for the current page:
// a 180-row matrix otherwise creates thousands of selects and popovers.
const currentPage = ref(1);
const pageSize = ref(10);
const pageCount = computed(() => Math.max(1, Math.ceil(orderedRows.value.length / pageSize.value)));
const pageStart = computed(() => (Math.min(currentPage.value, pageCount.value) - 1) * pageSize.value);
const pageRows = computed(() => orderedRows.value.slice(pageStart.value, pageStart.value + pageSize.value));
const draftKeys = new WeakMap<MatrixRow, number>();
let nextDraftKey = 0;

function matrixRowKey(row: MatrixRow): string {
  if (row.ruleId != null) return `id:${row.ruleId}`;
  // A draft rule code is editable; changing it must not remount the input row.
  if (!draftKeys.has(row)) draftKeys.set(row, ++nextDraftKey);
  return `draft:${draftKeys.get(row)}`;
}
function pageRowIndex(index: number): number {
  return pageStart.value + index;
}
function revealRow(row: MatrixRow): void {
  const key = matrixRowKey(row);
  const index = orderedRows.value.findIndex(item => matrixRowKey(item) === key);
  if (index >= 0) currentPage.value = Math.floor(index / pageSize.value) + 1;
}
function moveRow(row: MatrixRow, direction: -1 | 1): void {
  emit("move", row, direction);
  // Follow a row moved across a page boundary, retaining its global order.
  revealRow(row);
}
watch(() => props.rows.map(matrixRowKey), (keys, previousKeys) => {
  currentPage.value = Math.min(currentPage.value, pageCount.value);
  const previous = new Set(previousKeys || []);
  const added = props.rows.filter(row => !previous.has(matrixRowKey(row)));
  const focus = previousKeys
    ? added[added.length - 1]
    : added.filter(row => row.ruleId == null && !row.sourceRule).pop();
  // Also covers "新增费率" clicked before this dialog was mounted.
  if (focus) revealRow(focus);
}, { immediate: true });
watch(pageSize, () => { currentPage.value = 1; });

function setCell(row: MatrixRow, code: string, value: unknown): void {
  if (!row.cells) row.cells = {};
  row.cells[code] = value;
  emit("change", row);
}
function setPrerequisites(row: MatrixRow, value: Record<string, any>): void {
  row.pricingConfig = value;
  emit("change", row);
}
function matrixTypeLabel(column: MatrixColumn): string {
  if (column.remoteOptions) return "主数据远程检索，保存业务编码";
  return ({ option: "可多选，任一匹配", boolean: "是 / 否", number: "数值条件", text: "文本等于", date: "日期条件", datetime: "日期时间条件", time: "每日时刻条件" } as Record<string, string>)[column.matrixType || ""] || "条件";
}
function priceValue(row: MatrixRow): number | undefined {
  const value = row.rateValue;
  if (value === undefined || value === null || value === "") return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}
function setPriceValue(row: MatrixRow, value: number | undefined): void {
  row.rateValue = value;
  emit("change", row);
}
</script>

<style scoped>
.rate-matrix-editor { display: grid; gap: 14px; }
.rate-matrix-toolbar, .rate-matrix-toolbar__summary, .rate-matrix-toolbar__actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.rate-matrix-toolbar__summary { justify-content: flex-start; }
.rate-matrix-toolbar__summary span, .rate-matrix-muted, .rate-matrix-execution-note { color: var(--el-text-color-secondary); font-size: 12px; }
.rate-matrix-table :deep(.el-input-number), .rate-matrix-table :deep(.el-select), .rate-matrix-table :deep(.el-input) { width: 100%; }
.rate-matrix-column-title { display: block; line-height: 18px; }
.rate-matrix-column-title + small { color: var(--el-text-color-secondary); font-size: 11px; font-weight: 400; }
.rate-matrix-order { display: flex; align-items: center; gap: 8px; }
.rate-matrix-order :deep(.el-button + .el-button) { margin-left: 0; }
.rate-matrix-advanced__list { display: flex; flex-wrap: wrap; gap: 8px; }
.rate-matrix-execution-note { margin: 0; }
.rate-matrix-table--disabled { pointer-events: none; opacity: .7; }
.rate-matrix-pagination { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
.rate-matrix-pagination :deep(.el-pagination) { flex-wrap: wrap; row-gap: 8px; }
</style>
