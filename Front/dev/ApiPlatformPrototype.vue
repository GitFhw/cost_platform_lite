<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import {
  CircleCheck,
  Clock,
  Connection,
  DataLine,
  Link,
  Operation,
  Plus,
  Refresh,
  Search,
  Setting,
  View,
  Warning,
} from "@element-plus/icons-vue";
import { ElMessage } from "element-plus";

type PlatformView = "overview" | "connections" | "apis" | "mapping" | "runs";
interface Connector {
  id: string;
  name: string;
  domain: string;
  mode: string;
  endpoint: string;
  state: "正常" | "待配置";
  apiCount: number;
  lastSeen: string;
}
interface InterfaceAsset {
  code: string;
  name: string;
  connector: string;
  kind: string;
  method: string;
  path: string;
  state: "已发布" | "草稿";
  latency: string;
}

const activeView = ref<PlatformView>("overview");
const connectorDialogVisible = ref(false);
const mappingDialogVisible = ref(false);
const apiDrawerVisible = ref(false);
const selectedApi = ref<InterfaceAsset | null>(null);
const connectorSearch = ref("");
const apiSearch = ref("");
const mappingSearch = ref("");
const connectorForm = reactive({ name: "", domain: "基础数据", mode: "Dpos 接口平台", endpoint: "", description: "" });
const mappingForm = reactive({ sourcePath: "", elementCode: "", elementName: "", valueType: "文本", required: true });

const navigation: Array<{ key: PlatformView; label: string; icon: any }> = [
  { key: "overview", label: "接入总览", icon: DataLine },
  { key: "connections", label: "系统连接", icon: Connection },
  { key: "apis", label: "接口目录", icon: Link },
  { key: "mapping", label: "数据映射", icon: Operation },
  { key: "runs", label: "调用与同步", icon: Clock },
];

const connectors = ref<Connector[]>([
  { id: "SRC-01", name: "生产地磅系统", domain: "生产作业", mode: "自定义 Feign", endpoint: "dpos-api-synchronization", state: "正常", apiCount: 4, lastSeen: "刚刚" },
  { id: "SRC-02", name: "统一认证中心", domain: "组织与认证", mode: "Dpos 接口平台", endpoint: "接口目录 · 认证/字典", state: "正常", apiCount: 6, lastSeen: "2 分钟前" },
  { id: "SRC-03", name: "业务基础数据", domain: "业务主数据", mode: "Dpos 接口平台", endpoint: "接口目录 · 协力队/货类/货名", state: "正常", apiCount: 8, lastSeen: "5 分钟前" },
]);

const interfaces = ref<InterfaceAsset[]>([
  { code: "PRD-WEIGH-001", name: "查询完工证", connector: "生产地磅系统", kind: "自定义 Feign", method: "POST", path: "/work/complete/query", state: "已发布", latency: "86 ms" },
  { code: "PRD-WEIGH-002", name: "查询作业记录", connector: "生产地磅系统", kind: "自定义 Feign", method: "POST", path: "/work/record/page", state: "已发布", latency: "104 ms" },
  { code: "AUTH-DICT-003", name: "查询统一字典项", connector: "统一认证中心", kind: "Dpos 接口平台", method: "GET", path: "/dictionary/{typeCode}", state: "已发布", latency: "42 ms" },
  { code: "BIZ-TEAM-001", name: "协力队分页检索", connector: "业务基础数据", kind: "Dpos 接口平台", method: "GET", path: "/master/team?keyword=&page=", state: "已发布", latency: "68 ms" },
  { code: "BIZ-CARGO-002", name: "货类与货名检索", connector: "业务基础数据", kind: "Dpos 接口平台", method: "GET", path: "/master/cargo/search", state: "草稿", latency: "—" },
]);

const mappings = ref([
  { sourcePath: "workRecord.cargoCode", sourceName: "货种编码", elementCode: "CARGO_KIND", elementName: "计费货种", valueType: "字典", status: "已校验" },
  { sourcePath: "workRecord.teamId", sourceName: "协力队 ID", elementCode: "COOP_TEAM", elementName: "协力队", valueType: "业务主数据", status: "已校验" },
  { sourcePath: "workRecord.netWeight", sourceName: "净重（吨）", elementCode: "NET_WEIGHT", elementName: "结算吨数", valueType: "数值", status: "已校验" },
  { sourcePath: "workRecord.completedAt", sourceName: "完工时间", elementCode: "COMPLETED_AT", elementName: "完工时间", valueType: "日期时间", status: "已校验" },
]);

const runs = ref([
  { time: "2026-11-24 15:32:18", name: "地磅完工证同步", kind: "数据采集", count: "128 条", state: "成功", duration: "1.8 s", trace: "SYNC-20261124-153218" },
  { time: "2026-11-24 15:30:04", name: "协力队主数据检索", kind: "选项查询", count: "第 1 页 · 20 项", state: "成功", duration: "68 ms", trace: "OPT-20261124-153004" },
  { time: "2026-11-24 15:24:51", name: "地磅作业记录同步", kind: "数据采集", count: "3 条失败", state: "部分失败", duration: "2.4 s", trace: "SYNC-20261124-152451" },
  { time: "2026-11-24 15:10:00", name: "统一货类字典刷新", kind: "字典同步", count: "42 项", state: "成功", duration: "420 ms", trace: "SYNC-20261124-151000" },
]);

