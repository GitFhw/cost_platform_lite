<template>

  <div class="condition-value-editor">
    <el-input
      v-if="!requiresValue"
      model-value="该操作符不需要条件值"
      disabled
    />
    <el-input
      v-else-if="isExpressionOperator"
      :value="modelValue"
      type="textarea"
      :rows="2"
      placeholder="请输入表达式条件"
      @input="emit('update:modelValue', $event)"
    />
    <div v-else-if="isNumber && isBetweenOperator" class="condition-value-editor__range">
      <el-input-number
        :value="numberRangeValue[0]"
        controls-position="right"
        placeholder="起始值"
        @input="value => handleRangeChange(0, value)"
      />
      <span>至</span>
      <el-input-number
        :value="numberRangeValue[1]"
        controls-position="right"
        placeholder="截止值"
        @input="value => handleRangeChange(1, value)"
      />
    </div>
    <el-date-picker
      v-else-if="isDateOnly && isBetweenOperator"
      :value="dateRangeValue"
      :type="isMonth ? 'monthrange' : 'daterange'"
      :value-format="isMonth ? 'yyyy-MM' : 'yyyy-MM-dd'"
      start-placeholder="起始日期"
      end-placeholder="截止日期"
      @input="handleDateRangeChange"
    />
    <el-date-picker
      v-else-if="isDateTime && isBetweenOperator"
      :value="dateRangeValue"
      type="datetimerange"
      value-format="yyyy-MM-dd HH:mm:ss"
      start-placeholder="起始时间"
      end-placeholder="截止时间"
      @input="handleDateRangeChange"
    />
    <el-time-picker
      v-else-if="isTimeOnly && isBetweenOperator"
      :value="dateRangeValue"
      type="timerange"
      value-format="HH:mm:ss"
      start-placeholder="起始时刻"
      end-placeholder="截止时刻"
      @input="handleDateRangeChange"
    />
    <el-select
      v-else-if="usesOptionSelect"
      :value="dictModelValue"
      clearable
      filterable
      :multiple="isMultiValueOperator"
      :loading="optionsLoading"
      :remote="isRemoteOptionSource"
      collapse-tags
      collapse-tags-tooltip
      placeholder="请选择条件值"
      @remote-method="handleRemoteSearch"
      @visible-change="handleVisibleChange"
      @input="handleOptionChange"
    >
      <el-option
        v-for="item in optionItems"
        :key="item.value"
        :label="item.label"
        :value="item.value"
        :disabled="item.disabled === true"
      />
    </el-select>
    <el-input
      v-else-if="isNumber && isMultiValueOperator"
      :value="modelValue"
      placeholder="多个数值请用英文逗号分隔"
      @input="emit('update:modelValue', $event)"
    />
    <el-input-number
      v-else-if="isNumber"
      :value="numberValue"
      controls-position="right"
      placeholder="请输入数值"
      @input="handleNumberChange"
    />
    <el-date-picker
      v-else-if="isDateOnly"
      :value="modelValue || ''"
      :type="isMonth ? 'month' : 'date'"
      :value-format="isMonth ? 'yyyy-MM' : 'yyyy-MM-dd'"
      :placeholder="isMonth ? '请选择月份' : '请选择日期'"
      @input="emit('update:modelValue', $event)"
    />
    <el-date-picker
      v-else-if="isDateTime"
      :value="modelValue || ''"
      type="datetime"
      value-format="yyyy-MM-dd HH:mm:ss"
      placeholder="请选择日期时间"
      @input="emit('update:modelValue', $event)"
    />
    <el-time-picker
      v-else-if="isTimeOnly"
      :value="modelValue || ''"
      value-format="HH:mm:ss"
      placeholder="请选择时刻"
      @input="emit('update:modelValue', $event)"
    />
    <el-input
      v-else-if="isDate"
      :value="modelValue"
      placeholder="请按系统约定格式输入日期时间"
      @input="emit('update:modelValue', $event)"
    />
    <el-select
      v-else-if="isBoolean"
      :value="modelValue"
      clearable
      placeholder="请选择是/否"
      @input="emit('update:modelValue', $event)"
    >
      <el-option label="是 / true" value="true" />
      <el-option label="否 / false" value="false" />
    </el-select>
    <el-input
      v-else
      :value="modelValue"
      :placeholder="placeholder"
      @input="emit('update:modelValue', $event)"
    />
    <div class="condition-value-editor__hint">{{ editorHint }}</div>
  </div>

