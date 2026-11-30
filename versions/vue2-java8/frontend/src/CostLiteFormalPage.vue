<template>
  <div class="formal-page" v-loading="loading.scenes">
    <header class="page-heading">
      <div><h1>正式核算</h1><p>按生效版本提交单笔或批量任务，并查看执行进度。</p></div>
      <el-button :loading="loading.tasks" :disabled="!formalEnabled" @click="loadTasks">刷新任务</el-button>
    </header>
    <el-alert v-if="pageError" type="error" :title="pageError" :closable="false" show-icon />
    <el-alert v-if="!pageError && !formalEnabled" type="warning" title="正式核算尚未启用" description="请联系管理员启用正式核算。" :closable="false" show-icon />
    <el-alert v-if="taskError" type="warning" :title="taskError" :closable="false" show-icon />
    <section class="formal-section">
      <div class="section-heading"><div><h2>新建任务</h2><p>正式任务固定使用所选场景当前生效版本。</p></div></div>
      <el-form :model="form" label-position="top" class="formal-form">
        <el-form-item label="计费场景">
          <el-select v-model="form.sceneId" filterable placeholder="选择场景" class="wide-control" :disabled="!scenes.length">
            <el-option v-for="scene in scenes" :key="scene.sceneId" :label="(scene.sceneName || scene.sceneCode) + ' / ' + scene.sceneCode" :value="scene.sceneId" />
          </el-select>
        </el-form-item>
        <el-form-item label="生效版本">
          <el-select v-model="form.versionId" placeholder="暂无生效版本，请先发布并生效" :disabled="!selectedScene || !selectedScene.activeVersionId" class="wide-control"><el-option v-if="selectedScene && selectedScene.activeVersionId" :label="String(selectedScene.activeVersionNo || selectedScene.activeVersionId)" :value="selectedScene.activeVersionId" /></el-select>
        </el-form-item>
        <el-form-item label="核算账期">
          <el-date-picker v-model="form.billMonth" type="month" value-format="yyyy-MM" placeholder="选择账期" class="wide-control" />
        </el-form-item>
        <el-form-item label="任务方式">
          <el-radio-group :value="form.mode" @change="changeMode">
            <el-radio-button label="single">单笔核算</el-radio-button>
            <el-radio-button label="batch">批量核算</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="输入业务数据 JSON" class="input-field">
          <template #label><span>输入业务数据 JSON</span><el-button link type="primary" :loading="loading.template" @click="loadInputTemplate">填入输入模板</el-button></template>
          <el-input v-model="form.inputJson" type="textarea" :rows="14" placeholder="单笔输入对象；批量输入对象数组" />
          <small v-if="inputShapeMessage" class="field-error">{{ inputShapeMessage }}</small>
          <small v-else class="field-help">每个业务对象会保留原始输入字段，并在费用明细中对应单价、数量和金额。</small>
        </el-form-item>
        <el-form-item label="备注" class="remark-field"><el-input v-model="form.remark" maxlength="200" show-word-limit placeholder="可选" /></el-form-item>
      </el-form>
      <div class="form-actions">
        <el-button type="primary" :loading="loading.precheck" :disabled="!canPrecheck" @click="runPrecheck">预检查</el-button>
        <el-button type="success" :loading="loading.submit" :disabled="!canPrecheck || !precheckResult.passed || loading.precheck" @click="submitFormalTask">提交正式核算</el-button>
      </div>
      <div v-if="precheckResult.items" class="precheck-panel">
        <el-alert :type="precheckResult.passed ? 'success' : 'error'" :title="String(precheckResult.message || '预检查完成')" :closable="false" show-icon />
        <div class="precheck-counts"><span>输入 {{ precheckResult.inputCount || 0 }} 条</span><span>阻断 {{ precheckResult.blockingCount || 0 }} 项</span><span>提醒 {{ precheckResult.warningCount || 0 }} 项</span></div>
        <ul v-if="blockingItems.length || warningItems.length" class="precheck-list">
          <li v-for="(item, index) in blockingItems.concat(warningItems)" :key="String(item.code || item.title || index)">
            <el-tag :type="item.level === 'BLOCKING' ? 'danger' : 'warning'" size="small">{{ item.level === 'BLOCKING' ? '阻断' : '提醒' }}</el-tag>
            <span><strong>{{ item.title || item.code }}</strong>{{ item.message ? '：' + item.message : '' }}</span>
          </li>
        </ul>
      </div>
    </section>

    <section class="formal-section task-section">
      <div class="section-heading"><div><h2>正式任务</h2><p>任务按账期和任务号查询；批量任务显示总体进度和成功、失败数量。</p></div></div>
      <el-form :inline="true" class="task-filter" @submit.prevent="taskPageNum = 1; loadTasks()">
        <el-form-item label="账期"><el-date-picker v-model="taskQuery.billMonth" type="month" value-format="yyyy-MM" clearable placeholder="全部账期" /></el-form-item>
        <el-form-item label="任务号"><el-input v-model="taskQuery.taskNo" clearable placeholder="输入任务号" /></el-form-item>
        <el-form-item><el-button type="primary" :disabled="!formalEnabled" @click="taskPageNum = 1; loadTasks()">查询</el-button></el-form-item>
      </el-form>
      <el-table v-loading="loading.tasks" :data="taskRows" row-key="taskId" empty-text="暂无正式任务">
        <el-table-column prop="taskNo" label="任务号" min-width="210" show-overflow-tooltip />
        <el-table-column label="场景" min-width="170"><template #default="scope">{{ scope.row.sceneName || scope.row.sceneCode || scope.row.sceneId }}</template></el-table-column>
        <el-table-column prop="billMonth" label="账期" width="100" />
        <el-table-column label="类型" width="120"><template #default="scope">{{ scope.row.taskType === 'FORMAL_BATCH' ? '批量核算' : '单笔核算' }}</template></el-table-column>
        <el-table-column label="进度" width="190"><template #default="scope"><el-progress :percentage="Number(scope.row.progressPercent || 0)" :status="scope.row.taskStatus === 'FAILED' ? 'exception' : scope.row.taskStatus === 'SUCCESS' ? 'success' : undefined" /></template></el-table-column>
        <el-table-column label="记录数" width="135"><template #default="scope">{{ scope.row.successCount || 0 }} 成功 / {{ scope.row.failCount || 0 }} 失败 / {{ scope.row.sourceCount || 0 }} 总数</template></el-table-column>
        <el-table-column label="状态" width="105"><template #default="scope"><el-tag :type="statusType(scope.row.taskStatus)">{{ taskStatusText(scope.row.taskStatus) }}</el-tag></template></el-table-column>
        <el-table-column prop="createTime" label="提交时间" min-width="160" />
        <el-table-column label="操作" width="125" fixed="right"><template #default="scope"><el-button link type="primary" @click="openTask(scope.row.taskId)">任务详情</el-button></template></el-table-column>
      </el-table>
      <el-pagination v-if="taskTotal > taskPageSize" :current-page.sync="taskPageNum" :page-size="taskPageSize" :total="taskTotal" layout="total, prev, pager, next" class="pagination" @current-change="loadTasks" />
    </section>

    <el-drawer :visible.sync="taskDetailVisible" title="正式任务详情" size="min(900px, 94vw)">
      <div v-loading="loading.detail">
        <el-descriptions v-if="activeTask.taskId" :column="2" border>
          <el-descriptions-item label="任务号">{{ activeTask.taskNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="状态">{{ taskStatusText(activeTask.taskStatus) }}</el-descriptions-item>
          <el-descriptions-item label="账期">{{ activeTask.billMonth || '-' }}</el-descriptions-item>
          <el-descriptions-item label="任务类型">{{ activeTask.taskType === 'FORMAL_BATCH' ? '批量核算' : '单笔核算' }}</el-descriptions-item>
          <el-descriptions-item label="成功 / 失败 / 总数">{{ activeTask.successCount || 0 }} / {{ activeTask.failCount || 0 }} / {{ activeTask.sourceCount || 0 }}</el-descriptions-item>
          <el-descriptions-item label="备注">{{ activeTask.remark || '-' }}</el-descriptions-item>
        </el-descriptions>
        <div class="detail-heading"><h3>业务记录</h3><el-button v-if="activeTask.taskId" type="primary" plain @click="viewTaskResults">查看费用明细</el-button></div>
        <el-table :data="details" empty-text="任务明细尚未生成">
          <el-table-column prop="bizNo" label="业务单号" min-width="170" />
          <el-table-column prop="detailStatus" label="记录状态" width="115" />
          <el-table-column prop="resultSummary" label="核算结果" min-width="200" />
          <el-table-column prop="retryCount" label="重试次数" width="95" />
          <el-table-column prop="errorMessage" label="异常信息" min-width="220" show-overflow-tooltip />
        </el-table>
        <el-pagination
          v-if="taskDetailTotal > taskDetailPageSize"
          :current-page="taskDetailPageNum"
          :page-size="taskDetailPageSize"
          :total="taskDetailTotal"
          layout="total, prev, pager, next"
          class="pagination"
          @current-change="(page) => activeTask.taskId && openTask(activeTask.taskId, page)"
        />
      </div>
    </el-drawer>
  </div>
</template>

<script>
export default {
  name: 'CostLiteFormalPage',
  props: {
    api: { type: Object, required: true },
    feeQueryPath: { type: String, default: '/fee-query' }
  },
  data() {
    const now = new Date()
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    return {
      form: { sceneId: '', versionId: '', billMonth: month, mode: 'single', inputJson: '{"bizNo":"ORDER-001"}', remark: '' },
      scenes: [],
      formalEnabled: false,
      loading: { scenes: false, template: false, precheck: false, submit: false, tasks: false, detail: false },
      pageError: '', taskError: '', precheckResult: {},
      taskRows: [], taskTotal: 0, taskPageNum: 1, taskPageSize: 10,
      taskQuery: { billMonth: month, taskNo: '' },
      taskDetailVisible: false, taskDetail: {}, taskDetailPageNum: 1, taskDetailPageSize: 20
    }
  },
  computed: {
    selectedScene() {
      return this.scenes.find(item => String(item.sceneId) === String(this.form.sceneId))
    },
    parsedInput() {
      try {
        return JSON.parse(this.form.inputJson)
      } catch (error) {
        return undefined
      }
    },
    inputShapeValid() {
      return this.form.mode === 'batch'
        ? Array.isArray(this.parsedInput) && this.parsedInput.length > 0
        : Boolean(this.parsedInput) && typeof this.parsedInput === 'object' && !Array.isArray(this.parsedInput)
    },
    inputShapeMessage() {
      if (this.parsedInput === undefined) {
        return '输入不是有效 JSON。'
      }
      if (!this.inputShapeValid) {
        return this.form.mode === 'batch' ? '批量核算请输入至少一条记录组成的 JSON 数组。' : '单笔核算请输入一个 JSON 对象。'
      }
      return ''
    },
    taskType() {
      return this.form.mode === 'batch' ? 'FORMAL_BATCH' : 'FORMAL_SINGLE'
    },
    canPrecheck() {
      return Boolean(this.api.precheckTask && this.formalEnabled && this.form.sceneId && this.form.billMonth &&
        this.form.versionId && this.selectedScene &&
        String(this.form.versionId) === String(this.selectedScene.activeVersionId) && this.inputShapeValid)
    },
    blockingItems() { return Array.isArray(this.precheckResult.blockingItems) ? this.precheckResult.blockingItems : [] },
    warningItems() { return Array.isArray(this.precheckResult.warningItems) ? this.precheckResult.warningItems : [] },
    details() { return Array.isArray(this.taskDetail.details) ? this.taskDetail.details : [] },
    activeTask() { return this.taskDetail.task || {} },
    taskDetailTotal() { return Number((this.taskDetail.detailPage || {}).total || this.activeTask.sourceCount || 0) }
  },
  watch: {
    'form.sceneId'() {
      this.form.versionId = this.selectedScene ? this.selectedScene.activeVersionId || '' : ''
    },
    form: {
      deep: true,
      handler() { this.precheckResult = {} }
    }
  },
  created() {
    this.initialize()
  },
  methods: {
    taskPayload() {
      if (!this.selectedScene || !this.selectedScene.sceneId) {
        throw new Error('请先选择场景。')
      }
      return {
        sceneId: this.selectedScene.sceneId, versionId: this.form.versionId, taskType: this.taskType,
        billMonth: this.form.billMonth, inputSourceType: 'INLINE_JSON', inputJson: this.form.inputJson,
        remark: this.form.remark
      }
    },
    async initialize() {
      this.loading.scenes = true
      this.pageError = ''
      try {
        const [page, bootstrap] = await Promise.all([
          this.api.listScenes({ pageNum: 1, pageSize: 100 }), this.api.bootstrap()
        ])
        this.scenes = page.rows
        this.formalEnabled = Boolean(bootstrap.formalEnabled)
        const requested = new URLSearchParams(window.location.search).get('sceneId')
        const match = this.scenes.find(item => String(item.sceneId) === requested)
        this.form.sceneId = match ? match.sceneId : ((this.scenes[0] || {}).sceneId || '')
      } catch (error) {
        this.pageError = error.message || '场景加载失败'
      } finally {
        this.loading.scenes = false
      }
      if (this.formalEnabled) {
        await this.loadTasks()
      }
    },
    async loadInputTemplate() {
      if (!this.form.sceneId) {
        this.$message.warning('请先选择场景。')
        return
      }
      this.loading.template = true
      try {
        const result = await this.api.getInputTemplate(this.form.sceneId)
        const input = typeof result.inputJson === 'string' ? JSON.parse(result.inputJson) : result.inputJson || {}
        const normalized = this.form.mode === 'batch' && !Array.isArray(input) ? [input]
          : this.form.mode === 'single' && Array.isArray(input) ? input[0] || {} : input
        this.form.inputJson = JSON.stringify(normalized, null, 2)
      } catch (error) {
        this.$message.error(error.message || '输入模板加载失败')
      } finally {
        this.loading.template = false
      }
    },
    changeMode(value) {
      try {
        const input = JSON.parse(this.form.inputJson)
        const normalized = value === 'batch' && !Array.isArray(input) ? [input]
          : value === 'single' && Array.isArray(input) ? input[0] || {} : input
        this.form.mode = value
        this.form.inputJson = JSON.stringify(normalized, null, 2)
      } catch (error) {
        this.$message.warning('当前 JSON 有语法错误，请修正后切换核算方式。')
      }
    },
    async runPrecheck() {
      if (!this.canPrecheck) {
        this.$message.warning(this.inputShapeMessage || '请先填写完整的核算输入。')
        return
      }
      this.loading.precheck = true
      try {
        this.precheckResult = await this.api.precheckTask(this.taskPayload())
        const message = String(this.precheckResult.message || '预检查完成')
        this.$message[this.precheckResult.passed ? 'success' : 'warning'](message)
      } catch (error) {
        this.$message.error(error.message || '正式核算预检查失败')
      } finally {
        this.loading.precheck = false
      }
    },
    async submitFormalTask() {
      if (!this.canPrecheck || !this.precheckResult.passed) {
        this.$message.warning('请先完成并通过预检查。')
        return
      }
      try {
        await this.$confirm('提交后会创建正式核算任务并写入正式结果台账，请确认账期和输入数据无误。', '提交正式核算',
          { confirmButtonText: '确认提交', cancelButtonText: '返回检查', type: 'warning' })
      } catch (error) {
        return
      }
      this.loading.submit = true
      try {
        const response = await this.api.submitTask(this.taskPayload())
        const task = response.task || response
        this.$message.success('正式核算任务已提交。')
        this.taskQuery.billMonth = this.form.billMonth
        this.taskQuery.taskNo = String(task.taskNo || '')
        this.taskPageNum = 1
        await this.loadTasks()
        if (task.taskId) {
          await this.openTask(task.taskId)
        }
      } catch (error) {
        this.$message.error(error.message || '正式核算提交失败')
      } finally {
        this.loading.submit = false
      }
    },
    async loadTasks() {
      if (!this.formalEnabled) {
        this.taskRows = []
        this.taskTotal = 0
        this.taskError = ''
        return
      }
      this.loading.tasks = true
      this.taskError = ''
      try {
        const page = await this.api.listTasks({ sceneId: this.form.sceneId || undefined,
          billMonth: this.taskQuery.billMonth || undefined, taskNo: this.taskQuery.taskNo || undefined,
          pageNum: this.taskPageNum, pageSize: this.taskPageSize })
        this.taskRows = page.rows
        this.taskTotal = page.total
      } catch (error) {
        this.taskError = error.message || '正式任务列表加载失败'
        this.taskRows = []
        this.taskTotal = 0
      } finally {
        this.loading.tasks = false
      }
    },
    async openTask(taskId, pageNum = 1) {
      this.loading.detail = true
      this.taskDetailVisible = true
      this.taskDetailPageNum = pageNum
      try {
        this.taskDetail = await this.api.getTask(taskId, { pageNum, pageSize: this.taskDetailPageSize })
      } catch (error) {
        this.taskDetail = {}
        this.$message.error(error.message || '任务详情加载失败')
      } finally {
        this.loading.detail = false
      }
    },
    viewTaskResults() {
      if (this.activeTask.taskId) {
        window.location.href = `${this.feeQueryPath}?taskId=${encodeURIComponent(this.activeTask.taskId)}` +
          `&billMonth=${encodeURIComponent(this.activeTask.billMonth || '')}`
      }
    },
    taskStatusText(value) {
      const labels = { INIT: '排队中', RUNNING: '核算中', SUCCESS: '已完成', PARTIAL: '部分失败', FAILED: '失败', CANCELLED: '已取消' }
      return labels[String(value || '').toUpperCase()] || String(value || '未知')
    },
    statusType(value) {
      const types = { SUCCESS: 'success', FAILED: 'danger', PARTIAL: 'warning', RUNNING: 'warning', INIT: 'warning' }
      return types[String(value || '').toUpperCase()] || 'info'
    }
  }
}
</script>

<style scoped>
.formal-page { max-width: 1600px; margin: 0 auto; color: #1d2938; }
.page-heading, .section-heading, .detail-heading { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.page-heading { margin: 0 0 18px; }
.page-heading h1, .section-heading h2, .detail-heading h3 { margin: 0; font-weight: 650; }
.page-heading h1 { font-size: 24px; }
.page-heading p, .section-heading p { margin: 6px 0 0; color: #68788c; font-size: 13px; }
.formal-section { margin-top: 16px; padding: 20px; border: 1px solid #e1e7ef; border-radius: 6px; background: #fff; }
.section-heading { margin-bottom: 18px; }
.section-heading h2 { font-size: 17px; }
.formal-form { display: grid; grid-template-columns: repeat(2, minmax(220px, 1fr)); column-gap: 18px; }
.wide-control { width: 100%; }
.input-field, .remark-field { grid-column: 1 / -1; }
.input-field ::v-deep(textarea) { font-family: Consolas, Menlo, monospace; font-size: 13px; line-height: 1.55; }
.field-help, .field-error { display: block; margin-top: 6px; font-size: 12px; }
.field-help { color: #748295; }
.field-error { color: #c45656; }
.form-actions { display: flex; justify-content: flex-end; gap: 10px; }
.precheck-panel { display: grid; gap: 12px; margin-top: 16px; }
.precheck-counts { display: flex; gap: 18px; color: #556579; font-size: 13px; }
.precheck-list { display: grid; gap: 9px; margin: 0; padding: 0; list-style: none; }
.precheck-list li { display: flex; align-items: flex-start; gap: 8px; color: #4e5d70; font-size: 13px; }
.task-filter { margin-bottom: 12px; }
.pagination { justify-content: flex-end; margin-top: 16px; }
.detail-heading { margin: 22px 0 12px; }
.detail-heading h3 { font-size: 15px; }
@media (max-width: 760px) {
  .formal-form { grid-template-columns: minmax(0, 1fr); }
  .input-field, .remark-field { grid-column: auto; }
  .formal-section { padding: 14px; }
  .page-heading { align-items: flex-start; }
  .precheck-counts { flex-wrap: wrap; gap: 8px 14px; }
}
</style>
