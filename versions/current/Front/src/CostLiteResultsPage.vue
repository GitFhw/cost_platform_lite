<script setup lang="ts">
import { computed, inject, onMounted, reactive, ref } from "vue";
import { ElMessage } from "element-plus";
import { COST_LITE_API_KEY, type CostLiteApi, type CostLiteRecord } from "./costLiteApi";

const props = defineProps<{ api?: CostLiteApi }>();
const injectedApi = inject(COST_LITE_API_KEY, undefined);
const resolvedApi = computed(() => props.api || injectedApi);
const currentMonth = new Date().getFullYear() + "-" + String(new Date().getMonth() + 1).padStart(2, "0");
const params = new URLSearchParams(window.location.search);
const filters = reactive({
  sceneId: params.get("sceneId") || "",
  billMonth: params.get("billMonth") || currentMonth,
  taskId: params.get("taskId") || "",
  taskNo: params.get("taskNo") || "",
  objectDimension: params.get("objectDimension") || "",
  bizNo: params.get("bizNo") || "",
  feeCode: params.get("feeCode") || "",
  objectCode: params.get("objectCode") || "",
  objectName: params.get("objectName") || "",
  resultStatus: params.get("resultStatus") || "",
});
const scenes = ref<CostLiteRecord[]>([]);
const formalEnabled = ref(false);
const rows = ref<CostLiteRecord[]>([]);
const total = ref(0);
const stats = ref<CostLiteRecord>({});
const pageNum = ref(1);
const pageSize = 20;
const loading = reactive({ scenes: false, results: false, detail: false });
const pageError = ref("");
const detailVisible = ref(false);
const detail = ref<CostLiteRecord>({});
const ledger = computed(() => detail.value.ledger || {});
const inputFields = computed(() => {
  const raw = detail.value.inputJson;
  if (!raw) return [];
  try {
    const value = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!value || typeof value !== "object") return [{ key: "输入数据", value }];
    return Object.entries(value).map(([key, fieldValue]) => ({ key, value: formatValue(fieldValue) }));
  } catch { return [{ key: "输入数据", value: String(raw) }]; }
});

function getApi(): CostLiteApi {
  if (!resolvedApi.value) throw new Error("尚未配置轻量计费 API");
  return resolvedApi.value;
}

async function initialize(): Promise<void> {
  loading.scenes = true;
  try {
    const [page, bootstrap] = await Promise.all([
      getApi().listScenes({ pageNum: 1, pageSize: 100 }),
      getApi().bootstrap(),
    ]);
    scenes.value = page.rows;
    formalEnabled.value = Boolean(bootstrap.formalEnabled);
  } catch (error) {
    pageError.value = error instanceof Error ? error.message : "场景列表加载失败";
  } finally {
    loading.scenes = false;
  }
  await search();
}

async function search(): Promise<void> {
  if (!formalEnabled.value) {
    rows.value = [];
    total.value = 0;
    stats.value = {};
    return;
  }
  loading.results = true;
  pageError.value = "";
  try {
    const query = {
      sceneId: filters.sceneId || undefined,
      billMonth: filters.billMonth || undefined,
      taskId: filters.taskId || undefined,
      taskNo: filters.taskNo || undefined,
      objectDimension: filters.objectDimension || undefined,
      bizNo: filters.bizNo || undefined,
      feeCode: filters.feeCode || undefined,
      objectCode: filters.objectCode || undefined,
      objectName: filters.objectName || undefined,
      resultStatus: filters.resultStatus || undefined,
      pageNum: pageNum.value,
      pageSize,
    };
    const page = await getApi().listResults(query);
    rows.value = page.rows;
    total.value = page.total;
    stats.value = {};
    if (getApi().getResultStats) {
      try { stats.value = await getApi().getResultStats(query); } catch { stats.value = {}; }
    }
  } catch (error) {
    rows.value = [];
    total.value = 0;
    pageError.value = error instanceof Error ? error.message : "费用结果查询失败";
  } finally {
    loading.results = false;
  }
}