const filteredConnectors = computed(() => connectors.value.filter((item) =>
  `${item.name} ${item.domain} ${item.mode}`.toLowerCase().includes(connectorSearch.value.toLowerCase())));
const filteredInterfaces = computed(() => interfaces.value.filter((item) =>
  `${item.code} ${item.name} ${item.connector} ${item.path}`.toLowerCase().includes(apiSearch.value.toLowerCase())));
const filteredMappings = computed(() => mappings.value.filter((item) =>
  `${item.sourcePath} ${item.elementCode} ${item.elementName}`.toLowerCase().includes(mappingSearch.value.toLowerCase())));

function openApi(item: InterfaceAsset): void {
  selectedApi.value = item;
  apiDrawerVisible.value = true;
}

function openCreateConnector(): void {
  Object.assign(connectorForm, { name: "", domain: "基础数据", mode: "Dpos 接口平台", endpoint: "", description: "" });
  connectorDialogVisible.value = true;
}

function saveConnector(): void {
  if (!connectorForm.name.trim() || !connectorForm.endpoint.trim()) {
    ElMessage.warning("请填写系统名称和服务标识");
    return;
  }
  connectors.value.unshift({
    id: `SRC-${String(connectors.value.length + 1).padStart(2, "0")}`,
    name: connectorForm.name.trim(),
    domain: connectorForm.domain,
    mode: connectorForm.mode,
    endpoint: connectorForm.endpoint.trim(),
    state: "待配置",
    apiCount: 0,
    lastSeen: "尚未调用",
  });
  connectorDialogVisible.value = false;
  activeView.value = "connections";
  ElMessage.success("连接已加入方案草稿");
}

function openCreateMapping(): void {
  Object.assign(mappingForm, { sourcePath: "", elementCode: "", elementName: "", valueType: "文本", required: true });
  mappingDialogVisible.value = true;
}

function saveMapping(): void {
  if (!mappingForm.sourcePath.trim() || !mappingForm.elementCode.trim() || !mappingForm.elementName.trim()) {
    ElMessage.warning("请填写来源路径、要素编码和要素名称");
    return;
  }
  mappings.value.push({
    sourcePath: mappingForm.sourcePath.trim(),
    sourceName: "新增来源字段",
    elementCode: mappingForm.elementCode.trim(),
    elementName: mappingForm.elementName.trim(),
    valueType: mappingForm.valueType,
    status: "待校验",
  });
  mappingDialogVisible.value = false;
  ElMessage.success("字段映射已加入方案草稿");
}

function testInterface(item: InterfaceAsset): void {
  ElMessage.success(`${item.name} 测试请求已排入演示记录`);
  runs.value.unshift({
    time: "刚刚",
    name: item.name,
    kind: "接口测试",
    count: "返回 1 条示例数据",
    state: "成功",
    duration: item.latency,
    trace: `TEST-${item.code}`,
  });
}

function retryRun(item: typeof runs.value[number]): void {
  item.state = "成功";
  item.count = "重试成功 · 3 条";
  item.duration = "1.1 s";
  item.time = "刚刚";
  ElMessage.success(`${item.trace} 已在演示中重试成功`);
}

const requestExample = computed(() => selectedApi.value?.method === "GET"
  ? `GET ${selectedApi.value?.path || ""}\n\nkeyword=协力\npageNum=1\npageSize=20`
  : `POST ${selectedApi.value?.path || ""}\n\n{\n  "beginTime": "2026-11-24 00:00:00",\n  "endTime": "2026-11-24 23:59:59",\n  "pageNum": 1,\n  "pageSize": 100\n}`);
const responseExample = computed(() => selectedApi.value?.name.includes("协力队")
  ? `{"rows":[{"id":"TEAM-013","name":"一号协力队"}],"total":1,"hasMore":false}`
  : `{"rows":[{"bizNo":"WB-20261124-001","cargoCode":"COAL","teamId":"TEAM-013","netWeight":35.6,"completedAt":"2026-11-24 14:12:08"}],"total":1}`);
</script>

