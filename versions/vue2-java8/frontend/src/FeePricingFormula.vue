<template>

  <div class="fee-formula-editor" v-loading="saving">
    <el-alert title="公式计价会直接计算本费目的最终金额；矩阵计价与公式计价不能同时用于同一费目。" type="info" :closable="false" show-icon />
    <div v-if="blocked" class="formula-note" role="alert">
      <div class="formula-note-content">
        <strong>{{ blockingMatrixRules.length ? `需先处理 ${blockingMatrixRules.length} 条动态矩阵规则` : "暂不能维护公式计价" }}</strong>
        <span>{{ blockedReason || "请先保存或撤销动态矩阵的未保存修改，再维护公式计价。" }}</span>
        <span v-if="blockingMatrixRuleLabels.length" class="formula-note-rules">
          当前规则：{{ blockingMatrixRuleLabels.join("、") }}{{ blockingMatrixRules.length > blockingMatrixRuleLabels.length ? "等" : "" }}
        </span>
      </div>
      <el-button link type="warning" @click="emit('viewMatrix')">查看动态矩阵</el-button>
    </div>
    <div class="formula-toolbar">
      <div class="formula-rule-picker">
        <span>计费规则</span>
        <el-select :value="selection" placeholder="选择公式计费规则" @input="selectRule">
        <el-option v-for="rule in formulaRules" :key="rule.ruleId" :label="`${rule.ruleName || rule.ruleCode}${String(rule.status) === '1' ? '（停用）' : ''}`" :value="String(rule.ruleId)" />
          <el-option v-if="selection === 'new'" label="新规则（未保存）" value="new" />
        </el-select>
      </div>
      <div class="formula-toolbar-actions">
        <el-button type="primary" plain v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" @click="addFormulaRule">新增规则</el-button>
        <el-button link @click="emit('assets')">刷新公式资产</el-button>
        <el-button v-if="source.ruleId" link type="danger" :disabled="saving || testing" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" @click="emit('remove', source)">移除当前规则</el-button>
        <el-tag v-if="hasUnsavedChanges" type="warning">未保存</el-tag>
      </div>
    </div>
    <el-empty v-if="!selection" description="当前费目尚无公式计费规则，点击“新增规则”开始。" :image-size="70" />
    <template v-else-if="complexSource">
      <el-alert title="此公式的条件不能由当前矩阵完整表达，请迁移为矩阵条件或显式公式后再使用。" type="warning" :closable="false" />

    </template>
    <template v-else>
      <div class="formula-maintenance-grid">
        <div class="formula-main-column">
          <el-form label-position="top" class="formula-form">
            <el-form-item label="计算方式">
              <el-radio-group v-model="assetMode" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" @change="clearFormulaTestResult">
                <el-radio-button label="existing">引用已有公式</el-radio-button>
                <el-radio-button label="new" :disabled="!supported">直接编写公式</el-radio-button>
              </el-radio-group>
            </el-form-item>
            <template v-if="assetMode === 'existing'">
              <el-form-item label="引用公式资产">
                <el-select v-model="draft.amountFormulaCode" filterable placeholder="选择已启用的数值公式" v-hasPermi="['cost:lite:formula:write', 'cost:lite:manage']" @change="loadFormula">
                  <el-option v-for="formula in formulas" :key="formula.formulaCode" :label="formula.formulaName || formula.formulaCode" :value="formula.formulaCode" :disabled="String((formula.status == null ? '0' : formula.status)) !== '0' || String(formula.returnType || 'NUMBER').toUpperCase() !== 'NUMBER'" />
                </el-select>
              </el-form-item>
              <div v-loading="loadingFormula" class="expression-preview">
                <strong>{{ formulaSource.businessFormula || '公式表达式' }}</strong>
                <code>{{ formulaSource.formulaExpr || '选择公式后展示表达式' }}</code>
              </div>
              <small class="formula-hint">引用已有公式会复用共享公式资产；可在配置工作台的“公式”中维护版本。</small>
            </template>
            <template v-else>
              <div class="formula-asset-fields">
                <el-form-item label="公式名称">
                  <el-input v-model="draft.formulaName" maxlength="128" placeholder="例如：零工费" v-hasPermi="['cost:lite:formula:write', 'cost:lite:manage']" />
                </el-form-item>
                <el-form-item label="业务说明">
                  <el-input v-model="draft.businessFormula" placeholder="例如：结算数量 × 作业项目单价" v-hasPermi="['cost:lite:formula:write', 'cost:lite:manage']" />
                </el-form-item>
              </div>
              <div class="formula-create-note">保存时会创建公式资产，并将此计费规则应用到当前费目。</div>
              <el-form-item label="计算表达式" class="formula-expression-item">
                <FormulaCalculatorEditor
                  v-model="draft.formulaExpr"
                  :variables="variables"
                  :available-variable-codes="availableVariableCodes"
                  :fee-codes="feeCodes"
                  :namespace-scope="formulaNamespaceScope"
                  placeholder="点按计算器或直接输入，例如：V.quantity * 3"
                  :show-evaluate-button="false"
                  @update:modelValue="clearFormulaTestResult"
                  v-hasPermi="['cost:lite:formula:write', 'cost:lite:manage']"
                />
              </el-form-item>
            </template>
          </el-form>

          <section class="formula-conditions">
            <div class="formula-section-title"><strong>适用范围</strong><small>未设置时适用全部业务；不同要素同时满足，同一要素的多个值任一满足。</small><el-button link type="primary" :disabled="!variables.length" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" @click="newCondition">添加条件</el-button></div>
            <el-table v-if="draft.conditions.length" :data="draft.conditions" border size="small">
              <el-table-column label="要素" min-width="150"><template #default="{ row }"><el-select v-model="row.variableCode" filterable v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" @change="changeVariable(row)"><el-option v-for="variable in variables" :key="variable.variableCode" :label="variable.variableName || variable.variableCode" :value="variable.variableCode" /></el-select></template></el-table-column>
              <el-table-column label="条件" width="125"><template #default="{ row }"><el-select v-model="row.operatorCode" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']"><el-option v-for="operator in operatorOptionsForVariable(variableMap[row.variableCode] || {})" :key="operator.value" :label="operator.label" :value="operator.value" /></el-select></template></el-table-column>
              <el-table-column label="值" min-width="210"><template #default="{ row }"><ConditionValueEditor v-model="row.compareValue" :variable-meta="variableMap[row.variableCode] || {}" :dict-options-map="dictionaries" :options="optionMap[row.variableCode] || []" :options-loading="Boolean(optionLoading[row.variableCode])" :operator-code="row.operatorCode" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" @search-options="emit('options', variableMap[row.variableCode] || {}, $event)" /></template></el-table-column>
              <el-table-column label="操作" width="65"><template #default="{ $index }"><el-button link type="danger" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" @click="removeCondition($index)">删除</el-button></template></el-table-column>
            </el-table>
            <div v-else class="formula-hint">适用当前费目的全部业务数据。</div>
          </section>

          <el-collapse v-model="advancedOpen" class="formula-advanced">
            <el-collapse-item title="高级设置：规则编码、执行顺序与启停" name="advanced">
              <div class="formula-technical-grid">
                <label>规则名称<el-input v-model="draft.ruleName" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" /></label>
                <label>规则编码<el-input v-model="draft.ruleCode" maxlength="64" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" /></label>
                <label>优先级（高值先执行）<el-input-number v-model="draft.priority" :min="0" :max="999999" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" /></label>
                <label>同级顺序（小值先执行）<el-input-number v-model="draft.sortNo" :min="0" :max="999999" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" /></label>
                <label>状态<el-select v-model="draft.status" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']"><el-option label="启用" value="0" /><el-option label="停用" value="1" /></el-select></label>
                <label v-if="assetMode === 'new'">公式资产编码<el-input v-model="draft.formulaCode" maxlength="64" v-hasPermi="['cost:lite:formula:write', 'cost:lite:manage']" /></label>
              </div>
              <small class="formula-hint">公式计算结果就是当前费目的最终费用。</small>
            </el-collapse-item>
          </el-collapse>
        </div>

        <aside class="formula-test-sidebar" aria-label="公式试算样本">
          <div class="formula-test-heading">
            <div><strong>试算样本</strong><span>试算会同时检查公式结果和适用条件</span></div>
            <el-button link type="primary" @click="fillTestSample">填入要素样例</el-button>
          </div>
          <JsonEditor
            v-model="testJson"
            :rows="7"
            :show-title="false"
            placeholder="按要素编码填写样本 JSON"
            @update:modelValue="clearFormulaTestResult"
          />
          <div class="formula-test-result">
            <div class="formula-test-result-heading">
              <strong>试算结果</strong>
              <el-tag v-if="Object.keys(testResult).length" type="success" size="small">完成</el-tag>
              <span v-else>完整结果会显示在这里</span>
            </div>
            <JsonEditor v-if="Object.keys(testResult).length" :model-value="testResult" readonly :toolbar="false" :rows="7" />
            <el-empty v-else description="填写样本后点击试算" :image-size="48" />
          </div>
          <el-button class="formula-test-run" type="primary" :loading="testing" :disabled="loadingFormula || !String(formulaExpression || '').trim() || !formulaValidationResult.valid" @click="test">试算公式与条件</el-button>
        </aside>
      </div>
      <div class="formula-footer">
        <el-button :disabled="!hasUnsavedChanges" @click="loadSelection(selection)">撤销修改</el-button>
        <el-button type="primary" :loading="saving" :disabled="blocked || loadingFormula" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" @click="save">保存并应用到费目</el-button>
      </div>
    </template>
  </div>