async function openDetail(row: CostLiteRecord): Promise<void> {
  if (!row.resultId) return;
  detailVisible.value = true;
  loading.detail = true;
  detail.value = {};
  try {
    detail.value = await getApi().getResult(row.resultId);
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "费用明细加载失败");
  } finally {
    loading.detail = false;
  }
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "-";
  if (typeof value === "object") return JSON.stringify(value, null, 2);
  return String(value);
}

function formatAmount(value: unknown): string {
  if (value === null || value === undefined || value === "") return "-";
  const amount = Number(value);
  return Number.isFinite(amount) ? amount.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 6 }) : "-";
}

function statusText(value: unknown): string {
  const status = String(value || "").toUpperCase();
  const labels: Record<string, string> = { SUCCESS: "成功", FAILED: "失败", ADJUSTED: "已调整" };
  return labels[status] || String(value || "未知");
}

function statusType(value: unknown): string {
  const status = String(value || "").toUpperCase();
  if (status === "SUCCESS") return "success";
  if (status === "FAILED") return "danger";
  if (status === "ADJUSTED") return "warning";
  return "info";
}

function handlePageChange(value: number): void {
  pageNum.value = value;
  void search();
}

onMounted(() => { void initialize(); });
</script>

<template>
  <main class="results-page" v-loading="loading.scenes">
    <header class="page-heading">
      <div><h1>费用查询</h1><p>按账期、任务和业务对象定位正式费用结果；打开明细可核对原始输入字段与费用金额。</p></div>
      <el-button :loading="loading.results" :disabled="!formalEnabled" @click="search">刷新结果</el-button>
    </header>
    <el-alert v-if="pageError" type="error" :title="pageError" :closable="false" show-icon class="page-alert" />
    <el-alert v-if="!pageError && !formalEnabled" type="warning" title="正式费用查询尚未启用" description="请在后端设置 cost.lite.formal-enabled=true 并重启服务后查询。空库只需初始化一次 cost-lite-init.sql；不要重复执行。配置与试算功能不受影响。" :closable="false" show-icon class="page-alert" />
    <section class="query-section">
      <el-form :model="filters" label-position="top" class="query-form" @submit.prevent="pageNum = 1; search()">
        <el-form-item label="计费场景">
          <el-select v-model="filters.sceneId" clearable filterable placeholder="全部场景">
            <el-option v-for="scene in scenes" :key="scene.sceneId" :label="(scene.sceneName || scene.sceneCode) + ' / ' + scene.sceneCode" :value="scene.sceneId" />
          </el-select>
        </el-form-item>
        <el-form-item label="账期"><el-date-picker v-model="filters.billMonth" type="month" value-format="YYYY-MM" clearable placeholder="全部账期" /></el-form-item>
        <el-form-item label="任务号"><el-input v-model="filters.taskNo" clearable placeholder="输入任务号" /></el-form-item>
        <el-form-item label="核算对象维度"><el-input v-model="filters.objectDimension" clearable placeholder="如 ORDER、VESSEL" /></el-form-item>
        <el-form-item label="业务单号"><el-input v-model="filters.bizNo" clearable placeholder="输入业务单号" /></el-form-item>
        <el-form-item label="费用编码"><el-input v-model="filters.feeCode" clearable placeholder="输入费用编码" /></el-form-item>
        <el-form-item label="对象编码"><el-input v-model="filters.objectCode" clearable placeholder="输入核算对象编码" /></el-form-item>
        <el-form-item label="对象名称"><el-input v-model="filters.objectName" clearable placeholder="输入核算对象名称" /></el-form-item>
        <el-form-item label="结果状态">
          <el-select v-model="filters.resultStatus" clearable placeholder="全部状态">
            <el-option label="成功" value="SUCCESS" /><el-option label="失败" value="FAILED" /><el-option label="已调整" value="ADJUSTED" />
          </el-select>
        </el-form-item>
        <div class="query-actions"><el-button @click="Object.assign(filters, { sceneId: '', billMonth: '', taskId: '', taskNo: '', objectDimension: '', bizNo: '', feeCode: '', objectCode: '', objectName: '', resultStatus: '' }); pageNum = 1; search()">清空</el-button><el-button type="primary" :disabled="!formalEnabled" @click="pageNum = 1; search()">查询</el-button></div>
      </el-form>
    </section>
    <section class="results-section">
      <div class="results-toolbar"><span>共 {{ total.toLocaleString() }} 条结果</span><span v-if="filters.taskId" class="scope-text">当前任务 ID：{{ filters.taskId }}</span></div>
      <div v-if="Object.keys(stats).length" class="results-stats">
        <span>结果数 <strong>{{ Number(stats.resultCount || 0).toLocaleString() }}</strong></span>
        <span>涉及任务 <strong>{{ Number(stats.taskCount || 0).toLocaleString() }}</strong></span>
        <span>异常结果 <strong>{{ Number(stats.abnormalCount || 0).toLocaleString() }}</strong></span>
        <span>金额合计 <strong>{{ formatAmount(stats.amountTotal) }}</strong></span>
      </div>
      <el-table v-loading="loading.results" :data="rows" row-key="resultId" empty-text="没有找到费用结果" @row-dblclick="openDetail">
        <el-table-column prop="billMonth" label="账期" width="100" />
        <el-table-column prop="taskNo" label="任务号" min-width="180" show-overflow-tooltip />
        <el-table-column prop="bizNo" label="业务单号" min-width="145" show-overflow-tooltip />
        <el-table-column label="核算对象" min-width="190"><template #default="scope"><span>{{ scope.row.objectName || scope.row.objectCode || '-' }}</span><small class="sub-value">{{ scope.row.objectDimension || '' }}</small></template></el-table-column>
        <el-table-column label="费用" min-width="180"><template #default="scope"><strong>{{ scope.row.feeName || scope.row.feeCode || '-' }}</strong><small class="sub-value">{{ scope.row.feeCode || '' }}</small></template></el-table-column>
        <el-table-column prop="quantityValue" label="数量" width="105" align="right" />
        <el-table-column label="单价" width="120" align="right"><template #default="scope">{{ formatAmount(scope.row.unitPrice) }}</template></el-table-column>
        <el-table-column label="金额" width="135" align="right"><template #default="scope"><strong>{{ formatAmount(scope.row.amountValue) }}</strong><small class="sub-value">{{ scope.row.currencyCode || '' }}</small></template></el-table-column>
        <el-table-column label="状态" width="100"><template #default="scope"><el-tag :type="statusType(scope.row.resultStatus)">{{ statusText(scope.row.resultStatus) }}</el-tag></template></el-table-column>
        <el-table-column label="操作" width="90" fixed="right"><template #default="scope"><el-button link type="primary" @click="openDetail(scope.row)">明细</el-button></template></el-table-column>
      </el-table>
      <el-pagination v-if="total > pageSize" :current-page="pageNum" :page-size="pageSize" :total="total" layout="total, prev, pager, next" class="pagination" @current-change="handlePageChange" />
    </section>

    <el-drawer v-model="detailVisible" title="费用明细" size="min(980px, 96vw)">
      <div v-loading="loading.detail" class="detail-content">
        <el-descriptions v-if="ledger.resultId" :column="3" border>
          <el-descriptions-item label="账期">{{ ledger.billMonth || '-' }}</el-descriptions-item>
          <el-descriptions-item label="任务号">{{ ledger.taskNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="业务单号">{{ ledger.bizNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="对象维度">{{ ledger.objectDimension || '-' }}</el-descriptions-item>
          <el-descriptions-item label="核算对象">{{ ledger.objectName || '-' }} / {{ ledger.objectCode || '-' }}</el-descriptions-item>
          <el-descriptions-item label="费用">{{ ledger.feeName || '-' }} / {{ ledger.feeCode || '-' }}</el-descriptions-item>
          <el-descriptions-item label="结果状态">{{ statusText(ledger.resultStatus) }}</el-descriptions-item>
          <el-descriptions-item label="数量">{{ formatAmount(ledger.quantityValue) }} {{ ledger.unitCode || '' }}</el-descriptions-item>
          <el-descriptions-item label="命中单价">{{ formatAmount(ledger.unitPrice) }}</el-descriptions-item>
          <el-descriptions-item label="结果金额">{{ formatAmount(ledger.amountValue) }} {{ ledger.currencyCode || '' }}</el-descriptions-item>
        </el-descriptions>
        <div class="detail-heading"><div><h3>原始输入字段</h3><p>来自该任务中同一业务单号的输入记录。</p></div></div>
        <el-table :data="inputFields" border empty-text="该条结果没有可关联的原始输入记录">
          <el-table-column prop="key" label="字段" width="220" />
          <el-table-column label="输入值" min-width="280"><template #default="scope"><pre class="input-value">{{ scope.row.value }}</pre></template></el-table-column>
        </el-table>
        <el-collapse v-if="detail.trace" class="trace-collapse"><el-collapse-item title="计算追溯" name="trace"><pre>{{ JSON.stringify(detail.trace, null, 2) }}</pre></el-collapse-item></el-collapse>
      </div>
    </el-drawer>
  </main>
</template>

<style scoped>
.results-page { max-width: 1600px; margin: 0 auto; color: #1d2938; }
.page-heading, .results-toolbar, .detail-heading { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.page-heading { margin: 0 0 18px; }
.page-heading h1 { margin: 0; font-size: 24px; font-weight: 650; }
.page-heading p { margin: 6px 0 0; color: #68788c; font-size: 13px; }
.page-alert { margin-bottom: 14px; }
.query-section, .results-section { margin-top: 14px; padding: 18px; border: 1px solid #e1e7ef; border-radius: 6px; background: #fff; }
.query-form { display: grid; grid-template-columns: repeat(4, minmax(150px, 1fr)); column-gap: 16px; }
.query-form :deep(.el-select), .query-form :deep(.el-date-editor) { width: 100%; }
.query-actions { display: flex; align-items: center; justify-content: flex-end; gap: 8px; padding-bottom: 18px; }
.results-toolbar { margin-bottom: 12px; color: #58697d; font-size: 13px; }
.results-stats { display: flex; flex-wrap: wrap; gap: 12px 28px; margin: 0 0 14px; padding: 10px 0; border-block: 1px solid #edf0f4; color: #627286; font-size: 12px; }
.results-stats strong { margin-left: 6px; color: #1d2938; font-size: 14px; font-weight: 650; }
.scope-text { color: #8290a1; }
.sub-value { display: block; margin-top: 3px; color: #8290a1; font-size: 11px; }
.pagination { justify-content: flex-end; margin-top: 16px; }
.detail-content { display: grid; gap: 18px; }
.detail-heading { margin-top: 4px; }
.detail-heading h3 { margin: 0; font-size: 15px; }
.detail-heading p { margin: 5px 0 0; color: #758398; font-size: 12px; }
.input-value, .trace-collapse pre { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font-family: Consolas, Menlo, monospace; font-size: 12px; line-height: 1.5; }
.trace-collapse pre { max-height: 340px; overflow: auto; }
@media (max-width: 1000px) { .query-form { grid-template-columns: repeat(2, minmax(140px, 1fr)); } }
@media (max-width: 640px) {
  .query-form { grid-template-columns: minmax(0, 1fr); }
  .query-section, .results-section { padding: 12px; }
  .page-heading { align-items: flex-start; }
}
</style>