<template>
  <div class="api-platform-prototype">
    <header class="platform-hero">
      <div>
        <div class="hero-eyebrow">DATA INTEGRATION PLATFORM <el-tag type="warning" effect="dark" size="small">方案原型</el-tag></div>
        <h1>接口与数据接入平台</h1>
        <p>连接生产、认证和基础数据系统，统一管理接口契约、字段映射、同步任务与调用记录。</p>
      </div>
      <div class="hero-actions">
        <el-button :icon="Refresh" @click="ElMessage.info('演示数据已刷新')">刷新</el-button>
        <el-button type="primary" :icon="Plus" @click="openCreateConnector">新建系统连接</el-button>
      </div>
    </header>

    <div class="platform-layout">
      <aside class="platform-sidebar">
        <div class="sidebar-caption">集成管理</div>
        <button v-for="item in navigation" :key="item.key" :class="['nav-item', { active: activeView === item.key }]" @click="activeView = item.key">
          <el-icon><component :is="item.icon" /></el-icon><span>{{ item.label }}</span>
          <span v-if="item.key === 'runs'" class="nav-badge">3</span>
        </button>
        <div class="sidebar-divider" />
        <div class="sidebar-caption">当前方案</div>
        <div class="workspace-card">
          <strong>专煤外付</strong>
          <span>外付计费集成 · v0.1</span>
          <el-tag size="small" type="success" effect="plain">草稿</el-tag>
        </div>
        <div class="sidebar-note"><el-icon><Warning /></el-icon><span>演示数据仅用于方案讨论，当前未连接真实系统。</span></div>
      </aside>

      <main class="platform-main">
        <template v-if="activeView === 'overview'">
          <div class="metric-grid">
            <div class="metric-card"><span>已接入系统</span><strong>{{ connectors.length }}</strong><small><i class="status-dot green" /> 2 个业务域正常</small></div>
            <div class="metric-card"><span>接口资产</span><strong>{{ interfaces.length }}</strong><small>Feign、Dpos 接口平台、HTTP</small></div>
            <div class="metric-card"><span>今日采集记录</span><strong>2,481</strong><small>完工证与作业记录</small></div>
            <div class="metric-card"><span>24 小时成功率</span><strong>99.7<em>%</em></strong><small>失败记录可定位和重放</small></div>
          </div>

          <section class="panel flow-panel">
            <div class="panel-heading"><div><h2>外付计费数据流</h2><p>生产数据先进入外付业务库，再按映射调用计费核心。</p></div><el-tag type="success" effect="plain">链路运行中</el-tag></div>
            <div class="flow-lane">
              <div class="flow-node source-node"><span class="flow-icon"><el-icon><Connection /></el-icon></span><div><strong>生产地磅</strong><small>完工证 · 作业记录</small></div><span class="node-health">已连接</span></div>
              <span class="flow-arrow">→</span>
              <div class="flow-node"><span class="flow-icon blue"><el-icon><Link /></el-icon></span><div><strong>接口接入</strong><small>Feign / 接口目录</small></div></div>
              <span class="flow-arrow">→</span>
              <div class="flow-node"><span class="flow-icon violet"><el-icon><DataLine /></el-icon></span><div><strong>外付业务库</strong><small>原始记录 · 幂等键</small></div></div>
              <span class="flow-arrow">→</span>
              <div class="flow-node"><span class="flow-icon amber"><el-icon><Operation /></el-icon></span><div><strong>字段映射与计费</strong><small>场景 · 费目 · 要素</small></div></div>
              <span class="flow-arrow">→</span>
              <div class="flow-node result-node"><span class="flow-icon green"><el-icon><CircleCheck /></el-icon></span><div><strong>费用明细</strong><small>结果 · 报表</small></div></div>
            </div>
          </section>

          <div class="overview-columns">
            <section class="panel">
              <div class="panel-heading"><div><h2>系统连接</h2><p>连接方式与业务配置集中维护</p></div><el-button link type="primary" @click="activeView = 'connections'">查看全部</el-button></div>
              <div class="connection-list">
                <div v-for="source in connectors.slice(0, 3)" :key="source.id" class="connection-row">
                  <div class="connection-mark" :class="source.domain === '生产作业' ? 'mark-orange' : source.domain === '业务主数据' ? 'mark-violet' : 'mark-blue'"><el-icon><Connection /></el-icon></div>
                  <div class="connection-info"><strong>{{ source.name }}</strong><small>{{ source.domain }} · {{ source.mode }}</small></div>
                  <el-tag size="small" :type="source.state === '正常' ? 'success' : 'warning'" effect="plain">{{ source.state }}</el-tag>
                </div>
              </div>
            </section>
            <section class="panel">
              <div class="panel-heading"><div><h2>最近运行</h2><p>接口调用与业务记录同步状态</p></div><el-button link type="primary" @click="activeView = 'runs'">查看记录</el-button></div>
              <div class="recent-runs">
                <div v-for="item in runs.slice(0, 3)" :key="item.trace" class="recent-row">
                  <span class="run-state" :class="item.state === '成功' ? 'run-ok' : 'run-warn'"><el-icon><component :is="item.state === '成功' ? CircleCheck : Warning" /></el-icon></span>
                  <div class="recent-info"><strong>{{ item.name }}</strong><small>{{ item.time }} · {{ item.duration }}</small></div>
                  <el-tag size="small" :type="item.state === '成功' ? 'success' : 'warning'" effect="plain">{{ item.state }}</el-tag>
                </div>
              </div>
            </section>
          </div>
          <section class="design-principles">
            <div><span>01</span><strong>连接与要素分开</strong><small>接口、认证和分页配置放在连接器里；要素只引用目录编码和取值路径。</small></div>
            <div><span>02</span><strong>契约可检查</strong><small>请求/响应结构、字段映射和必填规则在调用前校验。</small></div>
            <div><span>03</span><strong>运行可追溯</strong><small>每条业务记录关联接口日志、计费输入、费用结果和重试状态。</small></div>
          </section>
        </template>

        <template v-else-if="activeView === 'connections'">
          <div class="page-toolbar"><div><h2>系统连接</h2><p>每个业务系统配置一次，接口资产在系统连接下统一管理。</p></div><div class="toolbar-actions"><el-input v-model="connectorSearch" clearable placeholder="搜索系统或接入方式" :prefix-icon="Search" /><el-button type="primary" :icon="Plus" @click="openCreateConnector">新建连接</el-button></div></div>
          <div class="source-grid">
            <article v-for="source in filteredConnectors" :key="source.id" class="source-card">
              <div class="source-card-top"><div class="connection-mark mark-blue"><el-icon><Connection /></el-icon></div><el-tag size="small" :type="source.state === '正常' ? 'success' : 'warning'" effect="plain">{{ source.state }}</el-tag></div>
              <h3>{{ source.name }}</h3><p>{{ source.domain }}</p>
              <div class="source-detail"><span>接入方式</span><strong>{{ source.mode }}</strong></div>
              <div class="source-detail"><span>服务标识</span><strong>{{ source.endpoint }}</strong></div>
              <div class="source-card-bottom"><span>{{ source.apiCount }} 个接口 · 最近 {{ source.lastSeen }}</span><el-button link type="primary" @click="activeView = 'apis'">管理接口</el-button></div>
            </article>
          </div>
          <section class="panel callout-panel"><el-icon><Setting /></el-icon><div><strong>连接器可插拔</strong><p>稳定、高频的接口走静态 Feign；已纳入 Dpos 接口目录的服务可通过目录 ID 调用；其他系统可接标准 HTTP 连接器。业务要素不保存密钥或整套请求参数。</p></div></section>
        </template>

        <template v-else-if="activeView === 'apis'">
          <div class="page-toolbar"><div><h2>接口目录</h2><p>统一登记接口契约、使用方、版本和健康状态。</p></div><div class="toolbar-actions"><el-input v-model="apiSearch" clearable placeholder="接口名称、编码、路径" :prefix-icon="Search" /><el-button type="primary" :icon="Plus" @click="ElMessage.info('新建接口契约在方案中以连接器为入口')">新建接口</el-button></div></div>
          <section class="panel table-panel">
            <el-table :data="filteredInterfaces" stripe>
              <el-table-column prop="name" label="接口名称" min-width="180"><template #default="{ row }"><button class="table-link" @click="openApi(row)">{{ row.name }}</button><small class="table-subtitle">{{ row.code }}</small></template></el-table-column>
              <el-table-column prop="connector" label="来源系统" min-width="145" />
              <el-table-column prop="kind" label="调用方式" width="145"><template #default="{ row }"><el-tag size="small" effect="plain">{{ row.kind }}</el-tag></template></el-table-column>
              <el-table-column label="契约" min-width="270"><template #default="{ row }"><code class="method-code" :class="row.method.toLowerCase()">{{ row.method }}</code><code>{{ row.path }}</code></template></el-table-column>
              <el-table-column prop="latency" label="平均耗时" width="100" />
              <el-table-column label="状态" width="100"><template #default="{ row }"><el-tag size="small" :type="row.state === '已发布' ? 'success' : 'info'" effect="plain">{{ row.state }}</el-tag></template></el-table-column>
              <el-table-column label="操作" width="160" fixed="right"><template #default="{ row }"><el-button link type="primary" @click="openApi(row)">契约</el-button><el-button link type="primary" @click="testInterface(row)">测试</el-button></template></el-table-column>
            </el-table>
          </section>
          <div class="api-platform-note"><el-icon><Warning /></el-icon><span>接口目录保存的是可复用契约和调用策略；每个计费要素只引用字典/主数据目录，不直接配置接口鉴权和 JSON 请求体。</span></div>
        </template>

        <template v-else-if="activeView === 'mapping'">
          <div class="page-toolbar"><div><h2>数据映射</h2><p>把完工证或作业记录字段映射成计费核心的标准要素。</p></div><div class="toolbar-actions"><el-input v-model="mappingSearch" clearable placeholder="搜索输入字段或要素" :prefix-icon="Search" /><el-button type="primary" :icon="Plus" @click="openCreateMapping">新增映射</el-button></div></div>
          <section class="panel mapping-context"><div class="context-icon"><el-icon><DataLine /></el-icon></div><div><strong>输入记录：地磅作业记录</strong><small>来源接口 PRD-WEIGH-002 · 去重键 workRecordId · 写入外付业务库后触发计费</small></div><el-tag type="success" effect="plain">映射已校验</el-tag></section>
          <section class="panel table-panel">
            <el-table :data="filteredMappings" stripe>
              <el-table-column label="来源记录字段" min-width="220"><template #default="{ row }"><code>{{ row.sourcePath }}</code><small class="table-subtitle">{{ row.sourceName }}</small></template></el-table-column>
              <el-table-column label="映射" width="70" align="center"><template #default><span class="mapping-arrow">→</span></template></el-table-column>
              <el-table-column label="计费要素" min-width="230"><template #default="{ row }"><strong>{{ row.elementName }}</strong><small class="table-subtitle">{{ row.elementCode }}</small></template></el-table-column>
              <el-table-column prop="valueType" label="类型" width="140" />
              <el-table-column label="校验" width="120"><template #default="{ row }"><el-tag size="small" :type="row.status === '已校验' ? 'success' : 'warning'" effect="plain">{{ row.status }}</el-tag></template></el-table-column>
              <el-table-column label="操作" width="110"><template #default="{ $index }"><el-button link type="danger" @click="mappings.splice($index, 1)">删除</el-button></template></el-table-column>
            </el-table>
          </section>
          <section class="panel mapping-footer"><div><strong>类型如何影响计费</strong><p>数字要素按数值比较；字典和主数据使用稳定编码匹配，候选项支持分页检索；日期要素使用日期语义。</p></div><el-button :icon="CircleCheck" type="success" plain @click="ElMessage.success('全部映射检查通过（演示）')">检查映射</el-button></section>
        </template>

        <template v-else>
          <div class="page-toolbar"><div><h2>调用与同步</h2><p>接口健康检查、业务记录采集、失败重试和链路追踪统一查看。</p></div><div class="toolbar-actions"><el-button :icon="Refresh" @click="ElMessage.success('运行记录已刷新')">刷新记录</el-button><el-button type="primary" :icon="Operation" @click="ElMessage.success('作业记录同步已启动（演示）')">立即同步</el-button></div></div>
          <section class="run-summary-grid"><div><span>今日调用</span><strong>3,842</strong></div><div><span>成功</span><strong class="success-number">3,829</strong></div><div><span>需处理</span><strong class="warning-number">13</strong></div><div><span>可重放</span><strong>13</strong></div></section>
          <section class="panel table-panel">
            <el-table :data="runs" stripe>
              <el-table-column prop="time" label="时间" width="170" />
              <el-table-column prop="name" label="任务 / 接口" min-width="190" />
              <el-table-column prop="kind" label="类型" width="110" />
              <el-table-column prop="count" label="数据量" width="150" />
              <el-table-column prop="duration" label="耗时" width="95" />
              <el-table-column prop="trace" label="追踪号" min-width="190" />
              <el-table-column label="状态" width="115"><template #default="{ row }"><el-tag size="small" :type="row.state === '成功' ? 'success' : 'warning'" effect="plain">{{ row.state }}</el-tag></template></el-table-column>
              <el-table-column label="操作" width="120"><template #default="{ row }"><el-button v-if="row.state !== '成功'" link type="primary" @click="retryRun(row)">重试</el-button><el-button link @click="ElMessage.info(`追踪 ${row.trace}（演示）`)">详情</el-button></template></el-table-column>
            </el-table>
          </section>
        </template>
      </main>
    </div>

    <el-drawer v-model="apiDrawerVisible" :title="selectedApi?.name || '接口契约'" size="720px">
      <div v-if="selectedApi" class="api-drawer-content">
        <div class="drawer-meta"><el-tag effect="plain">{{ selectedApi.kind }}</el-tag><el-tag type="success" effect="plain">{{ selectedApi.state }}</el-tag><code>{{ selectedApi.code }}</code></div>
        <div class="drawer-section"><h3>接口定义</h3><div class="api-definition"><code class="method-code" :class="selectedApi.method.toLowerCase()">{{ selectedApi.method }}</code><code>{{ selectedApi.path }}</code></div><p>来源系统：{{ selectedApi.connector }} · 平均耗时：{{ selectedApi.latency }}</p></div>
        <div class="drawer-section"><h3>请求示例</h3><pre>{{ requestExample }}</pre></div>
        <div class="drawer-section"><h3>响应契约</h3><pre>{{ responseExample }}</pre></div>
        <div class="drawer-section"><h3>调用策略</h3><div class="policy-list"><span>超时 <strong>3 秒</strong></span><span>重试 <strong>失败后 2 次</strong></span><span>分页 <strong>pageNum / pageSize</strong></span><span>日志 <strong>记录摘要与追踪号</strong></span></div></div>
        <el-button type="primary" :icon="Connection" @click="testInterface(selectedApi)">发送测试请求</el-button>
      </div>
    </el-drawer>

    <el-dialog v-model="connectorDialogVisible" title="新建系统连接" width="560px">
      <el-form label-width="112px">
        <el-form-item label="系统名称"><el-input v-model="connectorForm.name" placeholder="如：协力队基础数据" /></el-form-item>
        <el-form-item label="业务域"><el-select v-model="connectorForm.domain"><el-option label="生产作业" value="生产作业" /><el-option label="组织与认证" value="组织与认证" /><el-option label="业务主数据" value="业务主数据" /></el-select></el-form-item>
        <el-form-item label="调用方式"><el-select v-model="connectorForm.mode"><el-option label="自定义 Feign" value="自定义 Feign" /><el-option label="Dpos 接口平台" value="Dpos 接口平台" /><el-option label="标准 HTTP" value="标准 HTTP" /></el-select></el-form-item>
        <el-form-item label="服务 / 接口目录"><el-input v-model="connectorForm.endpoint" placeholder="Nacos 服务名或接口目录编码" /></el-form-item>
        <el-form-item label="说明"><el-input v-model="connectorForm.description" type="textarea" :rows="2" placeholder="连接用途和负责人" /></el-form-item>
      </el-form>
      <template #footer><el-button @click="connectorDialogVisible = false">取消</el-button><el-button type="primary" @click="saveConnector">保存草稿</el-button></template>
    </el-dialog>

    <el-dialog v-model="mappingDialogVisible" title="新增计费字段映射" width="560px">
      <el-form label-width="112px">
        <el-form-item label="来源字段路径"><el-input v-model="mappingForm.sourcePath" placeholder="如 workRecord.cargoCode" /></el-form-item>
        <el-form-item label="要素编码"><el-input v-model="mappingForm.elementCode" placeholder="如 CARGO_KIND" /></el-form-item>
        <el-form-item label="要素名称"><el-input v-model="mappingForm.elementName" placeholder="如 计费货种" /></el-form-item>
        <el-form-item label="值类型"><el-select v-model="mappingForm.valueType"><el-option label="文本" value="文本" /><el-option label="数值" value="数值" /><el-option label="字典" value="字典" /><el-option label="业务主数据" value="业务主数据" /><el-option label="日期时间" value="日期时间" /></el-select></el-form-item>
        <el-form-item label="必填"><el-switch v-model="mappingForm.required" /></el-form-item>
      </el-form>
      <template #footer><el-button @click="mappingDialogVisible = false">取消</el-button><el-button type="primary" @click="saveMapping">保存映射</el-button></template>
    </el-dialog>
  </div>
