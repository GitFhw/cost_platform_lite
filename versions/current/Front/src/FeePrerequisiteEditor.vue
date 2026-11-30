<template>
  <el-popover trigger="click" placement="bottom" :width="320" :persistent="false">
    <template #reference>
      <el-button link :icon="Setting" class="fee-prerequisite-button" :title="summary" aria-label="设置前置费目">{{ codes.length ? '前置：' + summary : '设置前置费目' }}</el-button>
    </template>
    <div class="fee-prerequisite-editor">
      <strong>计算前需要命中的费目</strong>
      <el-select :model-value="codes" multiple filterable clearable placeholder="无前置费目" @update:model-value="setCodes">
        <el-option v-for="fee in fees" :key="fee.feeCode" :label="fee.feeName || fee.feeCode" :value="fee.feeCode" />
      </el-select>
      <el-radio-group v-if="codes.length > 1" :model-value="modelValue?.prerequisiteMode || 'ANY'" @update:model-value="setMode">
        <el-radio value="ANY">任一命中</el-radio>
        <el-radio value="ALL">全部命中</el-radio>
      </el-radio-group>
      <small>平台自动先计算前置费目，再判断本行。业务系统无需传“基础费已命中”。</small>
    </div>
  </el-popover>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { Setting } from "@element-plus/icons-vue";
const props = defineProps<{ modelValue?: Record<string, any>; fees: { feeCode: string; feeName?: string }[] }>();
const emit = defineEmits<{ (event: "update:modelValue", value: Record<string, any>): void }>();
const codes = computed<string[]>(() => Array.isArray(props.modelValue?.prerequisiteFeeCodes) ? props.modelValue!.prerequisiteFeeCodes : []);
const summary = computed(() => codes.value.map(code => props.fees.find(fee => fee.feeCode === code)?.feeName || code).join(props.modelValue?.prerequisiteMode === "ALL" ? ' 且 ' : ' 或 '));
function setCodes(value: string[]): void { emit("update:modelValue", { ...props.modelValue, prerequisiteFeeCodes: value, prerequisiteMode: props.modelValue?.prerequisiteMode || "ANY" }); }
function setMode(value: unknown): void { emit("update:modelValue", { ...props.modelValue, prerequisiteMode: String(value) }); }
</script>

<style scoped>
.fee-prerequisite-editor { display: grid; gap: 12px; }
.fee-prerequisite-editor small { color: var(--el-text-color-secondary); line-height: 1.6; }
.fee-prerequisite-button { max-width: 100%; height: auto; white-space: normal; line-height: 1.5; text-align: left; margin-top: 8px; }
.fee-prerequisite-button :deep(span) { white-space: normal; overflow-wrap: anywhere; }
</style>