</template>
<script>
import { defineComponent as _defineComponent } from "@vue/composition-api";
import JsonEditor from "./JsonEditor.vue";
import FormulaCalculatorEditor from "./FormulaCalculatorEditor.vue";
import { validateCostExpression } from "./costExpressionValidation";
import { computed, reactive, ref, set, del, watch } from "@vue/composition-api";
import { Message as ElMessage, MessageBox as ElMessageBox } from 'element-ui';
import ConditionValueEditor from "./ConditionValueEditor.vue";
import { DATETIME_DATA_TYPES, NUMERIC_DATA_TYPES, TIME_DATA_TYPES, operatorOptionsForVariable, variableKind } from "./operatorPolicy.js";
var stdin_default = /* @__PURE__ */ _defineComponent({
  components: { JsonEditor, FormulaCalculatorEditor, ConditionValueEditor },
  __name: "FeePricingFormula",
  props: {
    api: { type: null, required: true },
    sceneId: { type: [Number, String], required: true },
    fee: { type: null, required: true },
    availableVariableCodes: { type: Array, required: false },
    feeCodes: { type: Array, required: false },
    rules: { type: Array, required: true },
    formulas: { type: Array, required: true },
    variables: { type: Array, required: true },
    dictionaries: { type: null, required: true },
    optionMap: { type: Object, required: true },
    optionLoading: { type: Object, required: true },
    fingerprint: { type: String, required: false },
    blocked: { type: Boolean, required: false },
    blockedReason: { type: String, required: false }
  },
  emits: ["saved", "advanced", "options", "assets", "remove", "viewMatrix"],
  setup(__props, { expose: __expose, emit: __emit }) {
    const props = __props;
    const emit = __emit;
    const formulaRules = computed(() => props.rules.filter((rule) => rule.ruleType === "FORMULA"));
    const blockingMatrixRules = computed(() => props.rules.filter((rule) => String(rule.ruleType || "").toUpperCase() !== "FORMULA"));
    const blockingMatrixRuleLabels = computed(() => blockingMatrixRules.value.slice(0, 3).map((rule) => String(rule.ruleName || rule.ruleCode || "未命名规则")));
    const selection = ref("");
    const draft = reactive({});
    const source = ref({});
    const formulaSource = ref({});
    const assetMode = ref("existing");
    const baseline = ref("");
    const saving = ref(false);
    const testing = ref(false);
    const loadingFormula = ref(false);
    const busy = computed(() => saving.value || testing.value);
    const testJson = ref("{}");
    const testResult = ref({});
    function clearFormulaTestResult() {
      testResult.value = {};
    }
    const formulaExpression = computed(() => assetMode.value === "new" ? draft.formulaExpr : formulaSource.value.formulaExpr);
    const formulaNamespaceScope = computed(() => assetMode.value === "new" ? "V,C,I,F,T" : String(formulaSource.value.namespaceScope || "V,C,I,F,T"));
    const formulaValidationResult = computed(() => validateCostExpression({
      expression: formulaExpression.value,
      namespaceScope: formulaNamespaceScope.value,
      variableCodes: props.availableVariableCodes?.length ? props.availableVariableCodes : props.variables.map((item) => String(item.variableCode || "")),
      feeCodes: props.feeCodes || [],
      validateVariableRefs: true,
      validateFeeRefs: true
    }));
    const advancedOpen = ref([]);
    const savedCodeAwaitingIdentity = ref("");
    let detailRequest = 0;
    const snapshot = () => JSON.stringify({ draft, assetMode: assetMode.value });
    const hasUnsavedChanges = computed(() => Boolean(selection.value) && baseline.value !== snapshot());
    const discardChanges = () => loadSelection(selection.value);
    const currentFormula = computed(() => props.formulas.find((formula) => formula.formulaCode === draft.amountFormulaCode));
    const supported = computed(() => Boolean(props.api.createFormula && props.api.getFormula && props.api.testFormula));
    const complexSource = computed(() => Boolean(source.value.ruleId) && (source.value.matrixDetailUnavailable === true || String(source.value.conditionLogic || "AND").toUpperCase() !== "AND" || String(source.value.pricingMode || "TYPED").toUpperCase() !== "TYPED" || (source.value.tiers || []).length > 0 || (source.value.conditions || []).some((condition) => String(condition.status ?? "0") !== "0" || Number(condition.groupNo || 1) !== 1)));
    const variableMap = computed(() => Object.fromEntries(
      props.variables.map((variable) => [variable.variableCode, variable])
    ));
    function code(prefix) {
      return `${prefix}_${String(props.fee.feeId)}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`.slice(0, 64);
    }
    function seedSample(conditions = []) {
      const result = {};
      const now = /* @__PURE__ */ new Date();
      const pad = (value) => String(value).padStart(2, "0");
      const localDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
      const localTime = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
      props.variables.forEach((variable) => {
        const kind = variableKind(variable);
        const dataType = String(variable.dataType || variable.variableType || "").toUpperCase();
        const options = props.optionMap[variable.variableCode] || props.dictionaries[String(variable.dictType || "")] || [];
        const optionValue = options[0]?.value;
        result[variable.variableCode] = NUMERIC_DATA_TYPES.has(dataType) ? optionValue !== void 0 && Number.isFinite(Number(optionValue)) ? Number(optionValue) : 10 : ["BOOLEAN", "BOOL"].includes(dataType) ? optionValue === void 0 ? true : String(optionValue).toLowerCase() === "true" : kind === "date" ? TIME_DATA_TYPES.has(dataType) ? localTime : ["YEAR_MONTH", "MONTH"].includes(dataType) ? localDate.slice(0, 7) : DATETIME_DATA_TYPES.has(dataType) ? `${localDate} ${localTime}` : localDate : optionValue || "示例";
      });
      conditions.forEach((condition) => {
        if (!condition.variableCode || !condition.compareValue) return;
        const value = String(condition.compareValue).split(",")[0];
        const dataType = String(variableMap.value[condition.variableCode]?.dataType || "").toUpperCase();
        result[condition.variableCode] = NUMERIC_DATA_TYPES.has(dataType) ? Number(value) : ["BOOLEAN", "BOOL"].includes(dataType) ? value.toLowerCase() === "true" : value;
      });
      return JSON.stringify(result, null, 2);
    }
    function loadSelection(value) {
      detailRequest++;
      selection.value = value;
      testResult.value = {};
      formulaSource.value = {};
      const existing = formulaRules.value.find((rule) => String(rule.ruleId) === value);
      source.value = JSON.parse(JSON.stringify(existing || {}));
      savedCodeAwaitingIdentity.value = "";
      Object.keys(draft).forEach((key) => del(draft, key));
      Object.entries({
        ...source.value,
        ruleCode: existing?.ruleCode || code("FORMULA_RULE"),
        ruleName: existing?.ruleName || `${props.fee.feeName || "费目"}公式规则`,
        amountFormulaCode: existing?.amountFormulaCode || "",
        amountFormula: existing?.amountFormula || "",
        priority: Number(existing?.priority ?? (props.rules.length ? Math.max(...props.rules.map((rule) => Number(rule.priority || 0))) : 100)),
        sortNo: Number(existing?.sortNo ?? (props.rules.length + 1) * 10),
        status: existing?.status ?? "0",
        conditions: JSON.parse(JSON.stringify(existing?.conditions || [])),
        formulaName: `${props.fee.feeName || "费目"}公式`,
        formulaCode: code("AMOUNT"),
        businessFormula: "",
        formulaExpr: existing?.amountFormula || ""
      }).forEach(([key, value]) => set(draft, key, value));
      assetMode.value = existing?.amountFormula && !existing?.amountFormulaCode ? "new" : "existing";
      testJson.value = seedSample(existing?.conditions);
      baseline.value = snapshot();
      if (existing?.amountFormulaCode) void loadFormula(existing.amountFormulaCode);
    }
    async function discardDraft() {
      if (!hasUnsavedChanges.value) return true;
      return ElMessageBox.confirm("当前金额公式尚未保存，是否放弃本次修改？", "切换金额公式", {
        confirmButtonText: "放弃修改",
        cancelButtonText: "继续编辑",
        type: "warning"
      }).then(() => true).catch(() => false);
    }
    async function selectRule(value) {
      if (value === selection.value || !await discardDraft()) return;
      loadSelection(value);
    }
    async function addFormulaRule() {
      if (!await discardDraft()) return;
      loadSelection("new");
      assetMode.value = props.formulas.length ? "existing" : "new";
      baseline.value = snapshot();
    }
    async function loadFormula(formulaCode) {
      const request = ++detailRequest;
      const formula = props.formulas.find((item) => item.formulaCode === formulaCode);
      loadingFormula.value = true;
      formulaSource.value = formula || {};
      try {
        if (formula?.formulaId && props.api.getFormula) {
          const detail = await props.api.getFormula(formula.formulaId);
          if (request !== detailRequest || draft.amountFormulaCode !== formulaCode) return;
          formulaSource.value = detail;
        }
      } catch (error) {
        if (request === detailRequest) ElMessage.error(error.message || "公式详情加载失败");
      } finally {
        if (request === detailRequest) loadingFormula.value = false;
      }
    }
    function newCondition() {
      draft.conditions.push({ variableCode: "", operatorCode: "EQ", compareValue: "", groupNo: 1, status: "0" });
    }
    function removeCondition(index) {
      draft.conditions.splice(index, 1);
      clearFormulaTestResult();
    }
    function fillTestSample() {
      testJson.value = seedSample(draft.conditions);
      clearFormulaTestResult();
    }
    function changeVariable(condition) {
      const variable = variableMap.value[condition.variableCode] || {};
      condition.operatorCode = variableKind(variable) === "option" ? "IN" : "EQ";
      condition.compareValue = "";
      condition.displayName = variable.variableName;
      emit("options", variable, "");
    }
    function payload() {
      return {
        ...JSON.parse(JSON.stringify(source.value)),
        sceneId: props.sceneId,
        feeId: props.fee.feeId,
        ruleCode: draft.ruleCode,
        ruleName: draft.ruleName,
        ruleType: "FORMULA",
        pricingMode: "TYPED",
        conditionLogic: "AND",
        priority: draft.priority,
        sortNo: draft.sortNo,
        status: draft.status,
        amountFormulaCode: assetMode.value === "existing" ? draft.amountFormulaCode : "",
        amountFormula: "",
        quantityVariableCode: "",
        pricingConfig: source.value.pricingConfig || {},
        conditions: draft.conditions.map((condition, index) => ({ ...condition, sceneId: props.sceneId, sortNo: index + 1, groupNo: 1 })),
        tiers: source.value.tiers || []
      };
    }
    async function save() {
      if (complexSource.value || saving.value || props.blocked) return;
      if (savedCodeAwaitingIdentity.value && !source.value.ruleId) {
        ElMessage.warning("此公式已应用到费目，请刷新当前费目后继续维护，避免重复新增");
        return;
      }
      if (!String(draft.ruleCode || "").trim() || !String(draft.ruleName || "").trim()) {
        ElMessage.warning("引用名称和编码不能为空，请检查高级设置");
        return;
      }
      if (assetMode.value === "existing" && !draft.amountFormulaCode) {
        ElMessage.warning("请选择金额公式，或新建一个金额公式");
        return;
      }
      if (assetMode.value === "new" && (!String(draft.formulaExpr || "").trim() || !String(draft.formulaName || "").trim())) {
        ElMessage.warning("请填写金额公式名称和表达式");
        return;
      }
      if (!formulaValidationResult.value.valid) {
        ElMessage.warning(formulaValidationResult.value.issues[0]?.message || "请检查金额公式表达式");
        return;
      }
      if (assetMode.value === "existing" && (String(currentFormula.value?.status ?? "0") !== "0" || String(currentFormula.value?.returnType || "NUMBER").toUpperCase() !== "NUMBER")) {
        ElMessage.warning("金额公式必须启用并返回数值，请在公式资产中调整");
        return;
      }
      if (draft.conditions.some((condition) => !condition.variableCode || !operatorOptionsForVariable(variableMap.value[condition.variableCode]).some((operator) => operator.value === condition.operatorCode) || !["IS_NULL", "IS_NOT_NULL"].includes(condition.operatorCode) && String(condition.compareValue ?? "").trim() === "")) {
        ElMessage.warning("请补全适用条件的要素、操作和值");
        return;
      }
      const rule = payload();
      saving.value = true;
      try {
        if (assetMode.value === "new") {
          if (!supported.value) throw new Error("当前接口未提供公式维护能力，请更新前端适配器");
          JSON.parse(testJson.value);
          await props.api.testFormula({ sceneId: props.sceneId, formulaExpr: draft.formulaExpr, inputJson: testJson.value, namespaceScope: "V,C,I,F,T" });
          const formulaAsset = {
            sceneId: props.sceneId,
            formulaCode: draft.formulaCode,
            formulaName: draft.formulaName,
            formulaExpr: draft.formulaExpr,
            businessFormula: draft.businessFormula,
            assetType: "FORMULA",
            workbenchMode: "EXPERT",
            workbenchPattern: "EXPRESSION",
            namespaceScope: "V,C,I,F,T",
            returnType: "NUMBER",
            status: "0",
            sortNo: 10,
            testCaseJson: testJson.value
          };
          await props.api.createFormula(formulaAsset);
          formulaSource.value = formulaAsset;
          rule.amountFormulaCode = draft.formulaCode;
          draft.amountFormulaCode = draft.formulaCode;
          assetMode.value = "existing";
          emit("assets");
        }
        const warnings = await props.api.previewRuleConflict(rule);
        if (warnings.length) {
          const proceed = await ElMessageBox.confirm(warnings.slice(0, 4).map((item) => item.message || item.summary).join("\n"), "检查适用范围", {
            confirmButtonText: "确认保存",
            cancelButtonText: "继续编辑",
            type: "warning"
          }).then(() => true).catch(() => false);
          if (!proceed) return;
        }
        let savedRule;
        if (props.api.saveRulesBatch && props.fingerprint) {
          const saved = await props.api.saveRulesBatch({ sceneId: props.sceneId, feeId: props.fee.feeId, rules: [rule], expectedFingerprint: props.fingerprint });
          savedRule = saved.rules?.find((item) => item.ruleCode === rule.ruleCode);
        } else if (rule.ruleId) await props.api.updateRule(rule);
        else await props.api.createRule(rule);
        if (savedRule?.ruleId) {
          source.value = JSON.parse(JSON.stringify(savedRule));
          draft.ruleId = savedRule.ruleId;
        } else if (!rule.ruleId) savedCodeAwaitingIdentity.value = rule.ruleCode;
        baseline.value = snapshot();
        selection.value = savedRule?.ruleId ? String(savedRule.ruleId) : rule.ruleId ? String(rule.ruleId) : `code:${rule.ruleCode}`;
        ElMessage.success("金额公式已应用到当前费目");
        emit("saved");
      } catch (error) {
        ElMessage.error(error.message || "金额公式保存失败");
      } finally {
        saving.value = false;
      }
    }
    async function test() {
      if (!props.api.testFormula) {
        ElMessage.warning("当前接口未提供公式试算");
        return;
      }
      const expression = assetMode.value === "new" ? draft.formulaExpr : formulaSource.value.formulaExpr;
      if (!expression) {
        ElMessage.warning("请先选择或填写金额公式");
        return;
      }
      if (!formulaValidationResult.value.valid) {
        ElMessage.warning(formulaValidationResult.value.issues[0]?.message || "请检查金额公式表达式");
        return;
      }
      testing.value = true;
      try {
        const input = JSON.parse(testJson.value);
        if (!input || Array.isArray(input) || typeof input !== "object") throw new Error("试算输入必须是 JSON 对象");
        const formulaResult = await props.api.testFormula({
          sceneId: props.sceneId,
          formulaExpr: expression,
          inputJson: testJson.value,
          namespaceScope: formulaNamespaceScope.value
        });
        const rule = payload();
        rule.amountFormulaCode = "";
        rule.amountFormula = expression;
        testResult.value = { formula: formulaResult, applicability: await props.api.previewRule({ rule, inputValues: input }) };
        ElMessage.success("公式与适用条件试算完成");
      } catch (error) {
        testResult.value = {};
        ElMessage.error(error.message || "金额公式试算失败");
      } finally {
        testing.value = false;
      }
    }
    watch(() => props.rules, () => {
      if (hasUnsavedChanges.value) return;
      const byCode = selection.value.startsWith("code:") ? formulaRules.value.find((rule) => `code:${rule.ruleCode}` === selection.value) : void 0;
      const existing = formulaRules.value.find((rule) => String(rule.ruleId) === selection.value);
      const target = byCode || existing || formulaRules.value[0];
      if (target) loadSelection(String(target.ruleId));
      else if (selection.value !== "new") {
        selection.value = "";
        source.value = {};
      }
    }, { immediate: true });
    watch(() => [formulaExpression.value, testJson.value, JSON.stringify(draft.conditions), assetMode.value, draft.amountFormulaCode], clearFormulaTestResult);
    watch(() => props.formulas, () => {
      if (assetMode.value === "existing" && draft.amountFormulaCode) void loadFormula(draft.amountFormulaCode);
    });
    const __returned__ = { discardChanges, props, emit, formulaRules, blockingMatrixRules, blockingMatrixRuleLabels, selection, draft, source, formulaSource, assetMode, baseline, saving, testing, loadingFormula, busy, testJson, testResult, clearFormulaTestResult, formulaExpression, formulaNamespaceScope, formulaValidationResult, advancedOpen, savedCodeAwaitingIdentity, get detailRequest() {
      return detailRequest;
    }, set detailRequest(v) {
      detailRequest = v;
    }, snapshot, hasUnsavedChanges, currentFormula, supported, complexSource, variableMap, code, seedSample, loadSelection, discardDraft, selectRule, addFormulaRule, loadFormula, newCondition, removeCondition, fillTestSample, changeVariable, payload, save, test, JsonEditor, FormulaCalculatorEditor, ConditionValueEditor, get operatorOptionsForVariable() {
      return operatorOptionsForVariable;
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

.fee-formula-editor { padding: 0 12px 14px; }
.formula-toolbar, .formula-section-title, .formula-footer { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin: 14px 0; }
.formula-toolbar { justify-content: space-between; }
.formula-rule-picker, .formula-toolbar-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.formula-rule-picker > span { color: #667085; font-size: 12px; }
.formula-rule-picker ::v-deep .el-select { width: min(360px, 34vw); }
.formula-toolbar-actions { justify-content: flex-end; }
.formula-form { margin-top: 12px; }
.formula-section-title { justify-content: space-between; }
.formula-section-title small, .formula-hint { color: #667085; font-size: 12px; line-height: 1.7; }
.formula-hint { display: block; }
.formula-section-title small { flex: 1; }
.formula-note { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 12px; padding: 10px 12px; border: 1px solid #f1d3a7; border-radius: 6px; background: #fdf6ec; color: #8a5a14; }
.formula-note-content { display: grid; gap: 3px; min-width: 0; font-size: 12px; line-height: 1.55; }
.formula-note-content strong { font-size: 13px; }
.formula-note-rules { color: #9a6a24; }
.formula-note ::v-deep .el-button { flex: 0 0 auto; }
.expression-preview { background: #f5f7fa; padding: 12px; border-radius: 5px; margin-bottom: 6px; }
.expression-preview strong { font-size: 13px; display: block; margin-bottom: 8px; }
.expression-preview code { white-space: pre-wrap; word-break: break-all; }
.formula-maintenance-grid { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(340px, 0.9fr); align-items: start; gap: 16px; }
.formula-main-column, .formula-test-sidebar { min-width: 0; }
.formula-asset-fields { display: grid; grid-template-columns: minmax(190px, 0.38fr) minmax(0, 1fr); align-items: end; gap: 0 12px; }
.formula-asset-fields ::v-deep .el-form-item { margin-bottom: 10px; }
.formula-create-note { margin: -2px 0 12px; color: #667085; font-size: 11px; line-height: 1.5; }
.formula-expression-item { margin-bottom: 0; }
.formula-conditions { margin-top: 10px; }
.formula-test-sidebar { position: sticky; top: 10px; display: grid; gap: 10px; padding: 12px; border: 1px solid #d9e2ee; border-radius: 8px; background: #f8fafc; }
.formula-test-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.formula-test-heading > div { display: grid; gap: 3px; min-width: 0; }
.formula-test-heading strong, .formula-test-result-heading strong { color: #344054; font-size: 13px; }
.formula-test-heading span, .formula-test-result-heading > span { color: #98a2b3; font-size: 11px; line-height: 1.5; }
.formula-test-sidebar ::v-deep .json-editor__toolbar { justify-content: flex-end; padding: 6px 8px; }
.formula-test-sidebar ::v-deep .json-editor__actions { flex: 1 1 100%; }
.formula-test-result { min-height: 170px; padding: 10px; border: 1px solid #e4e7ec; border-radius: 6px; background: #fff; }
.formula-test-result-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 24px; margin-bottom: 8px; }
.formula-test-result ::v-deep .el-empty { padding: 10px 0; }
.formula-test-run { width: 100%; }
.formula-advanced { margin: 16px 0; }
.formula-technical-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-bottom: 12px; }
.formula-technical-grid label { display: grid; gap: 6px; color: #667085; font-size: 12px; }
.formula-footer { justify-content: flex-end; margin-top: 14px; padding-top: 10px; border-top: 1px solid #ebeef5; }

@media (max-width: 1100px) {
  .formula-maintenance-grid { grid-template-columns: minmax(0, 1fr); }
  .formula-test-sidebar { position: static; }
}

@media (max-width: 700px) {
  .formula-asset-fields { grid-template-columns: minmax(0, 1fr); }
  .formula-rule-picker, .formula-rule-picker ::v-deep .el-select { width: 100%; }
  .formula-toolbar-actions { justify-content: flex-start; }
  .formula-note { align-items: flex-start; flex-direction: column; }
  .formula-technical-grid { grid-template-columns: minmax(0, 1fr); }
}

</style>