</template>

<style scoped>
.api-platform-prototype { --ink: #172b43; --muted: #6f8094; --line: #e4eaf1; --blue: #2872be; color: var(--ink); min-height: 820px; padding: 4px 10px 28px; }
.platform-hero { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; max-width: 1560px; margin: 0 auto 18px; padding: 20px 24px; background: linear-gradient(110deg, #f8fbff 0%, #f0f6fd 72%, #eaf3fc 100%); border: 1px solid #dce8f4; border-radius: 12px; }
.hero-eyebrow { display: flex; align-items: center; gap: 10px; color: #6280a0; font-size: 10px; letter-spacing: 1.5px; font-weight: 700; }
.platform-hero h1 { margin: 8px 0 5px; color: #183552; font-size: 25px; font-weight: 680; }
.platform-hero p, .panel-heading p, .page-toolbar p { margin: 0; color: var(--muted); font-size: 13px; }
.hero-actions { display: flex; gap: 8px; padding-top: 12px; }
.platform-layout { display: grid; grid-template-columns: 218px minmax(0, 1fr); gap: 18px; max-width: 1560px; margin: 0 auto; align-items: start; }
.platform-sidebar { position: sticky; top: 10px; min-height: 640px; padding: 14px 10px; background: #fff; border: 1px solid var(--line); border-radius: 10px; box-shadow: 0 4px 16px rgba(22, 47, 74, .035); }
.sidebar-caption { padding: 6px 10px 9px; color: #96a3b2; font-size: 11px; font-weight: 700; letter-spacing: .5px; }
.nav-item { width: 100%; display: flex; align-items: center; gap: 10px; min-height: 40px; padding: 0 11px; border: 0; border-radius: 7px; background: transparent; color: #566b82; font: inherit; font-size: 13px; text-align: left; cursor: pointer; }
.nav-item .el-icon { font-size: 16px; }
.nav-item:hover { color: #225f9f; background: #f4f8fc; }
.nav-item.active { color: #1d63a8; background: #eaf3fc; font-weight: 650; }
.nav-badge { margin-left: auto; min-width: 19px; padding: 1px 5px; border-radius: 10px; background: #fff0db; color: #bc7420; font-size: 11px; text-align: center; }
.sidebar-divider { margin: 14px 8px; border-top: 1px solid var(--line); }
.workspace-card { position: relative; display: grid; gap: 6px; margin: 2px 7px; padding: 12px; border: 1px solid var(--line); border-radius: 8px; }
.workspace-card strong { font-size: 13px; }.workspace-card span { color: var(--muted); font-size: 11px; }.workspace-card .el-tag { justify-self: start; margin-top: 2px; }
.sidebar-note { display: flex; gap: 7px; align-items: flex-start; margin: 20px 8px 0; color: #8695a5; font-size: 11px; line-height: 1.55; }.sidebar-note .el-icon { flex: 0 0 auto; margin-top: 2px; color: #d59b46; }
.platform-main { display: grid; gap: 16px; min-width: 0; }
.metric-grid, .run-summary-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.metric-card, .run-summary-grid > div { display: grid; gap: 8px; min-height: 108px; padding: 16px 18px; background: #fff; border: 1px solid var(--line); border-radius: 9px; box-shadow: 0 3px 12px rgba(22, 47, 74, .025); }
.metric-card > span, .run-summary-grid span { color: var(--muted); font-size: 12px; }.metric-card strong, .run-summary-grid strong { color: #1d3c5d; font-size: 25px; line-height: 1; font-weight: 650; }.metric-card em { margin-left: 2px; font-size: 15px; font-style: normal; }.metric-card small { color: #8b9aaa; font-size: 11px; }.status-dot { display: inline-block; width: 6px; height: 6px; margin: 0 4px 1px 0; border-radius: 50%; }.status-dot.green { background: #37a56c; }
.panel { min-width: 0; padding: 17px 18px; background: #fff; border: 1px solid var(--line); border-radius: 9px; box-shadow: 0 3px 12px rgba(22, 47, 74, .025); }
.panel-heading, .page-toolbar { display: flex; justify-content: space-between; align-items: center; gap: 16px; }.panel-heading h2, .page-toolbar h2 { margin: 0 0 4px; font-size: 15px; font-weight: 650; color: #1e3956; }
.flow-panel { padding-bottom: 22px; }.flow-lane { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 21px; overflow: auto; }
.flow-node { flex: 1 0 130px; display: flex; align-items: center; gap: 9px; min-height: 68px; padding: 10px; border: 1px solid #e5ebf2; border-radius: 8px; background: #fbfcfe; }.flow-node strong { display: block; white-space: nowrap; font-size: 12px; }.flow-node small { display: block; margin-top: 4px; white-space: nowrap; color: #8594a4; font-size: 10px; }.flow-icon { display: grid; place-items: center; width: 34px; height: 34px; flex: 0 0 34px; border-radius: 9px; background: #fff0e2; color: #da8a30; font-size: 17px; }.flow-icon.blue { background: #e8f2fc; color: #367dbb; }.flow-icon.violet { background: #f0ebfb; color: #8061b6; }.flow-icon.amber { background: #fff4df; color: #c28c2d; }.flow-icon.green { background: #e6f5ec; color: #3c9b68; }.flow-arrow { flex: 0 0 auto; color: #9aabbb; font-size: 16px; }.node-health { margin-left: auto; color: #38976a; font-size: 10px; white-space: nowrap; }
.overview-columns { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }.connection-list, .recent-runs { display: grid; margin-top: 10px; }.connection-row, .recent-row { display: flex; align-items: center; gap: 10px; min-height: 58px; border-bottom: 1px solid #eff2f6; }.connection-row:last-child, .recent-row:last-child { border-bottom: 0; }.connection-mark { display: grid; place-items: center; width: 34px; height: 34px; flex: 0 0 34px; border-radius: 9px; background: #eaf3fc; color: #3e7eb8; }.mark-orange { background: #fff0e5; color: #cc8541; }.mark-violet { background: #f0ebfb; color: #8061b6; }.connection-info, .recent-info { flex: 1; min-width: 0; }.connection-info strong, .recent-info strong { display: block; font-size: 12px; font-weight: 600; }.connection-info small, .recent-info small { display: block; margin-top: 4px; overflow: hidden; color: #8493a3; font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }.run-state { display: grid; place-items: center; width: 25px; height: 25px; border-radius: 50%; }.run-ok { background: #e7f5ec; color: #3b9b69; }.run-warn { background: #fff4e1; color: #c38b2f; }
.design-principles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; padding: 14px 17px; border: 1px solid #dce8f4; border-radius: 9px; background: #f7faff; }.design-principles > div { display: grid; grid-template-columns: 28px 1fr; column-gap: 8px; row-gap: 4px; }.design-principles span { grid-row: span 2; color: #78a0c8; font-size: 12px; font-weight: 700; }.design-principles strong { font-size: 12px; }.design-principles small { color: #7b8b9b; font-size: 10px; line-height: 1.5; }
.page-toolbar { margin-bottom: 1px; }.toolbar-actions { display: flex; align-items: center; gap: 8px; }.toolbar-actions .el-input { width: 250px; }
.source-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 13px; }.source-card { padding: 17px; background: #fff; border: 1px solid var(--line); border-radius: 9px; }.source-card-top { display: flex; justify-content: space-between; align-items: center; }.source-card h3 { margin: 15px 0 3px; font-size: 14px; }.source-card > p { margin: 0 0 12px; color: var(--muted); font-size: 11px; }.source-detail { display: flex; justify-content: space-between; gap: 10px; padding: 8px 0; border-top: 1px solid #f0f3f7; font-size: 11px; }.source-detail span { color: #8593a1; }.source-detail strong { text-align: right; font-weight: 550; }.source-card-bottom { display: flex; align-items: center; justify-content: space-between; margin-top: 9px; padding-top: 10px; border-top: 1px solid #f0f3f7; color: #8a98a7; font-size: 10px; }
.callout-panel, .mapping-context, .mapping-footer { display: flex; align-items: center; gap: 14px; }.callout-panel > .el-icon { flex: 0 0 auto; color: #3980bc; font-size: 20px; }.callout-panel strong, .mapping-context strong, .mapping-footer strong { font-size: 13px; }.callout-panel p, .mapping-footer p { margin: 5px 0 0; color: var(--muted); font-size: 11px; line-height: 1.6; }.callout-panel > div, .mapping-footer > div { flex: 1; }
.table-panel { padding: 8px 14px; }.table-link { padding: 0; border: 0; background: none; color: #286eac; font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }.table-subtitle { display: block; margin-top: 4px; color: #8b99a8; font-size: 10px; }.method-code { display: inline-block; margin-right: 7px; padding: 2px 5px; border-radius: 4px; background: #e8f2fc; color: #3478b5; font-size: 10px; }.method-code.post { background: #f0ebfb; color: #795bb3; }.method-code.get { background: #e8f5ed; color: #35875d; }.method-code.put { background: #fff4df; color: #ae7a28; }.table-panel code, .api-definition code, .drawer-meta code { color: #536a82; font-size: 10px; }.api-platform-note { display: flex; align-items: flex-start; gap: 8px; padding: 12px 14px; border-radius: 7px; background: #f3f8fd; color: #62809b; font-size: 11px; line-height: 1.6; }.api-platform-note .el-icon { margin-top: 2px; color: #4385bc; }
.mapping-context { padding: 13px 16px; }.context-icon { display: grid; place-items: center; width: 37px; height: 37px; border-radius: 9px; background: #eaf3fc; color: #3980bc; font-size: 18px; }.mapping-context > div:nth-child(2) { display: grid; gap: 4px; flex: 1; }.mapping-context small { color: #8493a3; font-size: 10px; }.mapping-arrow { color: #93a7bb; font-size: 16px; }.mapping-footer { justify-content: space-between; }.run-summary-grid > div { min-height: 86px; }.run-summary-grid strong { font-size: 23px; }.success-number { color: #3c9364 !important; }.warning-number { color: #c28631 !important; }
.api-drawer-content { display: grid; gap: 18px; padding: 0 3px 15px; }.drawer-meta { display: flex; align-items: center; gap: 8px; }.drawer-meta code { margin-left: auto; }.drawer-section h3 { margin: 0 0 9px; font-size: 13px; }.drawer-section p { margin: 8px 0 0; color: #798b9e; font-size: 11px; }.api-definition { display: flex; align-items: center; padding: 10px; border: 1px solid var(--line); border-radius: 6px; background: #fafcff; }.drawer-section pre { margin: 0; padding: 12px; overflow: auto; border: 1px solid #e6ebf1; border-radius: 6px; background: #f8fafc; color: #435b74; font: 11px/1.65 Consolas, monospace; white-space: pre-wrap; }.policy-list { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }.policy-list span { padding: 9px; border: 1px solid #edf1f5; border-radius: 6px; color: #8291a0; font-size: 10px; }.policy-list strong { margin-left: 5px; color: #435b74; font-weight: 550; }
@media (max-width: 1080px) { .platform-layout { grid-template-columns: 185px minmax(0, 1fr); gap: 12px; }.source-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }.flow-node { flex-basis: 120px; } }
@media (max-width: 760px) { .platform-hero, .page-toolbar { align-items: flex-start; flex-direction: column; }.hero-actions, .toolbar-actions { width: 100%; flex-wrap: wrap; }.toolbar-actions .el-input { flex: 1; width: auto; }.platform-layout { grid-template-columns: 1fr; }.platform-sidebar { position: static; min-height: auto; display: flex; flex-wrap: nowrap; gap: 5px; padding: 8px; overflow-x: auto; }.sidebar-caption, .sidebar-divider, .workspace-card, .sidebar-note { display: none; }.nav-item { width: auto; flex: 0 0 auto; justify-content: flex-start; white-space: nowrap; }.nav-item span:not(.nav-badge) { font-size: 11px; }.metric-grid, .run-summary-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }.overview-columns, .design-principles, .source-grid { grid-template-columns: 1fr; }.flow-lane { justify-content: flex-start; }.flow-node { flex-basis: 160px; }.flow-arrow { flex-basis: 18px; }.mapping-context { flex-wrap: wrap; } }
</style>