</template>
<script>
import { defineComponent as _defineComponent } from "@vue/composition-api";
import { computed } from "@vue/composition-api";
import {
  DATE_ONLY_DATA_TYPES,
  DATETIME_DATA_TYPES,
  NUMERIC_DATA_TYPES,
  TIME_DATA_TYPES,
  normalizedOptionSourceType
} from "./operatorPolicy.js";
var stdin_default = /* @__PURE__ */ _defineComponent({
  model: { prop: "modelValue", event: "update:modelValue" },
  __name: "ConditionValueEditor",
  props: {
    modelValue: { type: [String, Number, Array, null], required: false, default: "" },
    variableMeta: { type: null, required: false, default: () => ({}) },
    dictOptionsMap: { type: null, required: false, default: () => ({}) },
    options: { type: Array, required: false, default: () => [] },
    optionsLoading: { type: Boolean, required: false, default: false },
    operatorCode: { type: String, required: false, default: "" }
  },
  emits: ["update:modelValue", "search-options"],
  setup(__props, { expose: __expose, emit: __emit }) {
    const props = __props;
    const emit = __emit;
    const normalizedOperator = computed(() => String(props.operatorCode || "").toUpperCase());
    const normalizedDataType = computed(() => String(
      props.variableMeta?.dataType || props.variableMeta?.variableType || ""
    ).toUpperCase());
    const isMultiValueOperator = computed(() => ["IN", "NOT_IN", "CONTAINS_ANY", "CONTAINS_ALL"].includes(normalizedOperator.value));
    const isBetweenOperator = computed(() => normalizedOperator.value === "BETWEEN");
    const isExpressionOperator = computed(() => normalizedOperator.value === "EXPR");
    const requiresValue = computed(() => !["IS_NULL", "IS_NOT_NULL"].includes(normalizedOperator.value));
    const isNumber = computed(() => NUMERIC_DATA_TYPES.has(normalizedDataType.value));
    const isDateOnly = computed(() => DATE_ONLY_DATA_TYPES.has(normalizedDataType.value));
    const isMonth = computed(() => ["YEAR_MONTH", "MONTH"].includes(normalizedDataType.value));
    const isDateTime = computed(() => DATETIME_DATA_TYPES.has(normalizedDataType.value));
    const isTimeOnly = computed(() => TIME_DATA_TYPES.has(normalizedDataType.value));
    const isDate = computed(() => isDateOnly.value || isDateTime.value || isTimeOnly.value);
    const isBoolean = computed(() => ["BOOLEAN", "BOOL"].includes(normalizedDataType.value));
    const optionSourceType = computed(() => normalizedOptionSourceType(props.variableMeta));
    const usesOptionSelect = computed(() => Boolean(
      !isDate.value && (props.variableMeta?.dictType || props.options?.length || ["PLATFORM_DICT", "BUSINESS_DICT", "BUSINESS_MASTER"].includes(optionSourceType.value))
    ));
    const isRemoteOptionSource = computed(() => ["BUSINESS_DICT", "BUSINESS_MASTER"].includes(optionSourceType.value));
    const dictOptions = computed(() => props.dictOptionsMap?.[String(props.variableMeta?.dictType || "")] || []);
    const optionItems = computed(() => isRemoteOptionSource.value ? props.options : props.options?.length ? props.options : dictOptions.value);
    const dictModelValue = computed(() => {
      if (!isMultiValueOperator.value) return props.modelValue;
      if (Array.isArray(props.modelValue)) return props.modelValue;
      if (props.modelValue === void 0 || props.modelValue === null || props.modelValue === "") return [];
      return String(props.modelValue).split(",").map((item) => item.trim()).filter(Boolean);
    });
    const numberValue = computed(() => {
      if (props.modelValue === void 0 || props.modelValue === null || props.modelValue === "") return void 0;
      const value = Number(props.modelValue);
      return Number.isFinite(value) ? value : void 0;
    });
    function parseRangeValue() {
      if (Array.isArray(props.modelValue)) {
        return [String(props.modelValue[0] ?? ""), String(props.modelValue[1] ?? "")];
      }
      const parts = String(props.modelValue ?? "").split(",");
      return [parts[0]?.trim() || "", parts[1]?.trim() || ""];
    }
    const numberRangeValue = computed(() => parseRangeValue().map((item) => {
      if (!item) return void 0;
      const value = Number(item);
      return Number.isFinite(value) ? value : void 0;
    }));
    const dateRangeValue = computed(() => {
      const range = parseRangeValue();
      return range[0] || range[1] ? range : [];
    });
    const placeholder = computed(() => {
      if (["IN", "NOT_IN"].includes(normalizedOperator.value)) return "多个值请用英文逗号分隔";
      if (normalizedOperator.value === "BETWEEN") return "请按 起始值,截止值 录入";
      if (isExpressionOperator.value) return "请输入表达式条件";
      return "请输入条件值";
    });
    const editorHint = computed(() => {
      if (!requiresValue.value) return "IS NULL / IS NOT NULL 会忽略条件值。";
      if (isExpressionOperator.value) return "表达式条件按既有规则执行链保存，不参与动态矩阵。";
      if (usesOptionSelect.value) {
        if (optionSourceType.value === "BUSINESS_MASTER") {
          return isMultiValueOperator.value ? "业务主数据支持按关键字远程多选，保存时只记录业务编码。" : "业务主数据按关键字远程检索，保存时只记录业务编码。";
        }
        if (optionSourceType.value === "BUSINESS_DICT") {
          return isMultiValueOperator.value ? "业务系统字典支持多选，保存时只记录业务编码。" : "业务系统字典显示业务名称，保存时只记录业务编码。";
        }
        return isMultiValueOperator.value ? "轻量平台字典支持多选，保存时自动用英文逗号拼接。" : "轻量平台字典按绑定字典显示下拉选项。";
      }
      if (isNumber.value && isBetweenOperator.value) return "数值区间会保存为“起始值,截止值”。";
      if (isNumber.value && isMultiValueOperator.value) return "多个数值会保存为逗号分隔的稳定数值编码。";
      if (isNumber.value) return "数值变量使用数字输入框，避免录入非数字。";
      if (isDateOnly.value && isBetweenOperator.value) return "日期区间会保存为“起始日期,截止日期”。";
      if (isDateTime.value && isBetweenOperator.value) return "日期时间区间保留到秒，保存为“起始时间,截止时间”。";
      if (isTimeOnly.value && isBetweenOperator.value) return "时刻区间保留到秒，跨日语义仍需母体执行链明确。";
      if (isDateTime.value) return "日期时间保留到秒，支持等于、比较和闭区间；运行链按类型比较，不按数字解析。";
      if (isTimeOnly.value) return "时刻保留到秒；起始时刻晚于截止时刻时按跨午夜区间匹配，起止相同表示仅匹配该时刻。";
      if (isDateOnly.value) return "日期变量使用自然日选择器。";
      if (isBoolean.value) return "布尔变量使用是/否下拉。";
      return isMultiValueOperator.value ? "多个文本值请用英文逗号分隔。" : "文本变量按普通输入处理。";
    });
    function handleNumberChange(value) {
      emit("update:modelValue", value === void 0 || value === null ? "" : String(value));
    }
    function handleRangeChange(index, value) {
      const range = parseRangeValue();
      range[index] = value === void 0 || value === null ? "" : String(value);
      emit("update:modelValue", range.filter((item, itemIndex) => item || itemIndex === 0).join(","));
    }
    function handleDateRangeChange(value) {
      const normalized = Array.isArray(value) ? value : [];
      emit("update:modelValue", normalized.filter(Boolean).join(","));
    }
    function handleOptionChange(value) {
      if (isMultiValueOperator.value) {
        const normalized = Array.isArray(value) ? value.filter(Boolean) : [];
        emit("update:modelValue", normalized.join(","));
        return;
      }
      emit("update:modelValue", value ?? "");
    }
    function handleRemoteSearch(keyword) {
      if (isRemoteOptionSource.value) {
        emit("search-options", keyword || "");
      }
    }
    function handleVisibleChange(visible) {
      if (visible && isRemoteOptionSource.value && !optionItems.value.length) {
        emit("search-options", "");
      }
    }
    const __returned__ = { props, emit, normalizedOperator, normalizedDataType, isMultiValueOperator, isBetweenOperator, isExpressionOperator, requiresValue, isNumber, isDateOnly, isMonth, isDateTime, isTimeOnly, isDate, isBoolean, optionSourceType, usesOptionSelect, isRemoteOptionSource, dictOptions, optionItems, dictModelValue, numberValue, parseRangeValue, numberRangeValue, dateRangeValue, placeholder, editorHint, handleNumberChange, handleRangeChange, handleDateRangeChange, handleOptionChange, handleRemoteSearch, handleVisibleChange };
    Object.defineProperty(__returned__, "__isScriptSetup", { enumerable: false, value: true });
    return __returned__;
  }
});
export {
  stdin_default as default
};

</script>
<style scoped>

.condition-value-editor {
  display: grid;
  gap: 6px;
  text-align: left;
}

.condition-value-editor__range {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  gap: 8px;
  align-items: center;
}

.condition-value-editor__range ::v-deep .el-input-number,
.condition-value-editor > ::v-deep .el-select,
.condition-value-editor > ::v-deep .el-input,
.condition-value-editor > ::v-deep .el-date-editor {
  width: 100%;
}

.condition-value-editor__range span,
.condition-value-editor__hint {
  color: var(--muted, var(--el-text-color-secondary));
  font-size: 12px;
}

.condition-value-editor__hint {
  line-height: 1.5;
}

</style>
