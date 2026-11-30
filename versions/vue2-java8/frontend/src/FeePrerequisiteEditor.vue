<template>

  <el-popover trigger="click" placement="bottom" :width="320" :persistent="false">
    <template #reference>
      <el-button link icon="el-icon-setting" class="fee-prerequisite-button" :title="summary" aria-label="设置前置费目">{{ codes.length ? '前置：' + summary : '设置前置费目' }}</el-button>
    </template>
    <div class="fee-prerequisite-editor">
      <strong>计算前需要命中的费目</strong>
      <el-select :value="codes" multiple filterable clearable placeholder="无前置费目" @input="setCodes">
        <el-option v-for="fee in fees" :key="fee.feeCode" :label="fee.feeName || fee.feeCode" :value="fee.feeCode" />
      </el-select>
      <el-radio-group v-if="codes.length > 1" :value="(modelValue && modelValue.prerequisiteMode) || 'ANY'" @input="setMode">
        <el-radio label="ANY">任一命中</el-radio>
        <el-radio label="ALL">全部命中</el-radio>
      </el-radio-group>
      <small>平台自动先计算前置费目，再判断本行。业务系统无需传“基础费已命中”。</small>
    </div>
  </el-popover>

</template>
<script>
import { defineComponent as _defineComponent } from "@vue/composition-api";
import { computed } from "@vue/composition-api";
import { Setting } from "./icons";
var stdin_default = /* @__PURE__ */ _defineComponent({
  components: { Setting },
  model: { prop: "modelValue", event: "update:modelValue" },
  __name: "FeePrerequisiteEditor",
  props: {
    modelValue: { type: Object, required: false },
    fees: { type: Array, required: true }
  },
  emits: ["update:modelValue"],
  setup(__props, { expose: __expose, emit: __emit }) {
    const props = __props;
    const emit = __emit;
    const codes = computed(() => Array.isArray(props.modelValue?.prerequisiteFeeCodes) ? props.modelValue.prerequisiteFeeCodes : []);
    const summary = computed(() => codes.value.map((code) => props.fees.find((fee) => fee.feeCode === code)?.feeName || code).join(props.modelValue?.prerequisiteMode === "ALL" ? " 且 " : " 或 "));
    function setCodes(value) {
      emit("update:modelValue", { ...props.modelValue, prerequisiteFeeCodes: value, prerequisiteMode: props.modelValue?.prerequisiteMode || "ANY" });
    }
    function setMode(value) {
      emit("update:modelValue", { ...props.modelValue, prerequisiteMode: String(value) });
    }
    const __returned__ = { props, emit, codes, summary, setCodes, setMode, get Setting() {
      return Setting;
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

.fee-prerequisite-editor { display: grid; gap: 12px; }
.fee-prerequisite-editor small { color: var(--el-text-color-secondary); line-height: 1.6; }
.fee-prerequisite-button { max-width: 100%; height: auto; white-space: normal; line-height: 1.5; text-align: left; margin-top: 8px; }
.fee-prerequisite-button ::v-deep span { white-space: normal; overflow-wrap: anywhere; }

</style>
