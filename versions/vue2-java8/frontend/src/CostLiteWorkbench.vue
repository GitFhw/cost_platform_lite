<template>

  <div class="cost-lite-workbench" :class="[`workbench-${layoutMode}`, { 'is-resizing': isResizing }]" v-loading="loading.bootstrap">
    <header class="workbench-header">
      <div class="header-main">
        <div>
          <h1>轻量计费工作台</h1>
          <div class="header-meta">
            <span class="connection-state" :class="{ online: connected }">
              <span class="state-dot" />
              {{ connected ? "服务已连接" : "服务未连接" }}
            </span>
            <span v-if="selectedScene">{{ selectedScene.sceneCode }} · {{ selectedScene.sceneName }}</span>
            <span v-if="activeVersion">生效版本 {{ activeVersion.versionNo || activeVersion.versionId }}</span>
          </div>
        </div>
        <div class="header-actions">
          <el-button icon="el-icon-refresh" circle title="刷新" @click="refreshWorkbench" />
          <el-button icon="el-icon-link" :disabled="!selectedSceneId" @click="openIntegrationExample">
            接口示例
          </el-button>
          <el-button icon="el-icon-document-checked" :disabled="!selectedSceneId" v-hasPermi="['cost:lite:publish', 'cost:lite:manage']" @click="runPublishPrecheck">
            发布检查
          </el-button>
          <el-button type="primary" icon="el-icon-position" :disabled="!selectedSceneId" v-hasPermi="['cost:lite:publish', 'cost:lite:manage']" @click="openPublishDialog">
            发布版本
          </el-button>
        </div>
      </div>
      <div v-if="selectedScene" class="version-strip">
        <span class="strip-label">版本</span>
        <div
          v-for="version in versions.slice(0, 8)"
          :key="version.versionId"
          class="version-item"
          :class="{ active: String(version.versionId) === String(activeVersionId) }"
          role="button"
          tabindex="0"
          @click="simulationForm.versionId = version.versionId"
          @keydown.enter="simulationForm.versionId = version.versionId"
        >
          <strong>{{ version.versionNo || `#${version.versionId}` }}</strong>
          <small>{{ versionStatusText(version) }}</small>
          <span class="version-item-actions" @click.stop>
            <el-button
              v-if="getApi().getVersion"
              link
              type="info"
              size="small"
              icon="el-icon-view"
              title="查看版本详情"
              aria-label="查看版本详情"
              @click="showPublishVersion(version)"
            />
            <el-button
              v-if="getApi().getPublishDiff && (version.previousVersionId || versions.length > 1)"
              link
              type="info"
              size="small"
              icon="el-icon-copy-document"
              title="查看与上一版的差异"
              aria-label="查看与上一版的差异"
              @click="showPublishDiff(version)"
            />
            <el-button
              v-if="String(version.versionId) !== String(activeVersionId) && version.versionStatus !== 'ROLLED_BACK'"
              link
              type="primary"
              size="small"
              v-hasPermi="['cost:lite:publish', 'cost:lite:manage']"
              @click="activateVersion(version)"
            >
              生效
            </el-button>
            <el-button
              v-if="rollbackSupported && version.versionStatus !== 'ROLLED_BACK'"
              link
              type="warning"
              size="small"
              v-hasPermi="['cost:lite:publish', 'cost:lite:manage']"
              @click="rollbackVersion(version)"
            >
              回退
            </el-button>
          </span>
        </div>
        <span v-if="!versions.length" class="empty-inline">暂无发布版本</span>
      </div>
    </header>

    <div v-if="layoutMode !== 'narrow'" class="workspace-toolbar">
      <span>拖动分隔条调整面板宽度和高度</span>
      <el-button link icon="el-icon-refresh" @click="resetLayout">重置布局</el-button>
    </div>
    <main ref="workspaceRef" class="configuration-grid" :class="`layout-${layoutMode}`" :style="layoutStyle">
      <section id="workbench-scene-panel" class="work-panel scene-panel">
        <div class="panel-header">
          <div class="panel-title">
            <Connection class="panel-icon" />
            <span>场景</span>
            <el-tag size="small" effect="plain">{{ scenes.length }}</el-tag>
          </div>
          <el-button type="primary" icon="el-icon-plus" circle title="新增场景" v-hasPermi="['cost:lite:scene:write', 'cost:lite:manage']" @click="openSceneDialog()" />
        </div>
        <div class="panel-filter">
          <el-input v-model="sceneKeyword" prefix-icon="el-icon-search" clearable placeholder="搜索场景" />
        </div>
        <div class="scene-list" v-loading="loading.scenes">
          <div
            v-for="scene in filteredScenes"
            :key="scene.sceneId"
            class="scene-row"
            :class="{ selected: String(scene.sceneId) === String(selectedSceneId) }"
            role="button"
            tabindex="0"
            @click="selectScene(scene)"
            @keydown.enter="selectScene(scene)"
          >
            <span class="scene-row-main">
              <strong>{{ scene.sceneName }}</strong>
              <small>{{ scene.sceneCode }}</small>
            </span>
            <span class="scene-row-side">
              <el-tag :type="statusTagType('cost_scene_status', scene.status)" size="small">{{ dictLabel('cost_scene_status', scene.status) }}</el-tag>
              <span class="row-actions" @click.stop>
                <el-button link icon="el-icon-edit" title="编辑" v-hasPermi="['cost:lite:scene:write', 'cost:lite:manage']" @click="openSceneDialog(scene)" />
                <el-button link type="danger" icon="el-icon-delete" title="删除" v-hasPermi="['cost:lite:scene:write', 'cost:lite:manage']" @click="deleteScene(scene)" />
              </span>
            </span>
          </div>
          <el-empty v-if="!filteredScenes.length && !loading.scenes" description="暂无场景" :image-size="64" />
        </div>
      </section>

      <div
        v-if="layoutMode !== 'narrow'"
        v-bind="separatorProps('scene', 'workbench-scene-panel workbench-master-panel')"
        class="workspace-resizer scene-resizer"
      ><span /></div>

      <section id="workbench-master-panel" class="work-panel master-panel" v-loading="loading.context">
        <div class="panel-header tab-header">
          <el-tabs v-model="centerTab" class="master-tabs" stretch>
            <el-tab-pane name="fees">
              <template #label><Coin class="tab-icon" />费目</template>
            </el-tab-pane>
            <el-tab-pane name="variables">
              <template #label><Link class="tab-icon" />要素</template>
            </el-tab-pane>
            <el-tab-pane name="formulas">
              <template #label><DocumentChecked class="tab-icon" />公式</template>
            </el-tab-pane>
          </el-tabs>
        </div>
        <div class="master-toolbar">
          <span>{{ centerTab === 'fees' ? `${fees.length} 个费目` : centerTab === 'variables' ? `${variables.length} 个要素` : `${formulaOptions.length} 个公式` }}</span>
          <div class="panel-actions">
            <el-button
              v-if="centerTab === 'variables'"
              icon="el-icon-setting"
              circle
              title="要素分组"
              :disabled="!selectedSceneId"
              v-hasPermi="['cost:lite:group:write', 'cost:lite:manage']"
              @click="groupDialogVisible = true"
            />
            <el-button
              v-if="centerTab === 'variables' && getApi().refreshRemoteVariables"
              icon="el-icon-refresh"
              circle
              title="检查远程要素"
              :disabled="!selectedSceneId"
              v-hasPermi="['cost:lite:variable:write', 'cost:lite:manage']"
              @click="refreshRemoteVariables"
            />
            <el-button
              :key="centerTab"
              type="primary"
              icon="el-icon-plus"
              :title="centerTab === 'fees' ? '新增费目' : centerTab === 'variables' ? '新增要素' : '新增公式'"
              :disabled="!selectedSceneId"
              v-hasPermi="masterWritePermissions"
              @click="centerTab === 'fees' ? openFeeDialog() : centerTab === 'variables' ? openVariableDialog() : openFormulaDialog()"
            >{{ centerTab === 'fees' ? '新增费目' : centerTab === 'variables' ? '新增要素' : '新增公式' }}</el-button>
          </div>
        </div>

        <div v-if="centerTab === 'fees'" class="master-list">
          <div
            v-for="fee in fees"
            :key="fee.feeId"
            class="master-row"
            :class="{ selected: String(fee.feeId) === String(selectedFeeId) }"
            role="button"
            tabindex="0"
            @click="selectFee(fee)"
            @keydown.enter="selectFee(fee)"
          >
            <span class="master-row-content">
              <span class="master-row-title">
                <strong>{{ fee.feeName }}</strong>
              </span>
              <small>{{ fee.feeCode }} · {{ fee.feeCategory || '未分类' }} · {{ fee.unitCode || '未设单位' }}</small>
              <span class="row-summary">{{ fee.factorSummary || fee.scopeDescription || '暂无影响因素摘要' }}</span>
            </span>
            <span class="master-row-footer">
              <el-tag :type="statusTagType('cost_fee_status', fee.status)" size="small">{{ dictLabel('cost_fee_status', fee.status) }}</el-tag>
              <span class="row-actions" @click.stop>
                <el-button link icon="el-icon-setting" title="设置要素" v-hasPermi="['cost:lite:variable:write', 'cost:lite:manage']" @click="openFeeVariableDialog(fee)" />
                <el-button link icon="el-icon-edit" title="编辑" v-hasPermi="['cost:lite:fee:write', 'cost:lite:manage']" @click="openFeeDialog(fee)" />
                <el-button v-if="String(fee.status) === '0'" link type="warning" icon="el-icon-warning" title="停用" v-hasPermi="['cost:lite:fee:write', 'cost:lite:manage']" @click="disableFee(fee)" />
                <el-button link type="danger" icon="el-icon-delete" title="删除" v-hasPermi="['cost:lite:fee:write', 'cost:lite:manage']" @click="deleteFee(fee)" />
              </span>
            </span>
          </div>
          <el-empty v-if="!fees.length" description="当前场景暂无费目" :image-size="64" />
        </div>

        <div v-else-if="centerTab === 'variables'" class="variable-table-wrap">
          <el-table :data="variables" height="100%" size="small" border>
            <el-table-column prop="variableName" label="要素" min-width="150">
              <template #default="{ row }">
                <strong>{{ row.variableName }}</strong>
                <div class="cell-subtitle">{{ row.variableCode }}</div>
              </template>
            </el-table-column>
            <el-table-column prop="groupName" label="分组" min-width="100" />
            <el-table-column label="选项来源" width="120">
              <template #default="{ row }">{{ variableOptionSourceText(row) }}</template>
            </el-table-column>
            <el-table-column label="类型" width="90">
              <template #default="{ row }">{{ variableTypeText(row) }}</template>
            </el-table-column>
            <el-table-column label="状态" width="78">
              <template #default="{ row }">
                <el-tag :type="statusTagType('cost_variable_status', row.status)" size="small">{{ dictLabel('cost_variable_status', row.status) }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="关联" width="72" align="center">
              <template #default="{ row }">
                <el-tag v-if="linkedVariableCodes.includes(String(row.variableCode))" type="success" size="small">已用</el-tag>
                <span v-else>-</span>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="90" fixed="right">
              <template #default="{ row }">
                <el-button link icon="el-icon-edit" title="编辑" v-hasPermi="['cost:lite:variable:write', 'cost:lite:manage']" @click="openVariableDialog(row)" />
                <el-button link type="danger" icon="el-icon-delete" title="删除" v-hasPermi="['cost:lite:variable:write', 'cost:lite:manage']" @click="deleteVariable(row)" />
              </template>
            </el-table-column>
          </el-table>
        </div>

        <div v-else class="formula-list">
          <div class="formula-summary">
            <div><span>公式</span><strong>{{ formulaStats.formulaCount }}</strong></div>
            <div><span>启用</span><strong>{{ formulaStats.enabledFormulaCount }}</strong></div>
            <div><span>要素引用</span><strong>{{ formulaStats.variableRefCount }}</strong></div>
            <div><span>规则引用</span><strong>{{ formulaStats.ruleRefCount }}</strong></div>
          </div>
          <div class="panel-filter formula-filter">
            <el-input v-model="formulaKeyword" prefix-icon="el-icon-search" clearable placeholder="搜索公式编码、名称或表达式" />
          </div>
          <div v-if="!formulaManagementSupported" class="formula-support-tip">
            当前适配器只支持公式选择，未提供公式维护接口，请升级 Starter 或 CostLiteApi。
          </div>
          <article v-for="formula in filteredFormulas" :key="formula.formulaId" class="formula-row">
            <div class="formula-row-main">
              <div class="formula-heading">
                <strong>{{ formula.formulaName || formula.formulaCode }}</strong>
                <el-tag size="small" effect="plain">{{ formulaReturnTypeText(formula.returnType) }}</el-tag>
                <el-tag :type="statusTagType('cost_formula_status', formula.status)" size="small">
                  {{ dictLabel('cost_formula_status', formula.status) }}
                </el-tag>
              </div>
              <div class="formula-meta">
                <span>{{ formula.formulaCode }}</span>
                <span>V{{ formula.currentVersionNo || 1 }}</span>
                <span>{{ formulaReferenceSummary(formula) }}</span>
              </div>
              <p class="formula-business">{{ formula.businessFormula || '未填写中文业务口径' }}</p>
              <p class="formula-expression">{{ formula.formulaExpr }}</p>
            </div>
            <div class="formula-row-actions" @click.stop>
              <el-button link icon="el-icon-video-play" title="试算公式" v-hasPermi="['cost:lite:formula:write', 'cost:lite:manage']" @click="openFormulaDialog(formula)" />
              <el-button link icon="el-icon-refresh" title="查看版本" v-hasPermi="['cost:lite:formula:write', 'cost:lite:manage']" @click="openFormulaVersions(formula)" />
              <el-button link icon="el-icon-edit" title="编辑公式" v-hasPermi="['cost:lite:formula:write', 'cost:lite:manage']" @click="openFormulaDialog(formula)" />
              <el-button link type="danger" icon="el-icon-delete" title="删除公式" v-hasPermi="['cost:lite:formula:write', 'cost:lite:manage']" @click="deleteFormula(formula)" />
            </div>
          </article>
          <el-empty v-if="!filteredFormulas.length" description="当前场景暂无公式，点击右上角加号新增" :image-size="64" />
        </div>
      </section>

      <div
        v-if="layoutMode === 'wide'"
        v-bind="separatorProps('master', 'workbench-master-panel workbench-rule-panel')"
        class="workspace-resizer master-resizer"
      ><span /></div>
      <div
        v-if="layoutMode === 'medium'"
        v-bind="separatorProps('rows', 'workbench-scene-panel workbench-master-panel workbench-rule-panel')"
        class="workspace-resizer workspace-resizer-horizontal rows-resizer"
      ><span /></div>

      <section id="workbench-rule-panel" class="work-panel rule-panel" v-loading="loading.rules || pricingBusy">
        <div class="panel-header">
          <div class="panel-title">
            <Tickets class="panel-icon" />
            <span>计价维护</span>
            <el-tag size="small" effect="plain">{{ rules.length }}</el-tag>
          </div>
          <div class="panel-header-actions">
            <el-tag v-if="matrixDirty" type="warning" size="small">费率表未保存</el-tag>
            <el-button :loading="loading.matrix" :disabled="!selectedFeeId" icon="el-icon-refresh" title="刷新当前费目计价配置" @click="resetPricingDraft" />
          </div>
        </div>
        <el-empty v-if="!selectedFee" description="请在左侧选择场景和费目，开始维护费率或金额公式" :image-size="80" />
        <div v-else class="fee-pricing-content">
          <div class="fee-context">
            <div>
              <strong>{{ selectedFee.feeName }}</strong>
              <span>{{ selectedFee.feeCode }}</span>
            </div>
            <div class="linked-tags">
              <span>关联要素</span>
              <el-tag v-for="item in feeVariableOptions" :key="item.variableCode" size="small" effect="plain">
                {{ item.variableName || item.variableCode }}
              </el-tag>
              <small v-if="!feeVariableOptions.length">未设置要素</small>
              <el-button link type="primary" icon="el-icon-setting" v-hasPermi="['cost:lite:variable:write', 'cost:lite:manage']" @click="openFeeVariableDialog(selectedFee)">设置要素</el-button>
            </div>
          </div>
          <el-alert v-if="pricingPathConflict" class="pricing-path-warning" type="error" :closable="false" title="该费目同时配置了两种计价方式" description="动态矩阵和金额公式只能保留一种。请删除其中一种配置后再发布；当前配置不会被静默合并。" />
          <el-tabs v-model="pricingMode" class="pricing-tabs" :before-leave="() => !pricingBusy">
            <el-tab-pane label="要素匹配单价 × 数量" name="matrix">
              <el-alert v-if="directFormulaRules.length" class="matrix-safety-note" title="当前费目已使用公式直接计费" type="warning" :closable="false" description="公式会直接给出最终金额，不再通过动态矩阵匹配单价。请先移除全部金额公式，才能添加或保存矩阵费率。" />
              <el-alert v-if="matrixExcludedVariableCount" class="matrix-safety-note" title="部分要素尚不能作为矩阵条件" type="info" :closable="false">
                <template #default>{{ matrixExcludedVariableSummary }}。请检查选项是否加载完整、字段类型和条件配置。</template>
              </el-alert>
              <div class="matrix-summary-toolbar">
                <div class="matrix-summary-heading">
                  <strong>动态矩阵：按业务要素匹配单价，再乘计量数量</strong>
                  <span>{{ matrixRows.length }} 条 · {{ matrixColumns.length }} 个条件要素</span>
                  <el-tag v-if="matrixDirty" type="warning" size="small">有未保存修改</el-tag>
                </div>
                <div class="matrix-summary-actions">
                  <el-button icon="el-icon-refresh" :disabled="loading.rules || loading.matrix || matrixSaving" title="刷新费率配置" @click="resetPricingDraft" />
                  <el-button icon="el-icon-setting" :disabled="loading.rules || loading.matrix" @click="showRateMatrix">维护动态矩阵</el-button>
                  <el-button type="primary" icon="el-icon-plus" :disabled="loading.rules || loading.matrix || matrixSaving || directFormulaRules.length > 0" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" @click="addMatrixRow(); showRateMatrix()">新增费率</el-button>
                </div>
              </div>
              <el-table :data="orderedMatrixRows" size="small" stripe class="matrix-summary-table" empty-text="当前费目暂无费率，点击“新增费率”开始配置">
                <el-table-column label="适用条件" min-width="260">
                  <template #default="{ row }">{{ matrixConditionSummary(row) }}</template>
                </el-table-column>
                <el-table-column label="计价方式" width="105">
                  <template #default>单价 × 数量</template>
                </el-table-column>
                <el-table-column label="费率 / 金额" min-width="150">
                  <template #default="{ row }">{{ matrixPriceSummary(row) }}</template>
                </el-table-column>
                <el-table-column label="状态" width="78">
                  <template #default="{ row }"><el-tag :type="String(row.status) === '1' ? 'info' : 'success'" size="small">{{ String(row.status) === '1' ? '停用' : '启用' }}</el-tag></template>
                </el-table-column>
              </el-table>
              <div v-if="orderedMatrixRows.length" class="matrix-summary-cards">
                <article v-for="row in orderedMatrixRows" :key="row.ruleId || row.ruleCode" class="matrix-summary-card">
                  <div class="matrix-summary-card-condition">{{ matrixConditionSummary(row) }}</div>
                  <div class="matrix-summary-card-details">
                    <span>单价 × 数量 · {{ matrixPriceSummary(row) }}</span>
                    <el-tag :type="String(row.status) === '1' ? 'info' : 'success'" size="small">{{ String(row.status) === '1' ? '停用' : '启用' }}</el-tag>
                  </div>
                </article>
              </div>
              <el-empty v-else class="matrix-summary-empty" description="当前费目暂无费率，点击“新增费率”开始配置" :image-size="48" />
              <p class="matrix-summary-note">匹配条件和值以业务名称显示；同列多选任一命中，不同要素同时满足。公式直接计费请切换到“公式直接计算最终金额”。</p>
            </el-tab-pane>
            <el-tab-pane label="公式直接计算最终金额" name="formula">
              <FeePricingFormula
                ref="feeFormulaEditor"
                :key="String(selectedFeeId)"
                :api="getApi()"
                :scene-id="selectedSceneId"
                :fee="selectedFee"
                :available-variable-codes="allVariableCodes"
                :fee-codes="allFeeCodes"
                :rules="matrixSourceRules"
                :formulas="formulaOptions"
                :variables="feeVariableOptions"
                :dictionaries="dictionaryOptions"
                :option-map="variableOptionMap"
                :option-loading="variableOptionLoading"
                :fingerprint="ruleFingerprint"
                :blocked="matrixDirty || loading.rules || (Boolean(getApi().getRulesBatch) && !ruleFingerprint) || matrixPricingRules.length > 0"
                :blocked-reason="loading.rules ? '正在加载当前费目计价配置，请稍候。' : (Boolean(getApi().getRulesBatch) && !ruleFingerprint) ? '计价配置尚未成功加载，请刷新当前费目后继续维护。' : matrixPricingRules.length > 0 ? '动态矩阵中仍有费率规则，请先删除并保存全部矩阵费率，再使用公式直接计费。' : undefined"
                @saved="formulaPricingSaved"
                @assets="refreshFormulaAssets"
                @options="handleConditionOptionSearch"
                @remove="deleteRule"
                @view-matrix="pricingMode = 'matrix'"

              />
            </el-tab-pane>
          </el-tabs>
          <el-alert v-if="matrixAdvancedRules.length" type="error" :closable="false" title="当前费目有待迁移规则" :description="matrixAdvancedRules.map(rule => rule.ruleName || rule.ruleCode).join('、') + '。这些规则不能由当前矩阵无损表达，请先完成迁移再发布；不会静默忽略。'" />
        </div>
      </section>
    </main>
    <div
      v-if="layoutMode !== 'narrow'"
      v-bind="separatorProps('height')"
      class="workspace-resizer workspace-resizer-horizontal height-resizer"
    ><span /></div>

    <section class="runtime-band">
      <el-tabs v-model="bottomTab" class="runtime-tabs">
        <el-tab-pane name="simulation">
          <template #label><VideoPlay class="tab-icon" />试算验证</template>
          <div class="simulation-layout">
            <div class="simulation-form">
              <div class="simulation-toolbar">
                <el-select v-model="simulationForm.versionId" clearable placeholder="使用生效版本">
                  <el-option
                    v-for="version in versions"
                    :key="version.versionId"
                    :label="`${version.versionNo || version.versionId} · ${versionStatusText(version)}`"
                    :value="version.versionId"
                  />
                </el-select>
                <el-date-picker
                  v-model="simulationForm.billMonth"
                  type="month"
                  value-format="yyyy-MM"
                  format="yyyy-MM"
                  placeholder="账期"
                />
                <el-select v-model="trialFeeIds" multiple collapse-tags collapse-tags-tooltip clearable placeholder="试算范围：全场景">
                  <el-option
                    v-for="fee in fees"
                    :key="fee.feeId"
                    :label="`${fee.feeName} · ${fee.feeCode}`"
                    :value="fee.feeId"
                  />
                </el-select>
                <el-radio-group v-model="simulationMode" size="small" aria-label="试算方式">
                  <el-radio-button label="single">单条试算</el-radio-button>
                  <el-radio-button label="batch">批量试算</el-radio-button>
                </el-radio-group>
                <el-tooltip content="勾选后返回规则命中、条件判断和定价过程，可在右侧「规则解释」页查看" placement="top">
                  <el-checkbox v-model="simulationForm.includeExplain">返回解释</el-checkbox>
                </el-tooltip>
                <el-button :loading="loading.template" @click="fillInputTemplate">生成模板</el-button>
              </div>
              <JsonEditor
                v-model="simulationForm.inputJson"
                title="试算输入 JSON"
                :autosize="{ minRows: 8, maxRows: 16 }"
              />
              <div class="simulation-scope-note">
                当前试算：{{ trialScopeLabel() }}；{{ simulationMode === 'batch' ? '批量输入必须是对象数组，每条建议带唯一 bizNo；' : '' }}输入区请替换为业务系统真实请求数据。
              </div>
              <div class="simulation-actions">
                <el-button type="primary" icon="el-icon-video-play" :loading="loading.running" v-hasPermi="['cost:lite:simulate', 'cost:lite:manage']" @click="runSimulation">
                  执行试算
                </el-button>
              </div>
            </div>
            <div class="result-preview">
              <div class="preview-header">
                <strong>执行结果</strong>
                <el-button v-if="hasSimulationResult" link icon="el-icon-view" @click="openSimulationResultDetail">展开当前内容</el-button>
              </div>
              <div v-if="batchSimulationRows.length" class="batch-result-summary">
                <div class="batch-result-summary-header">
                  <span>批量金额摘要 · 点击业务号查看该条详情</span>
                  <strong>合计 {{ formatSimulationAmount(batchSimulationAmountTotal) }}</strong>
                </div>
                <div class="batch-result-list">
                  <button
                    v-for="(row, index) in batchSimulationRows"
                    :key="row.record.simulationId || index"
                    type="button"
                    class="batch-result-row"
                    :class="{ 'is-active': selectedBatchSimulationIndex === index }"
                    :aria-pressed="selectedBatchSimulationIndex === index"
                    @click="selectedBatchSimulationIndex = index"
                  >
                    <strong class="batch-result-biz-no">{{ row.record.bizNo || '-' }}</strong>
                    <el-tag :type="statusTagType('cost_simulation_status', row.record.status)" size="small">
                      {{ dictLabel('cost_simulation_status', row.record.status) }}
                    </el-tag>
                    <span class="batch-result-fees" :class="{ 'is-error': row.record.status === 'FAILED' }">{{ row.record.status === 'FAILED' ? row.record.errorMessage || '试算失败' : simulationFeeSummary(row.result) }}</span>
                    <strong class="batch-result-amount">{{ row.record.status === 'FAILED' ? '—' : formatSimulationAmount(row.result.amountTotal) }}</strong>
                  </button>
                </div>
              </div>
              <div v-else-if="hasSimulationResult" class="single-result-summary">
                <span>本次金额</span>
                <strong>{{ selectedSimulationStatus === 'FAILED' ? '—' : formatSimulationAmount(selectedCalculationResult.amountTotal) }}</strong>
                <el-tag :type="statusTagType('cost_simulation_status', selectedSimulationStatus)" size="small">{{ dictLabel('cost_simulation_status', selectedSimulationStatus) }}</el-tag>
              </div>
              <template v-if="hasSimulationResult">
                <el-alert v-if="selectedSimulationError" class="result-preview-error" type="error" :title="selectedSimulationError" :closable="false" show-icon />
                <el-tabs v-model="simulationResultTab" class="result-preview-tabs">
                  <el-tab-pane label="计算结果" name="result" lazy>
                    <JsonEditor :model-value="selectedCalculationResult" title="计算结果 JSON" readonly :rows="10" />
                  </el-tab-pane>
                  <el-tab-pane label="规则解释" name="explain" lazy>
                    <el-alert v-if="!completedSimulationIncludeExplain" type="info" title="本次未勾选「返回解释」；勾选后重新试算可查看命中规则、条件判断和定价过程。" :closable="false" />
                    <el-alert v-else-if="!hasSimulationExplain" type="info" title="本次没有可展示的规则解释。" :closable="false" />
                    <template v-else>
                      <p class="result-preview-description">来自响应的 explain 字段；批量试算显示当前所选业务号的解释。</p>
                      <JsonEditor :model-value="selectedSimulationExplain" title="规则解释 JSON" readonly :rows="10" />
                    </template>
                  </el-tab-pane>
                  <el-tab-pane label="完整响应" name="response" lazy>
                    <JsonEditor :model-value="simulationResult" title="完整响应 JSON" readonly :rows="10" />
                  </el-tab-pane>
                </el-tabs>
              </template>
              <el-empty v-else description="等待执行" :image-size="48" />
            </div>
          </div>
        </el-tab-pane>

        <el-tab-pane name="logs">
          <template #label><DocumentChecked class="tab-icon" />试算日志</template>
          <div class="runtime-table-toolbar">
            <el-select v-model="logQuery.status" clearable placeholder="全部状态" style="width: 140px" @change="logQuery.pageNum = 1; loadBillingLogs()">
              <el-option v-for="item in dictOptions('cost_simulation_status')" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
            <el-button :disabled="selectedLogRows.length !== 2" :loading="loading.detail" @click="compareBillingLogs">比对选中日志（{{ selectedLogRows.length }}/2）</el-button>
            <el-button icon="el-icon-refresh" @click="loadBillingLogs">刷新</el-button>
          </div>
          <el-table :data="billingLogs" v-loading="loading.logs" size="small" border height="300" @selection-change="selectedLogRows = $event">
            <el-table-column type="selection" width="44" :selectable="canSelectBillingLog" />
            <el-table-column prop="simulationId" label="日志ID" width="90" />
            <el-table-column prop="sceneName" label="场景" min-width="140" />
            <el-table-column label="试算类型" width="100">
              <template #default="{ row }">{{ row.simulationType === "BATCH" ? "批量" : "单次" }}</template>
            </el-table-column>
            <el-table-column label="记录数" width="88" align="right">
              <template #default="{ row }">{{ row.recordCount || 1 }}</template>
            </el-table-column>
            <el-table-column label="试算范围 / 费目" min-width="220" show-overflow-tooltip>
              <template #default="{ row }">{{ logFeeScope(row) }}</template>
            </el-table-column>
            <el-table-column label="合计金额" width="125" align="right">
              <template #default="{ row }">{{ formatSimulationAmount(row.amountTotal) }}</template>
            </el-table-column>
            <el-table-column prop="simulationStatus" label="状态" width="90">
              <template #default="{ row }">
                <el-tag :type="statusTagType('cost_simulation_status', row.simulationStatus || row.status)" size="small">
                  {{ dictLabel('cost_simulation_status', row.simulationStatus || row.status) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="耗时(ms)" width="100">
              <template #default="{ row }">{{ (row.durationMs == null ? "—" : row.durationMs) }}</template>
            </el-table-column>
            <el-table-column label="异常" min-width="220" show-overflow-tooltip>
              <template #default="{ row }"><span :class="{ 'log-error': (row.simulationStatus || row.status) === 'FAILED' }">{{ row.errorMessage || "—" }}</span></template>
            </el-table-column>
            <el-table-column prop="createTime" label="时间" width="170">
              <template #default="{ row }">{{ formatDateTime(row.createTime) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="72" fixed="right">
              <template #default="{ row }"><el-button link icon="el-icon-view" title="查看试算日志和结果" @click="showBillingLog(row)" /></template>
            </el-table-column>
          </el-table>
          <el-pagination
            :current-page.sync="logQuery.pageNum"
            :page-size.sync="logQuery.pageSize"
            :total="billingLogTotal"
            :pager-count="layoutMode === 'narrow' ? 5 : 7"
            layout="total, prev, pager, next"
            @current-change="loadBillingLogs"
            @size-change="logQuery.pageNum = 1; loadBillingLogs()"
          />
        </el-tab-pane>

      </el-tabs>
    </section>

    <el-dialog
      :visible.sync="matrixDialogVisible"
      class="matrix-dialog"
      :title="`${(selectedFee && selectedFee.feeName) || '费目'} · 动态费率矩阵`"
      width="96vw"
      top="3vh"
      :before-close="requestCloseMatrixDialog"
      destroy-on-close
    >
      <RateMatrixEditor
        :columns="matrixColumns"
        :rows="matrixRows"
        :quantity-variables="feeQuantityVariableOptions"
        :fee-options="fees.filter(fee => String(fee.feeId) !== String(selectedFeeId) && String(fee.status) === '0')"
        :advanced-rules="matrixAdvancedRules"
        :loading="loading.matrix"
        :saving="matrixSaving"
        @add="addMatrixRow"
        @copy="copyMatrixRow"
        @remove="deleteMatrixRow"
        @move="moveMatrixRow"
        @option-search="handleMatrixOptionSearch"
        @option-load-more="handleMatrixOptionLoadMore"


      />
      <template #footer>
        <el-button @click="requestCloseMatrixDialog()">取消</el-button>
        <el-button :disabled="!matrixDirty" @click="resetPricingDraft">撤销修改</el-button>
        <el-button type="primary" :loading="matrixSaving" :disabled="!matrixDirty || loading.matrix" v-hasPermi="['cost:lite:rule:write', 'cost:lite:manage']" @click="saveRateMatrix">保存费率表</el-button>
      </template>
    </el-dialog>

    <el-dialog :visible.sync="sceneDialogVisible" :title="sceneForm.sceneId ? '编辑场景' : '新增场景'" width="640px" destroy-on-close>
      <el-form ref="sceneFormRef" :model="sceneForm" :rules="sceneRules" label-width="104px">
        <div class="dialog-grid">
          <el-form-item label="场景编码" prop="sceneCode"><el-input v-model="sceneForm.sceneCode" /></el-form-item>
          <el-form-item label="场景名称" prop="sceneName"><el-input v-model="sceneForm.sceneName" /></el-form-item>
          <el-form-item label="业务域" prop="businessDomain">
            <el-select v-model="sceneForm.businessDomain" filterable clearable>
              <el-option v-for="item in dictOptions('cost_business_domain')" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="适用组织"><el-input v-model="sceneForm.orgCode" /></el-form-item>
          <el-form-item label="场景类型" prop="sceneType">
            <el-select v-model="sceneForm.sceneType" filterable>
              <el-option v-for="item in dictOptions('cost_scene_type')" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="对象维度"><el-input v-model="sceneForm.defaultObjectDimension" /></el-form-item>
          <el-form-item label="状态">
            <el-select v-model="sceneForm.status">
              <el-option v-for="item in dictOptions('cost_scene_status')" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="说明" class="span-2"><el-input v-model="sceneForm.remark" type="textarea" :rows="3" /></el-form-item>
        </div>
      </el-form>
      <template #footer><el-button @click="sceneDialogVisible = false">取消</el-button><el-button type="primary" :loading="loading.saving" v-hasPermi="['cost:lite:scene:write', 'cost:lite:manage']" @click="saveScene">保存</el-button></template>
    </el-dialog>

    <el-dialog :visible.sync="feeDialogVisible" :title="feeForm.feeId ? '编辑费目' : '新增费目'" width="700px" destroy-on-close>
      <el-form ref="feeFormRef" :model="feeForm" :rules="feeRules" label-width="104px">
        <div class="dialog-grid">
          <el-form-item label="费目编码" prop="feeCode"><el-input v-model="feeForm.feeCode" /></el-form-item>
          <el-form-item label="费目名称" prop="feeName"><el-input v-model="feeForm.feeName" /></el-form-item>
          <el-form-item label="费用分类"><el-input v-model="feeForm.feeCategory" /></el-form-item>
          <el-form-item label="计价单位">
            <el-select v-model="feeForm.unitCode" filterable clearable>
              <el-option v-for="item in dictOptions('cost_unit_code')" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="对象维度"><el-input v-model="feeForm.objectDimension" /></el-form-item>
          <el-form-item label="排序"><el-input-number v-model="feeForm.sortNo" :min="0" /></el-form-item>
          <el-form-item label="影响因素" class="span-2"><el-input v-model="feeForm.factorSummary" /></el-form-item>
          <el-form-item label="适用范围" class="span-2"><el-input v-model="feeForm.scopeDescription" /></el-form-item>
          <el-form-item label="状态">
            <el-select v-model="feeForm.status">
              <el-option v-for="item in dictOptions('cost_fee_status')" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="备注" class="span-2"><el-input v-model="feeForm.remark" type="textarea" :rows="2" /></el-form-item>
        </div>
      </el-form>
      <template #footer><el-button @click="feeDialogVisible = false">取消</el-button><el-button type="primary" :loading="loading.saving" v-hasPermi="['cost:lite:fee:write', 'cost:lite:manage']" @click="saveFee">保存</el-button></template>
    </el-dialog>

    <el-dialog
      :visible.sync="feeVariableDialogVisible"
      :title="selectedFee && selectedFee.feeName ? '设置费目要素 · ' + selectedFee.feeName : '设置费目要素'"
      width="1120px"
      destroy-on-close
    >
      <el-alert
        title="要素定义只描述业务含义和取值来源；这里决定当前费目允许使用哪些要素、显示顺序和使用角色。规则条件只能从已选要素中选择。"
        type="info"
        :closable="false"
        show-icon
      />
      <div class="fee-variable-config" v-loading="feeVariableDialogLoading">
        <section class="fee-variable-pane">
          <div class="fee-variable-pane-header">
            <strong>已选要素（{{ feeVariableConfiguredRows.length }}）</strong>
            <span>规则自动引用项不可直接移除</span>
          </div>
          <el-table
            :data="feeVariableConfiguredRows"
            height="430"
            border
            size="small"
            @selection-change="onConfiguredFeeVariableSelection"
          >
            <el-table-column type="selection" width="42" />
            <el-table-column label="要素" min-width="185">
              <template #default="{ row }">
                <strong>{{ row.variableName || row.variableCode }}</strong>
                <div class="cell-subtitle">{{ row.variableCode }}</div>
              </template>
            </el-table-column>
            <el-table-column label="类型/来源" min-width="125">
              <template #default="{ row }">
                <div>{{ variableTypeText(row) }}</div>
                <div class="cell-subtitle">计费输入：{{ variableSourceText(row.variableSourceType || row.sourceType) }}</div>
                <div class="cell-subtitle">候选项：{{ variableOptionSourceText(row) }}</div>
              </template>
            </el-table-column>
            <el-table-column label="使用角色" min-width="170">
              <template #default="{ row }">
                <el-select v-model="row.relationType" size="small" :disabled="row.sourceType === 'RULE_DERIVED'">
                  <el-option label="条件要素（必选）" value="REQUIRED" />
                  <el-option label="普通要素（可选）" value="OPTIONAL" />
                  <el-option label="计量/阶梯依据" value="TIER_BASIS" />
                  <el-option label="公式输入" value="FORMULA_INPUT" />
                </el-select>
              </template>
            </el-table-column>
            <el-table-column label="来源" width="118">
              <template #default="{ row }">
                <el-tag v-if="row.sourceType === 'RULE_DERIVED'" type="warning" size="small">规则自动引用</el-tag>
                <el-tag v-else type="success" size="small">手工配置</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="顺序" width="92">
              <template #default="{ $index }">
                <el-button link :disabled="$index === 0" @click="moveFeeVariable($index, -1)">上移</el-button>
                <el-button link :disabled="$index === feeVariableConfiguredRows.length - 1" @click="moveFeeVariable($index, 1)">下移</el-button>
              </template>
            </el-table-column>
          </el-table>
        </section>

        <div class="fee-variable-transfer-actions">
          <el-button type="primary" :disabled="!feeVariableAvailableSelection.length" v-hasPermi="['cost:lite:variable:write', 'cost:lite:manage']" @click="addFeeVariables">← 添加</el-button>
          <el-button type="danger" plain :disabled="!feeVariableConfiguredSelection.length" v-hasPermi="['cost:lite:variable:write', 'cost:lite:manage']" @click="removeFeeVariables">移除 →</el-button>
        </div>

        <section class="fee-variable-pane">
          <div class="fee-variable-pane-header">
            <strong>可选要素（{{ feeVariableAvailable.length }}）</strong>
            <el-input v-model="feeVariableKeyword" size="small" clearable placeholder="编码/名称/分组" style="width: 190px" />
          </div>
          <el-table
            :data="feeVariableAvailable"
            height="430"
            border
            size="small"
            @selection-change="onAvailableFeeVariableSelection"
          >
            <el-table-column type="selection" width="42" />
            <el-table-column label="要素" min-width="185">
              <template #default="{ row }">
                <strong>{{ row.variableName }}</strong>
                <div class="cell-subtitle">{{ row.variableCode }}</div>
              </template>
            </el-table-column>
            <el-table-column prop="groupName" label="分组" min-width="110" />
            <el-table-column label="类型/来源" min-width="135">
              <template #default="{ row }">
                <div>{{ variableTypeText(row) }}</div>
                <div class="cell-subtitle">计费输入：{{ variableSourceText(row.sourceType) }}</div>
                <div class="cell-subtitle">候选项：{{ variableOptionSourceText(row) }}</div>
              </template>
            </el-table-column>
          </el-table>
        </section>
      </div>
      <template #footer>
        <el-button @click="feeVariableDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="feeVariableDialogLoading" v-hasPermi="['cost:lite:variable:write', 'cost:lite:manage']" @click="saveFeeVariables">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog :visible.sync="variableDialogVisible" :title="variableForm.variableId ? '编辑要素' : '新增要素'" width="720px" destroy-on-close>
      <el-form ref="variableFormRef" :model="variableForm" :rules="variableRules" label-width="108px">
        <div class="dialog-grid">
          <el-form-item label="要素编码" prop="variableCode"><el-input v-model="variableForm.variableCode" /></el-form-item>
          <el-form-item label="要素名称" prop="variableName"><el-input v-model="variableForm.variableName" /></el-form-item>
          <el-form-item label="要素分组">
            <el-select v-model="variableForm.groupId" clearable><el-option v-for="group in variableGroups" :key="group.groupId" :label="group.groupName" :value="group.groupId" /></el-select>
          </el-form-item>
          <el-form-item label="类型" prop="elementValueType">
            <el-select v-model="variableForm.elementValueType" @change="handleElementValueTypeChange">
              <el-option v-for="item in elementValueTypeOptions" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>          <el-form-item label="取值路径" class="span-2">
            <el-input v-model="variableForm.dataPath" placeholder="相对于计费输入记录的路径，如 weighbridge.cargoCode" />
          </el-form-item>
          <template v-if="variableForm.elementValueType === 'DICTIONARY'">
            <el-form-item label="字典来源">
              <el-select v-model="variableForm.dictionarySource" @change="handleDictionarySourceChange">
                <el-option label="业务系统字典" value="BUSINESS_DICT" />
                <el-option label="计费平台字典" value="PLATFORM_DICT" />
              </el-select>
            </el-form-item>
            <el-form-item label="字典类型">
              <div class="option-catalog-control">
                <el-input
                  v-model="dictionaryCode"
                  :placeholder="variableForm.dictionarySource === 'PLATFORM_DICT' ? '如 cost_business_domain' : '如 audit_node'"
                />
                <el-button
                  v-if="variableForm.dictionarySource === 'BUSINESS_DICT' && dictionaryCode && getApi().previewOptionCatalog"
                  :loading="optionCatalogTesting[dictionaryCode] === true"
                  @click="previewOptionCatalog(dictionaryCode, 'BUSINESS_DICT')"
                >测试</el-button>
              </div>
            </el-form-item>
            <div class="span-2 element-type-hint">填写真实字典类型编码；矩阵按该类型拉取字典项，显示名称并保存值编码。</div>
          </template>
          <template v-else-if="variableForm.elementValueType === 'BUSINESS_MASTER'">
            <el-form-item label="主数据目录" class="span-2">
              <div class="option-catalog-control">
                <el-select
                  v-model="variableForm.optionSourceCode"
                  filterable
                  clearable
                  :disabled="!businessMasterOptionCatalogs.length"
                  :placeholder="businessMasterOptionCatalogs.length ? '请选择业务主数据目录' : '尚未接入主数据，请联系开发人员'"
                >
                  <el-option v-for="item in businessMasterOptionCatalogs" :key="item.code" :label="item.name" :value="item.code" />
                </el-select>
                <el-button
                  v-if="variableForm.optionSourceCode && getApi().previewOptionCatalog"
                  :loading="optionCatalogTesting[variableForm.optionSourceCode] === true"
                  @click="previewOptionCatalog(variableForm.optionSourceCode, 'BUSINESS_MASTER')"
                >测试目录</el-button>
              </div>
            </el-form-item>
            <div class="span-2 element-type-hint">由项目开发人员接入业务主数据。矩阵支持搜索选择，计费时使用业务编码。</div>
          </template>
          <el-alert
            v-if="['REMOTE', 'FORMULA'].includes(String(variableForm.sourceType || '').toUpperCase())"
            class="span-2"
            type="info"
            :closable="false"
            title="该要素保留历史取值配置；切换类型后将改为从计费输入记录取值。金额公式请在费目计价方式中配置。"
          />
        </div>
      </el-form>
      <template #footer><el-button @click="variableDialogVisible = false">取消</el-button><el-button type="primary" :loading="loading.saving" v-hasPermi="['cost:lite:variable:write', 'cost:lite:manage']" @click="saveVariable">保存</el-button></template>
    </el-dialog>

    <el-dialog :visible.sync="groupDialogVisible" title="要素分组" width="680px">
      <div class="dialog-toolbar"><el-button type="primary" icon="el-icon-plus" v-hasPermi="['cost:lite:group:write', 'cost:lite:manage']" @click="openGroupEditor()">新增分组</el-button></div>
      <el-table :data="variableGroups" border size="small" max-height="420">
        <el-table-column prop="groupCode" label="分组编码" />
        <el-table-column prop="groupName" label="分组名称" />
        <el-table-column prop="variableCount" label="要素数" width="80" />
        <el-table-column label="操作" width="100"><template #default="{ row }"><el-button link icon="el-icon-edit" title="编辑分组" v-hasPermi="['cost:lite:group:write', 'cost:lite:manage']" @click="openGroupEditor(row)" /><el-button link type="danger" icon="el-icon-delete" title="删除分组" v-hasPermi="['cost:lite:group:write', 'cost:lite:manage']" @click="deleteVariableGroup(row)" /></template></el-table-column>
      </el-table>
    </el-dialog>

    <el-dialog :visible.sync="groupEditorVisible" :title="groupForm.groupId ? '编辑分组' : '新增分组'" width="520px" append-to-body>
      <el-form ref="groupFormRef" :model="groupForm" :rules="groupRules" label-width="96px">
        <el-form-item label="分组编码" prop="groupCode"><el-input v-model="groupForm.groupCode" /></el-form-item>
        <el-form-item label="分组名称" prop="groupName"><el-input v-model="groupForm.groupName" /></el-form-item>
        <el-form-item label="排序"><el-input-number v-model="groupForm.sortNo" :min="0" /></el-form-item>
        <el-form-item label="状态">
          <el-select v-model="groupForm.status">
            <el-option v-for="item in dictOptions('cost_variable_group_status')" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer><el-button @click="groupEditorVisible = false">取消</el-button><el-button type="primary" :loading="loading.saving" v-hasPermi="['cost:lite:group:write', 'cost:lite:manage']" @click="saveVariableGroup">保存</el-button></template>
    </el-dialog>



    <el-dialog
      :visible.sync="formulaDialogVisible"
      :title="formulaForm.formulaId ? '编辑公式' : '新增公式'"
      width="min(1280px, 96vw)"
      top="2vh"
      class="formula-asset-dialog"
      destroy-on-close
    >
      <el-form ref="formulaFormRef" :model="formulaForm" :rules="formulaRules" label-width="80px" class="formula-editor-form">
        <div class="formula-editor-meta">
          <el-form-item label="公式名称" prop="formulaName" class="formula-name-field">
            <el-input v-model="formulaForm.formulaName" maxlength="128" placeholder="例如：零工费" v-hasPermi="['cost:lite:formula:write', 'cost:lite:manage']" />
          </el-form-item>
          <el-form-item label="业务说明" class="formula-business-field">
            <el-input
              v-model="formulaForm.businessFormula"
              maxlength="1000"
              placeholder="简要说明计算口径，例如：结算数量 × 作业项目单价"
              v-hasPermi="['cost:lite:formula:write', 'cost:lite:manage']"
            />
          </el-form-item>
        </div>

        <div class="formula-editor-workbench">
          <section class="formula-editor-main" aria-label="公式编辑区">
            <div class="formula-editor-section-heading">
              <strong>计算表达式</strong>
              <span>点选要素、函数或运算符，插入到光标位置</span>
            </div>
            <el-form-item prop="formulaExpr" class="formula-expression-field">
              <FormulaCalculatorEditor
                v-model="formulaForm.formulaExpr"
                :variables="variables"
                :available-variable-codes="allVariableCodes"
                :fee-codes="allFeeCodes"
                :namespace-scope="String(formulaForm.namespaceScope || 'V,C,I,F,T')"
                placeholder="点按计算器或直接输入，例如：I.quantity * 2.5"
                :show-evaluate-button="false"
                @update:modelValue="clearFormulaTestResult"
                @variable-inserted="seedFormulaTestVariable"
                v-hasPermi="['cost:lite:formula:write', 'cost:lite:manage']"
              />
            </el-form-item>
          </section>

          <aside class="formula-editor-sample" aria-label="公式试算样本">
            <div class="formula-editor-sample-heading">
              <div><strong>试算样本</strong><span>输入业务数据，查看当前公式的完整返回结果</span></div>
              <el-button link type="primary" @click="fillFormulaSampleInput">填入要素样例</el-button>
            </div>
            <JsonEditor
              v-model="formulaTestInputJson"
              :rows="8"
              :show-title="false"
              placeholder='例如：{"quantity":8}'
              @update:modelValue="clearFormulaTestResult"
              v-hasPermi="['cost:lite:formula:write', 'cost:lite:manage']"
            />
            <div class="formula-sample-result">
              <div class="formula-sample-result-heading">
                <strong>试算结果</strong>
                <el-tag v-if="Object.keys(formulaTestResult).length" type="success" size="small">试算通过</el-tag>
                <span v-else>服务端计算结果会完整显示在这里</span>
              </div>
              <JsonEditor
                v-if="Object.keys(formulaTestResult).length"
                :model-value="formulaTestResult"
                title="完整结果"
                readonly
                :toolbar="false"
                :rows="7"
              />
              <el-empty v-else description="填写样本后点击试算" :image-size="54" />
            </div>
            <el-button
              class="formula-sample-run"
              type="primary"
              :loading="loading.formulaTesting"
              :disabled="!String(formulaForm.formulaExpr || '').trim() || !formulaEditorValidation.valid"
              v-hasPermi="['cost:lite:formula:write', 'cost:lite:manage']"
              @click="testFormula"
            >试算</el-button>
          </aside>
        </div>
      </el-form>

      <el-collapse v-model="formulaEditorSections" class="formula-editor-options">
        <el-collapse-item title="高级设置：所属场景、编码、返回类型、命名空间与排序" name="advanced">
          <div class="dialog-grid formula-advanced-grid">
            <el-form-item label="所属场景"><el-input :value="selectedScene && selectedScene.sceneName" disabled /></el-form-item>
            <el-form-item label="公式编码" prop="formulaCode"><el-input v-model="formulaForm.formulaCode" maxlength="64" v-hasPermi="['cost:lite:formula:write', 'cost:lite:manage']" /></el-form-item>
            <el-form-item label="返回类型" prop="returnType">
              <el-select v-model="formulaForm.returnType" filterable v-hasPermi="['cost:lite:formula:write', 'cost:lite:manage']">
                <el-option v-for="item in dictOptions('cost_formula_return_type')" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
            <el-form-item label="状态" prop="status">
              <el-select v-model="formulaForm.status" v-hasPermi="['cost:lite:formula:write', 'cost:lite:manage']">
                <el-option v-for="item in dictOptions('cost_formula_status')" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
            <el-form-item label="命名空间"><el-input v-model="formulaForm.namespaceScope" placeholder="例如 V,C,I,F,T" v-hasPermi="['cost:lite:formula:write', 'cost:lite:manage']" /></el-form-item>
            <el-form-item label="排序"><el-input-number v-model="formulaForm.sortNo" :min="0" :max="999999" v-hasPermi="['cost:lite:formula:write', 'cost:lite:manage']" /></el-form-item>
          </div>
        </el-collapse-item>
      </el-collapse>
      <template #footer>
        <el-button @click="formulaDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="loading.saving" v-hasPermi="['cost:lite:formula:write', 'cost:lite:manage']" @click="saveFormula">保存公式</el-button>
      </template>
    </el-dialog>

    <el-dialog
      :visible.sync="formulaVersionDialogVisible"
      title="公式版本台账"
      width="900px"
      destroy-on-close
    >
      <div class="formula-version-head">
        <div>
          <strong>{{ formulaVersionFormula.formulaName || formulaVersionFormula.formulaCode }}</strong>
          <span>{{ formulaVersionFormula.formulaCode }}</span>
        </div>
        <span class="condition-group-note">回退会生成新的当前版本，不会删除历史版本。</span>
      </div>
      <el-table :data="formulaVersions" v-loading="loading.formulaVersions" size="small" border max-height="420">
        <el-table-column label="版本" width="80" align="center">
          <template #default="{ row }">V{{ row.versionNo || row.versionId }}</template>
        </el-table-column>
        <el-table-column prop="changeType" label="变更" width="100" />
        <el-table-column prop="businessFormula" label="中文业务公式" min-width="240" show-overflow-tooltip />
        <el-table-column prop="formulaExpr" label="标准表达式" min-width="260" show-overflow-tooltip />
        <el-table-column prop="createBy" label="保存人" width="100" />
        <el-table-column prop="createTime" label="保存时间" width="160">
          <template #default="{ row }">{{ formatDateTime(row.createTime) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="210" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" icon="el-icon-view" title="查看版本详情" @click="showFormulaVersion(row)" />
            <el-button v-if="getApi().getFormulaVersion && getApi().getFormula" link type="primary" @click="compareFormulaVersion(row)">比对当前</el-button>
            <el-button link type="warning" icon="el-icon-refresh" title="回退为当前版" v-hasPermi="['cost:lite:formula:write', 'cost:lite:manage']" @click="rollbackFormulaVersion(row)" />
          </template>
        </el-table-column>
      </el-table>
      <el-empty v-if="!formulaVersions.length && !loading.formulaVersions" description="暂无公式版本" :image-size="64" />
    </el-dialog>

    <el-dialog :visible.sync="publishDialogVisible" title="发布版本" width="560px">
      <el-form ref="publishFormRef" :model="publishForm" :rules="publishRules" label-width="96px">
        <el-form-item label="场景"><el-input :value="selectedScene && selectedScene.sceneName" disabled /></el-form-item>
        <el-form-item label="发布说明" prop="publishDesc"><el-input v-model="publishForm.publishDesc" type="textarea" :rows="4" maxlength="1000" show-word-limit /></el-form-item>
        <el-form-item label="立即生效"><el-switch v-model="publishForm.activateNow" /></el-form-item>
      </el-form>
      <template #footer><el-button @click="publishDialogVisible = false">取消</el-button><el-button type="primary" :loading="loading.publishing" v-hasPermi="['cost:lite:publish', 'cost:lite:manage']" @click="publishVersion">确认发布</el-button></template>
    </el-dialog>

    <el-dialog :visible.sync="integrationDialogVisible" title="业务系统调用示例" width="1000px" destroy-on-close>
      <div class="integration-context">
        <div>
          <span>场景</span>
          <strong>{{ integrationExample.sceneName }}</strong>
          <small>{{ integrationExample.sceneCode }}</small>
        </div>
        <el-radio-group v-model="integrationExampleMode" size="small" aria-label="调用示例类型">
          <el-radio-button label="sync">同步计费</el-radio-button>
          <el-radio-button label="batch">批量试算</el-radio-button>
        </el-radio-group>
        <el-radio-group v-model="integrationExampleScope" size="small">
          <el-radio-button label="scene">场景全部费目</el-radio-button>
          <el-radio-button label="fee" :disabled="!selectedFeeId">当前选中费目</el-radio-button>
        </el-radio-group>
      </div>
      <el-alert
        title="开放接口只允许业务系统后端调用"
        type="info"
        :closable="false"
        show-icon
      >
        <template #default>
         当前示例：{{ integrationExample.modeName }}，{{ integrationExample.feeName }}（{{ integrationExample.feeCode }}）。接口由业务系统后端通过宿主登录态和权限保护，浏览器不直接调用生产计费接口。
        </template>
      </el-alert>
      <el-tabs v-model="integrationExampleTab" class="integration-tabs">
        <el-tab-pane label="请求 JSON" name="request">
          <div class="integration-code-toolbar">
            <span>POST 请求体</span>
            <el-button link icon="el-icon-copy-document" title="复制请求 JSON" @click="copyText(integrationExample.requestJson)" />
          </div>
          <pre class="integration-code">{{ integrationExample.requestJson }}</pre>
        </el-tab-pane>
        <el-tab-pane label="内嵌接口调用" name="endpoint">
          <div class="integration-code-toolbar">
            <span>{{ integrationExample.endpointPath }}</span>
            <el-button link icon="el-icon-copy-document" title="复制内嵌接口调用示例" @click="copyText(integrationExample.curl)" />
          </div>
          <pre class="integration-code">{{ integrationExample.curl }}</pre>
        </el-tab-pane>
      </el-tabs>
      <div class="integration-params">
        <div class="integration-section-title">参数说明</div>
        <el-table :data="integrationExample.params" size="small" border>
          <el-table-column prop="name" label="参数" width="150" />
          <el-table-column prop="required" label="要求" width="110" />
          <el-table-column prop="description" label="说明" min-width="420" />
        </el-table>
      </div>
    </el-dialog>

    <el-dialog :visible.sync="detailVisible" :title="detailTitle" width="760px">
      <div v-if="detailTitle === '发布检查'">
        <el-alert :type="detailJson.publishable ? 'success' : 'error'" :title="detailJson.publishable ? '发布检查通过' : '发布检查未通过，请处理以下问题'" :closable="false" show-icon />
        <section v-for="(item, index) in (detailJson.blockingItems || [])" :key="'block-' + index" style="margin-top: 14px; padding: 12px; background: #fef0f0; border-radius: 4px">
          <strong>{{ item.title || '发布阻断' }}</strong>
          <p style="margin: 8px 0; white-space: pre-wrap">{{ item.message }}</p>
          <p v-if="item.code === 'SCENE_DISABLED'" style="margin: 8px 0">处理方式：关闭弹窗，在左侧场景的“编辑”中将状态改为“正常”，保存后重新检查。</p>
        </section>
        <el-alert v-for="(item, index) in (detailJson.warningItems || [])" :key="'warning-' + index" type="warning" :title="item.title || '提醒'" :description="item.message" :closable="false" style="margin-top: 12px" />
        <el-collapse style="margin-top: 16px"><el-collapse-item title="完整检查数据（技术详情）" name="raw"><JsonEditor :model-value="detailJson" title="发布检查" readonly :rows="18" /></el-collapse-item></el-collapse>
      </div>
      <div v-else class="json-detail"><JsonEditor :model-value="detailJson" :title="detailTitle" readonly :rows="18" /></div>
    </el-dialog>

    <el-dialog :visible.sync="simulationLogDialogVisible" title="试算明细" width="min(1120px, 96vw)" top="4vh" class="simulation-log-dialog">
      <div class="simulation-log-summary">
        <el-tag :type="simulationLogRecord.simulationType === 'BATCH' ? 'warning' : 'info'">
          {{ simulationLogRecord.simulationType === "BATCH" ? "批量试算" : "单次试算" }}
        </el-tag>
        <span>{{ simulationLogRows.length }} 条输入</span>
        <span>成功 {{ (simulationLogRecord.successCount == null ? (simulationLogRecord.status === "SUCCESS" ? 1 : 0) : simulationLogRecord.successCount) }}</span>
        <span>失败 {{ (simulationLogRecord.failedCount == null ? (simulationLogRecord.status === "FAILED" ? 1 : 0) : simulationLogRecord.failedCount) }}</span>
        <strong>总金额 {{ formatSimulationAmount(simulationLogAmountTotal) }}</strong>
      </div>
      <el-table :data="simulationLogRows" row-key="recordIndex" border max-height="65vh" empty-text="没有试算明细">
        <el-table-column type="expand">
          <template #default="{ row }">
            <div class="simulation-log-expanded">
              <section>
                <h3>原始输入字段</h3>
                <el-table :data="simulationInputFields(row)" border size="small" empty-text="没有输入字段">
                  <el-table-column prop="key" label="字段" width="210" />
                  <el-table-column label="输入值" min-width="300"><template #default="{ row: field }"><pre class="simulation-log-value">{{ field.value }}</pre></template></el-table-column>
                </el-table>
              </section>
              <section>
                <h3>费用明细</h3>
                <el-table :data="simulationFeeResults(row)" border size="small" empty-text="没有生成费用明细">
                  <el-table-column prop="feeName" label="费目" min-width="150" />
                  <el-table-column prop="feeCode" label="费用编码" min-width="130" />
                  <el-table-column label="数量" width="130" align="right"><template #default="{ row: fee }">{{ (fee.quantityValue == null ? "-" : fee.quantityValue) }} {{ fee.unitCode || "" }}</template></el-table-column>
                  <el-table-column label="单价" width="130" align="right"><template #default="{ row: fee }">{{ formatSimulationAmount(fee.unitPrice) }}</template></el-table-column>
                  <el-table-column label="金额" width="140" align="right"><template #default="{ row: fee }">{{ formatSimulationAmount(fee.amountValue) }} {{ fee.currencyCode || "" }}</template></el-table-column>
                </el-table>
                <el-alert v-if="row.errorMessage" type="error" :title="row.errorMessage" :closable="false" class="simulation-log-error" />
              </section>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="recordIndex" label="#" width="60" />
        <el-table-column prop="bizNo" label="业务单号" min-width="170" show-overflow-tooltip />
        <el-table-column label="状态" width="100"><template #default="{ row }"><el-tag :type="statusTagType('cost_simulation_status', row.status)" size="small">{{ row.status === "PARTIAL" ? "部分失败" : dictLabel("cost_simulation_status", row.status) }}</el-tag></template></el-table-column>
        <el-table-column label="金额" width="145" align="right"><template #default="{ row }">{{ formatSimulationAmount(row.result && row.result.amountTotal) }}</template></el-table-column>
        <el-table-column prop="errorMessage" label="异常" min-width="240" show-overflow-tooltip />
      </el-table>
    </el-dialog>
    <el-dialog :visible.sync="comparisonVisible" :title="comparisonTitle" width="92%" destroy-on-close append-to-body>
      <el-tabs v-model="comparisonActive" class="comparison-tabs">
        <el-tab-pane v-for="(section, index) in comparisonSections" :key="index" :name="String(index)" :label="section.title" lazy>
          <JsonDiffViewer :title="section.title" :left-value="section.left" :right-value="section.right" :left-title="comparisonLeftTitle" :right-title="comparisonRightTitle" />
        </el-tab-pane>
      </el-tabs>
    </el-dialog>
  </div>

</template>
<script>
import { defineComponent as _defineComponent } from "@vue/composition-api";
import {
  computed,
  inject,
  onMounted,
  onBeforeUnmount,
  reactive,
  ref,
  set,
  del,
  watch
} from "@vue/composition-api";
import {
  Coin,
  CopyDocument,
  Connection,
  Delete,
  DocumentChecked,
  Edit,
  Link,
  Plus,
  Promotion,
  Refresh,
  Search,
  Setting,
  Tickets,
  VideoPlay,
  View,
  Warning
} from "./icons";
import { Message as ElMessage, MessageBox as ElMessageBox } from 'element-ui';
import {
  COST_LITE_API_KEY
} from "./costLiteApi";
import FormulaCalculatorEditor from "./FormulaCalculatorEditor.vue";
import { validateCostExpression } from "./costExpressionValidation";
import JsonEditor from "./JsonEditor.vue";
import JsonDiffViewer from "./JsonDiffViewer.vue";
import RateMatrixEditor from "./RateMatrixEditor.vue";
import FeePricingFormula from "./FeePricingFormula.vue";
import { useWorkbenchLayout } from "./useWorkbenchLayout";
import { NUMERIC_DATA_TYPES, normalizedOptionSourceType, operatorOptionsForVariable } from "./operatorPolicy.js";
import {
  compareMatrixExecutionOrder,
  createEmptyMatrixRow,
  isMatrixCompatibleRule,
  isStrictFiniteDecimal,
  matrixConditionSummary as formatMatrixConditionSummary,
  matrixColumnsFromVariables,
  matrixVariableExclusionReason,
  matrixRowToRulePayload,
  ruleToMatrixRow,
  validateMatrixRows
} from "./rateMatrix.js";
var stdin_default = /* @__PURE__ */ _defineComponent({
  components: { FormulaCalculatorEditor, JsonEditor, JsonDiffViewer, RateMatrixEditor, FeePricingFormula, Coin, CopyDocument, Connection, Delete, DocumentChecked, Edit, Link, Plus, Promotion, Refresh, Search, Setting, Tickets, VideoPlay, Warning },
  __name: "CostLiteWorkbench",
  props: {
    api: { type: null, required: false },
    pageSize: { type: Number, required: false, default: 100 }
  },
  setup(__props, { expose: __expose }) {
    const DICTIONARY_TYPES = [
      "cost_business_domain",
      "cost_scene_status",
      "cost_scene_type",
      "cost_fee_status",
      "cost_unit_code",
      "cost_variable_group_status",
      "cost_variable_type",
      "cost_variable_source_type",
      "cost_variable_option_source_type",
      "cost_variable_data_type",
      "cost_variable_auth_type",
      "cost_variable_sync_mode",
      "cost_variable_cache_policy",
      "cost_variable_fallback_policy",
      "cost_variable_status",
      "cost_formula_status",
      "cost_formula_return_type",
      "cost_rule_status",
      "cost_rule_type",
      "cost_rule_condition_logic",
      "cost_rule_operator",
      "cost_rule_interval_mode",
      "cost_publish_version_status",
      "cost_simulation_status",
      "cost_calc_task_type",
      "cost_calc_task_status",
      "cost_result_status"
    ];
    const props = __props;
    const injectedApi = inject(COST_LITE_API_KEY, void 0);
    const { workspaceRef, layoutMode, layoutStyle, isResizing, separatorProps, resetLayout } = useWorkbenchLayout();
    const resolvedApi = computed(() => props.api || injectedApi);
    const rollbackSupported = computed(() => Boolean(resolvedApi.value?.rollbackVersion));
    function getApi() {
      if (!resolvedApi.value) {
        throw new Error("CostLiteWorkbench 未配置 CostLiteApi");
      }
      return resolvedApi.value;
    }
    const loading = reactive({
      bootstrap: false,
      scenes: false,
      context: false,
      rules: false,
      logs: false,
      detail: false,
      formulaVersions: false,
      formulaTesting: false,
      precheck: false,
      template: false,
      saving: false,
      matrix: false,
      running: false,
      publishing: false
    });
    const bootstrap = ref({});
    const connected = ref(false);
    const dictionaryOptions = ref({});
    const variableOptionCatalogs = ref([]);
    const optionCatalogTesting = ref({});
    const sceneKeyword = ref("");
    const scenes = ref([]);
    const selectedSceneId = ref();
    const fees = ref([]);
    const selectedFeeId = ref();
    const variables = ref([]);
    const feeVariableContracts = ref([]);
    const variableGroups = ref([]);
    const rules = ref([]);
    const versions = ref([]);
    const formulaOptions = ref([]);
    const feeGovernance = ref({});
    const variableOptionMap = ref({});
    const variableOptionPageMap = ref({});
    const variableOptionLoading = ref({});
    const variableOptionRequestIds = ref({});
    const formulaKeyword = ref("");
    const formulaDialogVisible = ref(false);
    const formulaFormRef = ref();
    const formulaForm = reactive({});
    const formulaTestInputJson = ref('{\n  "quantity": 8\n}');
    const formulaTestResult = ref({});
    const formulaEditorSections = ref([]);
    const formulaVersionDialogVisible = ref(false);
    const formulaVersions = ref([]);
    const formulaVersionFormula = ref({});
    const centerTab = ref("fees");
    const bottomTab = ref("simulation");
    const detailVisible = ref(false);
    const detailTitle = ref("详情");
    const detailJson = ref({});
    const simulationLogDialogVisible = ref(false);
    const simulationLogDetail = ref({});
    const comparisonVisible = ref(false);
    const comparisonTitle = ref("JSON 比对");
    const comparisonSections = ref([]);
    const comparisonLeftTitle = ref("基准版本");
    const comparisonRightTitle = ref("目标版本");
    const comparisonActive = ref("0");
    const selectedLogRows = ref([]);
    const precheckResult = ref({});
    const trialFeeIds = ref([]);
    const simulationMode = ref("single");
    const integrationDialogVisible = ref(false);
    const integrationExampleTab = ref("request");
    const integrationExampleScope = ref("scene");
    const integrationExampleMode = ref("sync");
    const pricingMode = ref("matrix");
    const matrixDialogVisible = ref(false);
    const feeFormulaEditor = ref();
    const ruleFingerprint = ref("");
    const matrixBaseline = ref("[]");
    const matrixDeletedRuleIds = ref([]);
    const matrixDirty = computed(() => matrixDeletedRuleIds.value.length > 0 || JSON.stringify(matrixRows.value) !== matrixBaseline.value);
    const pricingDirty = computed(() => matrixDirty.value || Boolean(feeFormulaEditor.value?.hasUnsavedChanges));
    const pricingBusy = computed(() => matrixSaving.value || Boolean(feeFormulaEditor.value?.busy));
    const selectedScene = computed(
      () => scenes.value.find((item) => String(item.sceneId) === String(selectedSceneId.value))
    );
    const selectedFee = computed(
      () => fees.value.find((item) => String(item.feeId) === String(selectedFeeId.value))
    );
    const allVariableCodes = computed(() => variables.value.map((item) => String(item.variableCode || "")).filter(Boolean));
    const allFeeCodes = computed(() => fees.value.map((item) => String(item.feeCode || "")).filter(Boolean));
    const formulaEditorValidation = computed(() => validateCostExpression({
      expression: formulaForm.formulaExpr,
      namespaceScope: formulaForm.namespaceScope || "V,C,I,F,T",
      variableCodes: allVariableCodes.value,
      feeCodes: allFeeCodes.value,
      validateVariableRefs: Boolean(selectedSceneId.value),
      validateFeeRefs: Boolean(selectedSceneId.value)
    }));
    const variableMetaMap = computed(() => {
      const result = {};
      variables.value.forEach((item) => {
        if (item.variableCode) result[String(item.variableCode)] = item;
      });
      return result;
    });
    const feeVariableOptions = computed(() => {
      const seen = /* @__PURE__ */ new Set();
      const result = [];
      feeVariableContracts.value.slice().sort((left, right) => Number(left.sortNo || 0) - Number(right.sortNo || 0)).forEach((relation) => {
        const variableCode = String(relation.variableCode || "").trim();
        const variableId = relation.variableId == null ? "" : String(relation.variableId);
        const key = variableId || variableCode;
        if (!key || seen.has(key)) return;
        seen.add(key);
        const meta = variableMetaMap.value[variableCode] || {};
        result.push({
          ...meta,
          ...relation,
          variableId: relation.variableId ?? meta.variableId,
          variableCode,
          variableName: relation.variableName || meta.variableName || variableCode,
          dictType: meta.dictType || relation.dictType,
          optionSourceType: normalizedOptionSourceType(meta) !== "NONE" ? normalizedOptionSourceType(meta) : normalizedOptionSourceType(relation),
          optionSourceCode: meta.optionSourceCode || relation.optionSourceCode,
          variableSourceType: relation.variableSourceType || meta.sourceType,
          variableStatus: relation.variableStatus ?? meta.status,
          sourceType: relation.sourceType || "MANUAL_REQUIRED",
          relationType: relation.relationType || "OPTIONAL"
        });
      });
      return result;
    });
    const feeQuantityVariableOptions = computed(() => {
      const tierBasis = feeVariableOptions.value.filter((item) => String(item.relationType).toUpperCase() === "TIER_BASIS");
      if (tierBasis.length) return tierBasis;
      return feeVariableOptions.value.filter((item) => isNumericVariable(item));
    });
    const orderedMatrixRows = computed(() => matrixRows.value.slice().sort(compareMatrixExecutionOrder));
    const activeVersionId = computed(() => selectedScene.value?.activeVersionId);
    const activeVersion = computed(
      () => versions.value.find((item) => String(item.versionId) === String(activeVersionId.value))
    );
    const filteredScenes = computed(() => {
      const keyword = sceneKeyword.value.trim().toLowerCase();
      if (!keyword) {
        return scenes.value;
      }
      return scenes.value.filter(
        (item) => [item.sceneCode, item.sceneName, item.businessDomain].filter(Boolean).some((value) => String(value).toLowerCase().includes(keyword))
      );
    });
    const filteredFormulas = computed(() => {
      const keyword = formulaKeyword.value.trim().toLowerCase();
      if (!keyword) {
        return formulaOptions.value;
      }
      return formulaOptions.value.filter(
        (item) => [item.formulaCode, item.formulaName, item.businessFormula, item.formulaExpr].filter(Boolean).some((value) => String(value).toLowerCase().includes(keyword))
      );
    });
    const formulaStats = computed(() => ({
      formulaCount: formulaOptions.value.length,
      enabledFormulaCount: formulaOptions.value.filter((item) => String(item.status) === "0").length,
      variableRefCount: formulaOptions.value.reduce((total, item) => total + Number(item.variableRefCount || 0), 0),
      ruleRefCount: formulaOptions.value.reduce((total, item) => total + Number(item.ruleRefCount || 0), 0)
    }));
    const formulaManagementSupported = computed(() => Boolean(
      resolvedApi.value?.getFormula && resolvedApi.value?.getFormulaGovernance && resolvedApi.value?.createFormula && resolvedApi.value?.updateFormula && resolvedApi.value?.deleteFormulas && resolvedApi.value?.listFormulaVersions && resolvedApi.value?.getFormulaVersion && resolvedApi.value?.rollbackFormulaVersion && resolvedApi.value?.testFormula
    ));
    const masterWritePermissions = computed(() => {
      if (centerTab.value === "variables") return ["cost:lite:variable:write", "cost:lite:manage"];
      if (centerTab.value === "formulas") return ["cost:lite:formula:write", "cost:lite:manage"];
      return ["cost:lite:fee:write", "cost:lite:manage"];
    });
    const linkedVariableCodes = computed(() => {
      const codes = /* @__PURE__ */ new Set();
      const governanceCandidates = [
        feeGovernance.value.variables,
        feeGovernance.value.variableList,
        feeGovernance.value.linkedVariables
      ];
      for (const candidate of governanceCandidates) {
        if (Array.isArray(candidate)) {
          candidate.forEach((item) => {
            const code = item?.variableCode || item?.code;
            if (code) {
              codes.add(String(code));
            }
          });
        }
      }
      rules.value.forEach((rule) => {
        if (rule.quantityVariableCode) {
          codes.add(String(rule.quantityVariableCode));
        }
        const conditions = Array.isArray(rule.conditions) ? rule.conditions : [];
        conditions.forEach((condition) => {
          if (condition.variableCode) {
            codes.add(String(condition.variableCode));
          }
        });
      });
      return Array.from(codes);
    });
    function dictOptions(dictType) {
      return dictionaryOptions.value[dictType] || [];
    }
    function dictLabel(dictType, value) {
      if (value === void 0 || value === null || value === "") return "-";
      const match = dictOptions(dictType).find((item) => String(item.value) === String(value));
      return match?.label || String(value);
    }
    function versionStatusText(version) {
      if (String(version.versionId) === String(activeVersionId.value)) return "生效中";
      const value = version.versionStatus || version.status;
      const mapping = {
        DRAFT: "草稿",
        PUBLISHED: "已发布",
        ACTIVE: "生效中",
        INACTIVE: "未生效",
        ROLLED_BACK: "已回退"
      };
      return dictLabel("cost_publish_version_status", value) || mapping[String(value)] || String(value || "已发布");
    }
    function ruleTypeText(type) {
      const mapping = {
        FIXED_RATE: "固定费率",
        FIXED_AMOUNT: "固定金额",
        TIER_RATE: "阶梯费率",
        FORMULA: "金额公式"
      };
      return dictLabel("cost_rule_type", type) || mapping[String(type)] || String(type || "-");
    }
    function variableSourceText(sourceType) {
      return dictLabel("cost_variable_source_type", sourceType);
    }
    function variableDataTypeText(dataType) {
      return dictLabel("cost_variable_data_type", dataType);
    }
    function variableTypeText(variable) {
      const type = elementValueType(variable);
      return elementValueTypeOptions.find((item) => item.value === type)?.label || dictLabel("cost_variable_type", variable?.variableType || variable?.dataType) || String(variable?.variableType || variable?.dataType || "-");
    }
    function variableOptionSourceText(variable) {
      const optionSourceType = normalizedOptionSourceType(variable);
      if (optionSourceType && optionSourceType !== "NONE") {
        return optionSourceText(optionSourceType, variable?.dictType);
      }
      const sourceLabels = {
        INPUT: "输入记录",
        DICT: "计费平台字典",
        REMOTE: "接入接口",
        FORMULA: "公式派生（历史）"
      };
      const source = String(variable?.sourceType || "").toUpperCase();
      return sourceLabels[source] || variableSourceText(source);
    }
    function sceneTypeText(sceneType) {
      return dictLabel("cost_scene_type", sceneType);
    }
    function formulaReturnTypeText(returnType) {
      return dictLabel("cost_formula_return_type", returnType);
    }
    function formulaReferenceSummary(formula) {
      const references = [];
      if (Number(formula.variableRefCount || 0) > 0) references.push(`要素 ${formula.variableRefCount}`);
      if (Number(formula.ruleRefCount || 0) > 0) references.push(`规则 ${formula.ruleRefCount}`);
      if (Number(formula.publishedVersionCount || 0) > 0) references.push(`发布快照 ${formula.publishedVersionCount}`);
      return references.length ? `引用：${references.join(" · ")}` : "暂未被要素或规则引用";
    }
    function statusTagType(dictType, value) {
      const normalized = String(value ?? "");
      if (normalized === "0" || normalized === "SUCCESS" || normalized === "ACTIVE") return "success";
      if (normalized === "1" || normalized === "FAILED" || normalized === "ERROR") return "danger";
      if (normalized === "2" || normalized === "DRAFT" || normalized === "RUNNING" || normalized === "PARTIAL") return "warning";
      return dictType.includes("status") ? "info" : "info";
    }
    function formatDateTime(value) {
      if (!value) return "-";
      return String(value).replace("T", " ").replace(/\.\d+$/, "");
    }
    function formatSimulationAmount(value) {
      if (value === null || value === void 0 || value === "") return "-";
      const amount = Number(value);
      return Number.isFinite(amount) ? amount.toFixed(2) : "-";
    }
    function simulationFeeSummary(result) {
      const feeResults = Array.isArray(result?.feeResults) ? result.feeResults : [];
      if (!feeResults.length) {
        return "未命中费目";
      }
      return feeResults.map((fee) => `${fee.feeName || fee.feeCode || "-"} ${formatSimulationAmount(fee.amountValue)}`).join("；");
    }
    function errorMessage(error, fallback) {
      const responseData = error?.response?.data;
      if (responseData?.msg || responseData?.message) {
        return String(responseData.msg || responseData.message);
      }
      if (error?.msg || error?.message) {
        return String(error.msg || error.message);
      }
      return error instanceof Error && error.message ? error.message : fallback;
    }
    function conditionOperatorOptions(variableCode) {
      const code = String(variableCode || "").trim();
      const meta = variableMetaMap.value[code];
      if (!meta) return [];
      const dictionary = new Map(dictOptions("cost_rule_operator").map((item) => [String(item.value).toUpperCase(), item.label]));
      return operatorOptionsForVariable(meta).map((item) => ({
        value: item.value,
        label: dictionary.get(item.value) || item.label
      }));
    }
    function hasNonBlankValue(value) {
      return value !== void 0 && value !== null && String(value).trim() !== "";
    }
    function isOptionalStrictFiniteDecimal(value) {
      return !hasNonBlankValue(value) || isStrictFiniteDecimal(value);
    }
    async function loadAllPages(fetchPage) {
      const pageSize = Math.max(1, Number(props.pageSize) || 100);
      const rows = [];
      let pageNum = 1;
      let total = 0;
      while (pageNum <= 1e4) {
        const page = await fetchPage({ pageNum, pageSize });
        const currentRows = Array.isArray(page.rows) ? page.rows : [];
        rows.push(...currentRows);
        total = Number(page.total);
        if (!currentRows.length) break;
        if (Number.isFinite(total) && total > 0 && rows.length >= total) break;
        if (total <= 0 && currentRows.length < pageSize) break;
        pageNum += 1;
      }
      return rows;
    }
    async function confirmAction(message, title, options = {}) {
      try {
        await ElMessageBox.confirm(message, title, { type: "warning", ...options });
        return true;
      } catch {
        return false;
      }
    }
    function openJsonDetail(title, value) {
      detailTitle.value = title;
      detailJson.value = value;
      detailVisible.value = true;
    }
    function governanceSummary(governance) {
      const labels = [
        ["feeCount", "费目"],
        ["variableCount", "要素"],
        ["variableGroupCount", "要素分组"],
        ["ruleCount", "规则"],
        ["conditionCount", "条件"],
        ["tierCount", "阶梯"],
        ["publishedVersionCount", "发布版本"],
        ["resultLedgerCount", "结果台账"],
        ["simulationRecordCount", "试算日志"],
        ["inputBatchCount", "输入批次"],
        ["traceCount", "结果追溯"],
        ["taskCount", "正式任务"]
      ];
      const items = labels.filter(([key]) => Number(governance?.[key] || 0) > 0).map(([key, label]) => `${label} ${governance[key]}`);
      return items.length ? `当前关联：${items.join("、")}` : "当前没有发现下游关联数据";
    }
    async function confirmGovernedDelete(label, governanceLoader) {
      if (governanceLoader) {
        try {
          const governance = await governanceLoader();
          if (governance.canDelete === false) {
            openJsonDetail(`${label}删除影响`, governance);
            ElMessage.warning(governance.removeBlockingReason || `${label}存在下游关联，暂不允许删除`);
            return false;
          }
          const summary = governanceSummary(governance);
          return confirmAction(`确认删除${label}？

${summary}`, `删除${label}`, {
            confirmButtonText: "确认删除",
            cancelButtonText: "取消"
          });
        } catch (error) {
          ElMessage.error(errorMessage(error, `${label}治理检查失败`));
          return false;
        }
      }
      return confirmAction(`确认删除${label}？`, `删除${label}`, {
        confirmButtonText: "确认删除",
        cancelButtonText: "取消"
      });
    }
    async function initialize() {
      loading.bootstrap = true;
      try {
        const catalogsRequest = getApi().listOptionCatalogs ? getApi().listOptionCatalogs().catch((error) => {
          ElMessage.warning(errorMessage(error, "业务选项目录加载失败"));
          return [];
        }) : Promise.resolve([]);
        const [health, info, dictionaries, optionCatalogs] = await Promise.all([
          getApi().health(),
          getApi().bootstrap(),
          getApi().listDictionaries([...DICTIONARY_TYPES]),
          catalogsRequest
        ]);
        connected.value = health.service === "UP" || health.database === "UP";
        bootstrap.value = info;
        dictionaryOptions.value = dictionaries;
        variableOptionCatalogs.value = optionCatalogs;
        await loadScenes();
        if (bottomTab.value === "logs") await loadBillingLogs();
      } catch (error) {
        connected.value = false;
        ElMessage.error(errorMessage(error, "轻量计费服务连接失败"));
      } finally {
        loading.bootstrap = false;
      }
    }
    let sceneRequestId = 0;
    let contextRequestId = 0;
    let rulesRequestId = 0;
    let matrixRequestId = 0;
    async function loadScenes(preferredSceneId, preferredSceneCode) {
      const requestId = ++sceneRequestId;
      loading.scenes = true;
      try {
        const sceneRows = await loadAllPages((params) => getApi().listScenes(params));
        if (requestId !== sceneRequestId) return;
        scenes.value = sceneRows;
        const codeTarget = preferredSceneCode ? scenes.value.find((item) => String(item.sceneCode) === String(preferredSceneCode))?.sceneId : void 0;
        const query = new URLSearchParams(window.location.search);
        const querySceneId = query.get("sceneId");
        const querySceneCode = query.get("sceneCode");
        const queryCodeTarget = querySceneCode ? scenes.value.find((item) => String(item.sceneCode) === querySceneCode)?.sceneId : void 0;
        const queryIdTarget = querySceneId ? scenes.value.find((item) => String(item.sceneId) === querySceneId)?.sceneId : void 0;
        const target = preferredSceneId ?? codeTarget ?? queryIdTarget ?? queryCodeTarget ?? selectedSceneId.value;
        const exists = scenes.value.some((item) => String(item.sceneId) === String(target));
        const previousSceneId = selectedSceneId.value;
        selectedSceneId.value = exists ? target : scenes.value[0]?.sceneId;
        if (!selectedSceneId.value) {
          clearSceneContext();
        } else if (String(previousSceneId) === String(selectedSceneId.value)) {
          await loadSceneContext();
        }
      } catch (error) {
        if (requestId === sceneRequestId) {
          ElMessage.error(errorMessage(error, "场景列表加载失败"));
        }
      } finally {
        if (requestId === sceneRequestId) loading.scenes = false;
      }
    }
    function clearSceneContext() {
      matrixRequestId++;
      rulesRequestId++;
      fees.value = [];
      variables.value = [];
      feeVariableContracts.value = [];
      variableOptionMap.value = {};
      variableOptionLoading.value = {};
      variableOptionRequestIds.value = {};
      variableGroups.value = [];
      rules.value = [];
      versions.value = [];
      formulaOptions.value = [];
      formulaVersions.value = [];
      formulaVersionFormula.value = {};
      selectedFeeId.value = void 0;
      trialFeeIds.value = [];
      integrationExampleScope.value = "scene";
      feeGovernance.value = {};
      variableOptionPageMap.value = {};
      matrixRows.value = [];
      matrixSourceRules.value = [];
      matrixDeletedRuleIds.value = [];
      matrixBaseline.value = "[]";
      ruleFingerprint.value = "";
    }
    async function loadSceneContext(preferredFeeId, preferredFeeCode) {
      const sceneId = selectedSceneId.value;
      if (!sceneId) {
        clearSceneContext();
        return;
      }
      const requestId = ++contextRequestId;
      loading.context = true;
      try {
        const [feeRows, variableRows, groups, versionRows, formulas] = await Promise.all([
          loadAllPages((params) => getApi().listFees(sceneId, params)),
          loadAllPages((params) => getApi().listVariables(sceneId, params)),
          getApi().listVariableGroups(sceneId),
          loadAllPages((params) => getApi().listVersions(sceneId, params)),
          getApi().listFormulaOptions(sceneId)
        ]);
        if (requestId !== contextRequestId || String(sceneId) !== String(selectedSceneId.value)) return;
        fees.value = feeRows;
        variables.value = variableRows;
        variableGroups.value = groups;
        versions.value = versionRows;
        formulaOptions.value = formulas;
        const dynamicDictTypes = Array.from(new Set(
          variableRows.map((item) => String(item.dictType || "").trim()).filter((item) => item && !dictionaryOptions.value[item])
        ));
        if (dynamicDictTypes.length) {
          const dynamicDictionaries = await getApi().listDictionaries(dynamicDictTypes);
          if (requestId !== contextRequestId || String(sceneId) !== String(selectedSceneId.value)) return;
          dictionaryOptions.value = { ...dictionaryOptions.value, ...dynamicDictionaries };
        }
        const query = new URLSearchParams(window.location.search);
        const queryFeeCode = query.get("feeCode");
        const queryFeeId = query.get("feeId");
        const requestedFeeCode = preferredFeeCode || queryFeeCode;
        const codeTarget = requestedFeeCode ? fees.value.find((item) => String(item.feeCode) === String(requestedFeeCode))?.feeId : void 0;
        const targetFeeId = preferredFeeId ?? queryFeeId ?? codeTarget ?? selectedFeeId.value;
        const feeExists = fees.value.some((item) => String(item.feeId) === String(targetFeeId));
        const previousFeeId = selectedFeeId.value;
        selectedFeeId.value = feeExists ? targetFeeId : fees.value[0]?.feeId;
        if (!selectedFeeId.value) {
          rules.value = [];
          feeGovernance.value = {};
        } else if (String(previousFeeId) === String(selectedFeeId.value)) {
          await loadRules();
        }
      } catch (error) {
        if (requestId === contextRequestId) {
          ElMessage.error(errorMessage(error, "场景配置加载失败"));
        }
      } finally {
        if (requestId === contextRequestId) loading.context = false;
      }
    }
    async function loadRules() {
      if (!selectedSceneId.value || !selectedFeeId.value) {
        rules.value = [];
        feeGovernance.value = {};
        matrixSourceRules.value = [];
        matrixRows.value = [];
        matrixDeletedRuleIds.value = [];
        matrixBaseline.value = "[]";
        ruleFingerprint.value = "";
        return true;
      }
      const sceneId = selectedSceneId.value;
      const feeId = selectedFeeId.value;
      const requestId = ++rulesRequestId;
      loading.rules = true;
      try {
        const feeVariableRequest = getApi().listFeeVariables?.(feeId) || Promise.resolve([]);
        const [batch, governance, contracts] = await Promise.all([
          getApi().getRulesBatch ? getApi().getRulesBatch(sceneId, feeId) : loadAllPages((params) => getApi().listRules(sceneId, feeId, params)).then((rows) => ({ rules: rows, fingerprint: "" })),
          getApi().getFeeGovernance(feeId),
          feeVariableRequest
        ]);
        if (requestId !== rulesRequestId || String(feeId) !== String(selectedFeeId.value) || String(sceneId) !== String(selectedSceneId.value)) return false;
        rules.value = batch.rules || [];
        ruleFingerprint.value = batch.fingerprint || "";
        feeGovernance.value = governance;
        feeVariableContracts.value = Array.isArray(contracts) && contracts.length ? contracts : Array.isArray(governance?.variableContracts) ? governance.variableContracts : [];
        await openRateMatrix();
        return true;
      } catch (error) {
        if (requestId === rulesRequestId) {
          ElMessage.error(errorMessage(error, "费率规则加载失败"));
        }
        return false;
      } finally {
        if (requestId === rulesRequestId) loading.rules = false;
      }
    }
    async function mayDiscardPricing() {
      if (pricingBusy.value) {
        ElMessage.info("当前计价配置正在保存或试算，请完成后再操作");
        return false;
      }
      if (!pricingDirty.value) return true;
      const confirmed = await confirmAction("当前费目有未保存的计价修改，是否放弃这些修改？", "未保存的计价修改", {
        confirmButtonText: "放弃修改",
        cancelButtonText: "继续编辑"
      });
      if (confirmed) {
        matrixRows.value = JSON.parse(matrixBaseline.value);
        matrixDeletedRuleIds.value = [];
        feeFormulaEditor.value?.discardChanges();
      }
      return confirmed;
    }
    async function selectScene(scene) {
      if (String(scene.sceneId) === String(selectedSceneId.value) || !await mayDiscardPricing()) return;
      selectedSceneId.value = scene.sceneId;
      clearSceneContext();
    }
    async function selectFee(fee) {
      if (String(fee.feeId) === String(selectedFeeId.value) || !await mayDiscardPricing()) return;
      matrixRequestId++;
      matrixRows.value = [];
      matrixSourceRules.value = [];
      matrixDeletedRuleIds.value = [];
      matrixBaseline.value = "[]";
      ruleFingerprint.value = "";
      selectedFeeId.value = fee.feeId;
      trialFeeIds.value = [fee.feeId];
      integrationExampleScope.value = "fee";
    }
    watch(selectedSceneId, () => {
      clearSceneContext();
      logQuery.pageNum = 1;
      void loadSceneContext();
      if (bottomTab.value === "logs") void loadBillingLogs();
    });
    watch(selectedFeeId, () => void loadRules());
    const sceneDialogVisible = ref(false);
    const sceneFormRef = ref();
    const sceneForm = reactive({});
    const sceneRules = {
      sceneCode: [{ required: true, message: "请输入场景编码", trigger: "blur" }],
      sceneName: [{ required: true, message: "请输入场景名称", trigger: "blur" }],
      businessDomain: [{ required: true, message: "请输入业务域", trigger: "blur" }],
      sceneType: [{ required: true, message: "请选择场景类型", trigger: "change" }]
    };
    function resetObject(target, value) {
      Object.keys(target).forEach((key) => del(target, key));
      Object.keys(value).forEach((key) => set(target, key, value[key]));
    }
    async function openSceneDialog(scene) {
      if (!await mayDiscardPricing()) return;
      resetObject(sceneForm, {
        sceneId: scene?.sceneId,
        sceneCode: scene?.sceneCode || "",
        sceneName: scene?.sceneName || "",
        businessDomain: scene?.businessDomain || "",
        orgCode: scene?.orgCode || "",
        sceneType: scene?.sceneType || "CONTRACT",
        defaultObjectDimension: scene?.defaultObjectDimension || "",
        status: scene ? scene.status ?? "0" : "0",
        remark: scene?.remark || ""
      });
      sceneDialogVisible.value = true;
      if (!scene?.sceneId) return;
      loading.detail = true;
      try {
        const detail = await getApi().getScene(scene.sceneId);
        resetObject(sceneForm, { ...sceneForm, ...detail });
      } catch (error) {
        ElMessage.error(errorMessage(error, "场景详情加载失败"));
      } finally {
        loading.detail = false;
      }
    }
    async function saveScene() {
      if (!await sceneFormRef.value?.validate().catch(() => false)) return;
      loading.saving = true;
      try {
        const sceneId = sceneForm.sceneId;
        const sceneCode = String(sceneForm.sceneCode || "");
        if (sceneId) await getApi().updateScene({ ...sceneForm });
        else await getApi().createScene({ ...sceneForm });
        ElMessage.success("场景已保存");
        sceneDialogVisible.value = false;
        await loadScenes(sceneId, sceneCode);
        await loadSceneContext();
      } catch (error) {
        ElMessage.error(errorMessage(error, "场景保存失败"));
      } finally {
        loading.saving = false;
      }
    }
    async function deleteScene(scene) {
      if (!await mayDiscardPricing()) return;
      const confirmed = await confirmGovernedDelete(
        `场景“${scene.sceneName || scene.sceneCode}”`,
        getApi().getSceneGovernance ? () => getApi().getSceneGovernance(scene.sceneId) : void 0
      );
      if (!confirmed) return;
      try {
        await getApi().deleteScenes([scene.sceneId]);
        ElMessage.success("场景已删除");
        await loadScenes();
      } catch (error) {
        ElMessage.error(errorMessage(error, "场景删除失败"));
      }
    }
    const feeDialogVisible = ref(false);
    const feeFormRef = ref();
    const feeForm = reactive({});
    const feeRules = {
      feeCode: [{ required: true, message: "请输入费目编码", trigger: "blur" }],
      feeName: [{ required: true, message: "请输入费目名称", trigger: "blur" }]
    };
    const feeVariableDialogVisible = ref(false);
    const feeVariableDialogLoading = ref(false);
    const feeVariableDraft = ref([]);
    const feeVariableKeyword = ref("");
    const feeVariableAvailableSelection = ref([]);
    const feeVariableConfiguredSelection = ref([]);
    const feeVariableAvailable = computed(() => {
      const selectedIds = new Set(
        feeVariableDraft.value.map((item) => String(item.variableId)).filter(Boolean)
      );
      const keyword = feeVariableKeyword.value.trim().toLowerCase();
      return variables.value.filter((item) => {
        if (selectedIds.has(String(item.variableId))) return false;
        if (!keyword) return true;
        return [item.variableCode, item.variableName, item.groupName].filter(Boolean).some((value) => String(value).toLowerCase().includes(keyword));
      });
    });
    const feeVariableConfiguredRows = computed(() => feeVariableDraft.value);
    function mergeFeeVariableContracts(contracts) {
      const merged = /* @__PURE__ */ new Map();
      contracts.slice().sort((left, right) => Number(left.sortNo || 0) - Number(right.sortNo || 0)).forEach((item) => {
        const variableId = item.variableId == null ? "" : String(item.variableId);
        const variableCode = String(item.variableCode || "").trim();
        const key = variableId || variableCode;
        if (!key) return;
        const existing = merged.get(key);
        if (!existing || String(existing.sourceType || "") === "RULE_DERIVED") {
          merged.set(key, { ...item });
        }
      });
      return Array.from(merged.values());
    }
    function isNumericVariable(variable) {
      return NUMERIC_DATA_TYPES.has(String(variable?.dataType || variable?.variableType || "").toUpperCase());
    }
    async function openFeeDialog(fee) {
      if (!await mayDiscardPricing()) return;
      if (!selectedSceneId.value) return;
      resetObject(feeForm, {
        feeId: fee?.feeId,
        sceneId: selectedSceneId.value,
        feeCode: fee?.feeCode || "",
        feeName: fee?.feeName || "",
        feeCategory: fee?.feeCategory || "",
        unitCode: fee?.unitCode || "",
        factorSummary: fee?.factorSummary || "",
        scopeDescription: fee?.scopeDescription || "",
        objectDimension: fee?.objectDimension || "",
        sortNo: Number(fee?.sortNo ?? 10),
        status: fee?.status ?? "0",
        remark: fee?.remark || ""
      });
      feeDialogVisible.value = true;
      if (!fee?.feeId) return;
      loading.detail = true;
      try {
        const detail = await getApi().getFee(fee.feeId);
        resetObject(feeForm, { ...feeForm, ...detail, sceneId: selectedSceneId.value });
      } catch (error) {
        ElMessage.error(errorMessage(error, "费目详情加载失败"));
      } finally {
        loading.detail = false;
      }
    }
    async function saveFee() {
      if (!await feeFormRef.value?.validate().catch(() => false)) return;
      loading.saving = true;
      try {
        const feeId = feeForm.feeId;
        const feeCode = String(feeForm.feeCode || "");
        if (feeId) await getApi().updateFee({ ...feeForm });
        else await getApi().createFee({ ...feeForm });
        ElMessage.success("费目已保存");
        feeDialogVisible.value = false;
        await loadSceneContext(feeId, feeCode);
      } catch (error) {
        ElMessage.error(errorMessage(error, "费目保存失败"));
      } finally {
        loading.saving = false;
      }
    }
    async function deleteFee(fee) {
      if (!await mayDiscardPricing()) return;
      const confirmed = await confirmGovernedDelete(
        `费目“${fee.feeName || fee.feeCode}”`,
        () => getApi().getFeeGovernance(fee.feeId)
      );
      if (!confirmed) return;
      try {
        await getApi().deleteFees([fee.feeId]);
        ElMessage.success("费目已删除");
        await loadSceneContext();
      } catch (error) {
        ElMessage.error(errorMessage(error, "费目删除失败"));
      }
    }
    function optionSourceText(sourceType, dictType) {
      const normalized = String(sourceType || (dictType ? "PLATFORM_DICT" : "NONE")).toUpperCase();
      const labels = {
        NONE: "手工/上下文",
        PLATFORM_DICT: "轻量平台字典",
        BUSINESS_DICT: "业务系统字典",
        BUSINESS_MASTER: "业务主数据"
      };
      return labels[normalized] || normalized;
    }
    function onAvailableFeeVariableSelection(rows) {
      feeVariableAvailableSelection.value = rows.map((item) => item.variableId);
    }
    function onConfiguredFeeVariableSelection(rows) {
      feeVariableConfiguredSelection.value = rows.filter((item) => String(item.sourceType || "") !== "RULE_DERIVED").map((item) => item.variableId);
    }
    function addFeeVariables() {
      const selectedIds = new Set(feeVariableAvailableSelection.value.map(String));
      const candidates = feeVariableAvailable.value.filter((item) => selectedIds.has(String(item.variableId)));
      if (!candidates.length) return;
      const nextSort = feeVariableDraft.value.reduce((max, item) => Math.max(max, Number(item.sortNo || 0)), 0);
      candidates.forEach((item, index) => {
        feeVariableDraft.value.push({
          variableId: item.variableId,
          variableCode: item.variableCode,
          variableName: item.variableName,
          variableType: item.variableType,
          variableSourceType: item.sourceType,
          dataType: item.dataType,
          variableStatus: item.status,
          relationType: "OPTIONAL",
          sourceType: "MANUAL_REQUIRED",
          sourceCode: "FEE_ELEMENT_CONFIG",
          sortNo: nextSort + (index + 1) * 10,
          remark: ""
        });
      });
      feeVariableAvailableSelection.value = [];
    }
    function removeFeeVariables() {
      const selectedIds = new Set(feeVariableConfiguredSelection.value.map(String));
      const derived = feeVariableDraft.value.filter(
        (item) => selectedIds.has(String(item.variableId)) && String(item.sourceType || "") === "RULE_DERIVED"
      );
      if (derived.length) {
        ElMessage.warning("规则自动引用的要素不能在这里移除，请先修改或删除对应规则");
      }
      feeVariableDraft.value = feeVariableDraft.value.filter(
        (item) => !selectedIds.has(String(item.variableId)) || String(item.sourceType || "") === "RULE_DERIVED"
      );
      feeVariableConfiguredSelection.value = [];
    }
    function moveFeeVariable(index, offset) {
      const targetIndex = index + offset;
      if (targetIndex < 0 || targetIndex >= feeVariableDraft.value.length) return;
      const current = feeVariableDraft.value.splice(index, 1)[0];
      feeVariableDraft.value.splice(targetIndex, 0, current);
      feeVariableDraft.value.forEach((item, itemIndex) => {
        if (String(item.sourceType || "") !== "RULE_DERIVED") item.sortNo = (itemIndex + 1) * 10;
      });
    }
    async function openFeeVariableDialog(fee = selectedFee.value || {}) {
      if (!await mayDiscardPricing()) return;
      if (!fee.feeId || !selectedSceneId.value) return;
      if (!getApi().listFeeVariables || !getApi().replaceFeeVariables) {
        ElMessage.error("当前 CostLiteApi 未提供费目要素配置接口，请更新前端适配器");
        return;
      }
      feeVariableDialogLoading.value = true;
      feeVariableKeyword.value = "";
      feeVariableAvailableSelection.value = [];
      feeVariableConfiguredSelection.value = [];
      try {
        const contracts = await getApi().listFeeVariables(fee.feeId);
        feeVariableDraft.value = mergeFeeVariableContracts(Array.isArray(contracts) ? contracts : []).map((item, index) => ({
          ...item,
          sortNo: Number(item.sortNo ?? (index + 1) * 10),
          relationType: item.relationType || "OPTIONAL"
        }));
        feeVariableDialogVisible.value = true;
      } catch (error) {
        ElMessage.error(errorMessage(error, "费目要素加载失败"));
      } finally {
        feeVariableDialogLoading.value = false;
      }
    }
    async function saveFeeVariables() {
      if (!selectedFeeId.value || !getApi().replaceFeeVariables) return;
      const usedCodes = /* @__PURE__ */ new Set();
      rules.value.forEach((rule) => {
        if (rule.quantityVariableCode) usedCodes.add(String(rule.quantityVariableCode));
        (Array.isArray(rule.conditions) ? rule.conditions : []).forEach((condition) => {
          if (condition.variableCode) usedCodes.add(String(condition.variableCode));
        });
      });
      const removedUsed = feeVariableContracts.value.filter((item) => String(item.sourceType || "") !== "RULE_DERIVED").filter((item) => !feeVariableDraft.value.some((draft) => String(draft.variableId) === String(item.variableId))).map((item) => item.variableCode).filter((code) => code && usedCodes.has(String(code)));
      if (removedUsed.length) {
        const confirmed = await confirmAction(
          `以下要素仍被现有规则引用：${removedUsed.join("、")}。保存后规则自动关系会保留，建议先调整规则。是否继续？`,
          "规则仍在引用要素",
          { confirmButtonText: "继续保存", cancelButtonText: "取消" }
        );
        if (!confirmed) return;
      }
      feeVariableDialogLoading.value = true;
      try {
        const payload = feeVariableDraft.value.filter((item) => String(item.sourceType || "") !== "RULE_DERIVED").map((item, index) => ({
          variableId: item.variableId,
          relationType: item.relationType || "OPTIONAL",
          sortNo: Number(item.sortNo ?? (index + 1) * 10),
          remark: item.remark || ""
        }));
        await getApi().replaceFeeVariables(selectedFeeId.value, payload);
        ElMessage.success("费目要素配置已保存");
        feeVariableDialogVisible.value = false;
        await loadRules();
      } catch (error) {
        ElMessage.error(errorMessage(error, "费目要素保存失败"));
      } finally {
        feeVariableDialogLoading.value = false;
      }
    }
    async function disableFee(fee) {
      const confirmed = await confirmAction(
        `确认停用费目“${fee.feeName || fee.feeCode}”？停用后将不再参与新的计费。`,
        "停用费目",
        { confirmButtonText: "确认停用", cancelButtonText: "取消" }
      );
      if (!confirmed) return;
      try {
        if (getApi().disableFees) await getApi().disableFees([fee.feeId]);
        else await getApi().updateFee({ ...fee, status: "1" });
        ElMessage.success("费目已停用");
        await loadSceneContext(fee.feeId);
      } catch (error) {
        ElMessage.error(errorMessage(error, "费目停用失败"));
      }
    }
    const variableDialogVisible = ref(false);
    const variableFormRef = ref();
    const variableForm = reactive({});
    const elementValueTypeOptions = [
      { value: "TEXT", label: "文本" },
      { value: "NUMBER", label: "数值" },
      { value: "BOOLEAN", label: "布尔" },
      { value: "DATE", label: "日期" },
      { value: "DATETIME", label: "日期时间" },
      { value: "TIME_OF_DAY", label: "每日时刻" },
      { value: "DICTIONARY", label: "字典" },
      { value: "BUSINESS_MASTER", label: "业务主数据" }
    ];
    const businessMasterOptionCatalogs = computed(() => variableOptionCatalogs.value.filter((item) => String(item.optionSourceType || "").toUpperCase() === "BUSINESS_MASTER"));
    const formulaVariableOptions = computed(() => variables.value.filter((item) => !variableForm.variableCode || String(item.variableCode) !== String(variableForm.variableCode)));
    const formulaVariableCodes = computed(() => formulaVariableOptions.value.map((item) => String(item.variableCode || "")).filter(Boolean));
    const formulaVariableValidation = computed(() => validateCostExpression({
      expression: variableForm.formulaExpr,
      namespaceScope: "V,C,I,F,T",
      variableCodes: formulaVariableCodes.value,
      feeCodes: allFeeCodes.value,
      validateVariableRefs: Boolean(selectedSceneId.value),
      validateFeeRefs: Boolean(selectedSceneId.value)
    }));
    const variableRules = {
      variableCode: [{ required: true, message: "请输入要素编码", trigger: "blur" }],
      variableName: [{ required: true, message: "请输入要素名称", trigger: "blur" }],
      elementValueType: [{ required: true, message: "请选择要素类型", trigger: "change" }]
    };
    function elementValueType(variable = {}) {
      const optionSource = normalizedOptionSourceType(variable);
      if (optionSource === "BUSINESS_MASTER") return "BUSINESS_MASTER";
      if (["PLATFORM_DICT", "BUSINESS_DICT"].includes(optionSource)) return "DICTIONARY";
      const dataType = String(variable?.dataType || variable?.variableType || "").trim().toUpperCase();
      if (NUMERIC_DATA_TYPES.has(dataType)) return "NUMBER";
      if (["BOOLEAN", "BOOL"].includes(dataType)) return "BOOLEAN";
      if (["DATETIME", "DATE_TIME", "TIMESTAMP", "LOCALDATETIME"].includes(dataType)) return "DATETIME";
      if (["TIME", "TIME_OF_DAY", "LOCALTIME"].includes(dataType)) return "TIME_OF_DAY";
      if (["DATE", "LOCALDATE", "YEAR_MONTH", "MONTH"].includes(dataType)) return "DATE";
      if (dataType === "JSON") return "";
      return "TEXT";
    }
    function handleElementValueTypeChange(value) {
      const type = String(value || "TEXT").toUpperCase();
      variableForm.elementValueType = type;
      if (type === "DICTIONARY") {
        const current = String(variableForm.dictionarySource || variableForm.optionSourceType || "").toUpperCase();
        const source = ["PLATFORM_DICT", "BUSINESS_DICT"].includes(current) ? current : "BUSINESS_DICT";
        variableForm.dictionarySource = source;
        variableForm.optionSourceType = source;
        variableForm.variableType = "DICT";
        variableForm.dataType = "STRING";
        variableForm.sourceType = source === "PLATFORM_DICT" ? "DICT" : "INPUT";
        if (source === "PLATFORM_DICT") {
          variableForm.optionSourceCode = variableForm.optionSourceCode || variableForm.dictType || "";
          variableForm.dictType = variableForm.dictType || variableForm.optionSourceCode || "";
        } else {
          variableForm.dictType = "";
        }
        return;
      }
      if (type === "BUSINESS_MASTER") {
        variableForm.variableType = "DICT";
        variableForm.dataType = "STRING";
        variableForm.sourceType = "INPUT";
        variableForm.optionSourceType = "BUSINESS_MASTER";
        variableForm.optionSourceCode = variableForm.optionSourceCode || "";
        variableForm.dictType = "";
        return;
      }
      const valueTypes = {
        TEXT: { variableType: "TEXT", dataType: "STRING" },
        NUMBER: { variableType: "NUMBER", dataType: "NUMBER" },
        BOOLEAN: { variableType: "BOOLEAN", dataType: "BOOLEAN" },
        DATE: { variableType: "DATE", dataType: "DATE" },
        DATETIME: { variableType: "DATE", dataType: "DATETIME" },
        TIME_OF_DAY: { variableType: "DATE", dataType: "TIME_OF_DAY" }
      };
      const mapped = valueTypes[type] || valueTypes.TEXT;
      variableForm.variableType = mapped.variableType;
      variableForm.dataType = mapped.dataType;
      variableForm.sourceType = "INPUT";
      variableForm.optionSourceType = "NONE";
      variableForm.optionSourceCode = "";
      variableForm.dictType = "";
    }
    function handleDictionarySourceChange(value) {
      const source = String(value || "BUSINESS_DICT").toUpperCase();
      variableForm.dictionarySource = source;
      variableForm.optionSourceType = source;
      variableForm.variableType = "DICT";
      variableForm.dataType = "STRING";
      variableForm.sourceType = source === "PLATFORM_DICT" ? "DICT" : "INPUT";
      if (source === "PLATFORM_DICT") {
        variableForm.dictType = variableForm.dictType || variableForm.optionSourceCode || "";
        variableForm.optionSourceCode = variableForm.optionSourceCode || variableForm.dictType || "";
      } else {
        variableForm.dictType = "";
      }
    }
    async function previewOptionCatalog(code, optionSourceType) {
      const catalogCode = String(code || "").trim();
      if (!catalogCode || !getApi().previewOptionCatalog) return;
      optionCatalogTesting.value = { ...optionCatalogTesting.value, [catalogCode]: true };
      try {
        const page = await getApi().previewOptionCatalog(catalogCode, { optionSourceType, pageNum: 1, pageSize: 10 });
        const sample = page.rows?.[0]?.label;
        ElMessage.success(`目录已连通，返回 ${page.rows?.length || 0} 条${sample ? `，示例：${sample}` : ""}`);
      } catch (error) {
        ElMessage.error(errorMessage(error, `目录 ${catalogCode} 连接失败`));
      } finally {
        optionCatalogTesting.value = { ...optionCatalogTesting.value, [catalogCode]: false };
      }
    }
    const dictionaryCode = computed({
      get: () => String(variableForm.dictionarySource === "PLATFORM_DICT" ? variableForm.dictType || variableForm.optionSourceCode || "" : variableForm.optionSourceCode || ""),
      set: (value) => {
        variableForm.optionSourceCode = value;
        if (variableForm.dictionarySource === "PLATFORM_DICT") variableForm.dictType = value;
      }
    });
    function variablePayload() {
      const payload = { ...variableForm };
      delete payload.elementValueType;
      delete payload.dictionarySource;
      return payload;
    }
    async function openVariableDialog(variable) {
      if (!await mayDiscardPricing()) return;
      if (!selectedSceneId.value) return;
      const optionSourceType = String(
        variable?.optionSourceType || (variable?.dictType ? "PLATFORM_DICT" : "NONE")
      ).toUpperCase();
      resetObject(variableForm, {
        variableId: variable?.variableId,
        sceneId: selectedSceneId.value,
        groupId: variable?.groupId,
        variableCode: variable?.variableCode || "",
        variableName: variable?.variableName || "",
        elementValueType: elementValueType(variable || {}),
        dictionarySource: ["PLATFORM_DICT", "BUSINESS_DICT"].includes(String(variable?.optionSourceType || "").toUpperCase()) ? String(variable?.optionSourceType).toUpperCase() : "BUSINESS_DICT",
        variableType: variable?.variableType || (["PLATFORM_DICT", "BUSINESS_DICT"].includes(optionSourceType) ? "DICT" : "TEXT"),
        sourceType: variable?.sourceType || "INPUT",
        sourceSystem: variable?.sourceSystem || "",
        dictType: variable?.dictType || "",
        optionSourceType: variable?.optionSourceType || (variable?.dictType ? "PLATFORM_DICT" : "NONE"),
        optionSourceCode: variable?.optionSourceCode || variable?.dictType || "",
        optionConfigJson: variable?.optionConfigJson || "",
        dataPath: variable?.dataPath || "",
        remoteApi: variable?.remoteApi || "",
        requestMethod: variable?.requestMethod || "GET",
        contentType: variable?.contentType || "application/json",
        queryConfigJson: variable?.queryConfigJson || "",
        requestHeadersJson: variable?.requestHeadersJson || "",
        bodyTemplateJson: variable?.bodyTemplateJson || "",
        authType: variable?.authType || "NONE",
        authConfigJson: variable?.authConfigJson || "",
        responseConfigJson: variable?.responseConfigJson || "",
        mappingConfigJson: variable?.mappingConfigJson || "",
        pageConfigJson: variable?.pageConfigJson || "",
        adapterType: variable?.adapterType || "STANDARD",
        adapterConfigJson: variable?.adapterConfigJson || "",
        syncMode: variable?.syncMode || "REALTIME",
        cachePolicy: variable?.cachePolicy || "MANUAL_REFRESH",
        fallbackPolicy: variable?.fallbackPolicy || "FAIL_FAST",
        dataType: variable?.dataType || "STRING",
        defaultValue: variable?.defaultValue || "",
        precisionScale: Number(variable?.precisionScale ?? 2),
        formulaCode: variable?.formulaCode || "",
        formulaExpr: variable?.formulaExpr || "",
        sortNo: Number(variable?.sortNo ?? 10),
        status: variable?.status ?? "0",
        remark: variable?.remark || ""
      });
      variableDialogVisible.value = true;
      if (!variable?.variableId) return;
      loading.detail = true;
      try {
        const detail = await getApi().getVariable(variable.variableId);
        resetObject(variableForm, { ...variableForm, ...detail, sceneId: selectedSceneId.value });
        variableForm.elementValueType = elementValueType(detail);
        variableForm.dictionarySource = ["PLATFORM_DICT", "BUSINESS_DICT"].includes(String(detail?.optionSourceType || "").toUpperCase()) ? String(detail.optionSourceType).toUpperCase() : "BUSINESS_DICT";
        if (["PLATFORM_DICT", "BUSINESS_DICT"].includes(String(variableForm.optionSourceType || "").toUpperCase())) {
          variableForm.variableType = "DICT";
        }
      } catch (error) {
        ElMessage.error(errorMessage(error, "要素详情加载失败"));
      } finally {
        loading.detail = false;
      }
    }
    function handleOptionSourceTypeChange(optionSourceType) {
      const normalized = String(optionSourceType || "NONE").toUpperCase();
      if (normalized === "PLATFORM_DICT") {
        variableForm.sourceType = "DICT";
        variableForm.variableType = "DICT";
        variableForm.optionSourceCode = variableForm.optionSourceCode || variableForm.dictType || "";
        return;
      }
      if (normalized === "BUSINESS_DICT") {
        variableForm.sourceType = "INPUT";
        variableForm.variableType = "DICT";
        variableForm.dictType = "";
        return;
      }
      if (normalized === "BUSINESS_MASTER") {
        if (String(variableForm.sourceType || "").toUpperCase() === "DICT") {
          variableForm.sourceType = "INPUT";
          if (variableForm.variableType === "DICT") variableForm.variableType = "TEXT";
        }
        variableForm.dictType = "";
      }
    }
    async function saveVariable() {
      if (!await variableFormRef.value?.validate().catch(() => false)) return;
      if (variableForm.elementValueType === "DICTIONARY" && !String(dictionaryCode.value || "").trim()) {
        ElMessage.warning("请选择字典来源并填写字典编码");
        return;
      }
      if (variableForm.elementValueType === "BUSINESS_MASTER" && !String(variableForm.optionSourceCode || "").trim()) {
        ElMessage.warning("请选择业务主数据目录");
        return;
      }
      if (variableForm.elementValueType === "BUSINESS_MASTER" && !businessMasterOptionCatalogs.value.some((item) => item.code === variableForm.optionSourceCode)) {
        ElMessage.warning("所选主数据目录不可用，请联系开发人员");
        return;
      }
      if (["FORMULA"].includes(String(variableForm.sourceType || variableForm.variableType || "").toUpperCase()) && !formulaVariableValidation.value.valid) {
        ElMessage.warning(formulaVariableValidation.value.issues[0]?.message || "请检查公式要素表达式");
        return;
      }
      loading.saving = true;
      try {
        const payload = variablePayload();
        if (variableForm.variableId) await getApi().updateVariable(payload);
        else await getApi().createVariable(payload);
        ElMessage.success("要素已保存");
        variableDialogVisible.value = false;
        await loadSceneContext();
      } catch (error) {
        ElMessage.error(errorMessage(error, "要素保存失败"));
      } finally {
        loading.saving = false;
      }
    }
    async function deleteVariable(variable) {
      if (!await mayDiscardPricing()) return;
      const confirmed = await confirmGovernedDelete(
        `要素“${variable.variableName || variable.variableCode}”`,
        getApi().getVariableGovernance ? () => getApi().getVariableGovernance(variable.variableId) : void 0
      );
      if (!confirmed) return;
      try {
        await getApi().deleteVariables([variable.variableId]);
        ElMessage.success("要素已删除");
        await loadSceneContext();
      } catch (error) {
        ElMessage.error(errorMessage(error, "要素删除失败"));
      }
    }
    const groupDialogVisible = ref(false);
    const groupEditorVisible = ref(false);
    const groupFormRef = ref();
    const groupForm = reactive({});
    const groupRules = {
      groupCode: [{ required: true, message: "请输入分组编码", trigger: "blur" }],
      groupName: [{ required: true, message: "请输入分组名称", trigger: "blur" }]
    };
    function openGroupEditor(group) {
      resetObject(groupForm, {
        groupId: group?.groupId,
        sceneId: selectedSceneId.value,
        groupCode: group?.groupCode || "",
        groupName: group?.groupName || "",
        sortNo: Number(group?.sortNo ?? 10),
        status: group?.status ?? "0",
        remark: group?.remark || ""
      });
      groupEditorVisible.value = true;
    }
    async function saveVariableGroup() {
      if (!await groupFormRef.value?.validate().catch(() => false)) return;
      loading.saving = true;
      try {
        if (groupForm.groupId) await getApi().updateVariableGroup({ ...groupForm });
        else await getApi().createVariableGroup({ ...groupForm });
        ElMessage.success("要素分组已保存");
        groupEditorVisible.value = false;
        variableGroups.value = await getApi().listVariableGroups(selectedSceneId.value);
      } catch (error) {
        ElMessage.error(errorMessage(error, "要素分组保存失败"));
      } finally {
        loading.saving = false;
      }
    }
    async function deleteVariableGroup(group) {
      const confirmed = await confirmAction(
        `确认删除分组“${group.groupName || group.groupCode}”？分组内仍有要素时，服务端会阻止删除。`,
        "删除分组",
        { confirmButtonText: "确认删除", cancelButtonText: "取消" }
      );
      if (!confirmed) return;
      try {
        await getApi().deleteVariableGroups([group.groupId]);
        variableGroups.value = await getApi().listVariableGroups(selectedSceneId.value);
        ElMessage.success("要素分组已删除");
      } catch (error) {
        ElMessage.error(errorMessage(error, "要素分组删除失败"));
      }
    }
    const ruleDialogVisible = ref(false);
    const ruleFormRef = ref();
    const ruleForm = reactive({});
    const rulePreviewInputJson = ref("{}");
    const matrixRows = ref([]);
    const matrixSourceRules = ref([]);
    const matrixSaving = ref(false);
    const matrixOptionState = computed(() => {
      const state = {};
      feeVariableOptions.value.forEach((variable) => {
        const code = String(variable.variableCode || "").trim();
        if (!code) return;
        const source = normalizedOptionSourceType(variable);
        if (source === "PLATFORM_DICT") {
          const rawOptions = dictionaryOptions.value[String(variable.dictType || "")];
          const options = Array.isArray(rawOptions) ? rawOptions : [];
          state[code] = {
            options,
            total: options.length,
            hasMore: false,
            hasPageMetadata: true,
            // An absent or empty snapshot is not authoritative enough to expose
            // a platform dictionary column or to accept stale codes.
            hasOptionSnapshot: Array.isArray(rawOptions) && rawOptions.length > 0
          };
          return;
        }
        if (source === "BUSINESS_DICT") {
          const options = variableOptionMap.value[code] || [];
          const page = variableOptionPageMap.value[code];
          state[code] = {
            options,
            total: page?.total ?? 0,
            hasMore: page ? Boolean(page.hasMore) || page.total > options.length || !page.hasPageMetadata : true,
            hasPageMetadata: Boolean(page?.hasPageMetadata),
            hasOptionSnapshot: Boolean(page?.hasOptionSnapshot)
          };
          return;
        }
        if (source === "BUSINESS_MASTER") {
          const options = variableOptionMap.value[code] || [];
          const page = variableOptionPageMap.value[code];
          state[code] = {
            options,
            total: page?.total ?? options.length,
            hasMore: page ? Boolean(page.hasMore) || page.total > options.length : true,
            hasPageMetadata: Boolean(page?.hasPageMetadata),
            hasOptionSnapshot: false
          };
        }
      });
      return state;
    });
    const matrixColumns = computed(() => matrixColumnsFromVariables(feeVariableOptions.value, matrixOptionState.value).map((column) => ({
      ...column,
      optionsLoading: Boolean(variableOptionLoading.value[column.variableCode])
    })));
    const matrixAdvancedRules = computed(() => matrixSourceRules.value.filter(
      (rule) => String(rule.ruleType || "").toUpperCase() !== "FORMULA" && !isMatrixCompatibleRule(rule, matrixColumns.value)
    ));
    const directFormulaRules = computed(() => matrixSourceRules.value.filter(
      (rule) => String(rule.ruleType || "").toUpperCase() === "FORMULA"
    ));
    const matrixPricingRules = computed(() => matrixSourceRules.value.filter(
      (rule) => String(rule.ruleType || "").toUpperCase() !== "FORMULA"
    ));
    const pricingPathConflict = computed(() => directFormulaRules.value.length > 0 && matrixPricingRules.value.length > 0);
    const matrixExcludedVariableCount = computed(() => Math.max(
      0,
      feeVariableOptions.value.length - matrixColumns.value.length
    ));
    const matrixExcludedVariableSummary = computed(() => feeVariableOptions.value.map((variable) => {
      const reason = matrixVariableExclusionReason(variable, matrixOptionState.value);
      return reason ? `${variable.variableName || variable.variableCode}：${reason}` : "";
    }).filter(Boolean).join("；"));
    const ruleRules = {
      ruleCode: [{ required: true, message: "请输入规则编码", trigger: "blur" }],
      ruleName: [{ required: true, message: "请输入规则名称", trigger: "blur" }],
      ruleType: [{ required: true, message: "请选择规则类型", trigger: "change" }]
    };
    const conditionGroups = computed(() => {
      const groups = /* @__PURE__ */ new Map();
      (ruleForm.conditions || []).forEach((condition, conditionIndex) => {
        const groupNo = Math.max(1, Number(condition.groupNo || 1));
        const items = groups.get(groupNo) || [];
        items.push({ condition, conditionIndex });
        groups.set(groupNo, items);
      });
      return Array.from(groups.entries()).sort(([left], [right]) => left - right).map(([groupNo, items]) => ({
        groupNo,
        items: items.sort((left, right) => Number(left.condition.sortNo || 0) - Number(right.condition.sortNo || 0))
      }));
    });
    const groupPricingRows = computed(() => {
      const prices = Array.isArray(ruleForm.pricingConfig?.groupPrices) ? ruleForm.pricingConfig.groupPrices : [];
      const priceMap = new Map(prices.map((item) => [Number(item.groupNo), item]));
      const valueKey = ruleForm.ruleType === "FIXED_RATE" ? "rateValue" : "amountValue";
      return conditionGroups.value.map((group) => ({
        groupNo: group.groupNo,
        conditionCount: group.items.length,
        value: priceMap.get(group.groupNo)?.[valueKey]
      }));
    });
    function newCondition(groupNo = 1) {
      const groupItems = (ruleForm.conditions || []).filter(
        (item) => Number(item.groupNo || 1) === Number(groupNo)
      );
      const sortNo = groupItems.length ? Math.max(...groupItems.map((item) => Number(item.sortNo || 0))) + 1 : 1;
      return {
        groupNo: Number(groupNo),
        sortNo,
        variableCode: "",
        displayName: "",
        operatorCode: "EQ",
        compareValue: "",
        status: "0"
      };
    }
    function newTier(index) {
      return {
        tierNo: index + 1,
        startValue: void 0,
        endValue: void 0,
        rateValue: void 0,
        intervalMode: "LEFT_CLOSED_RIGHT_OPEN",
        status: "0"
      };
    }
    async function openRuleDialog(rule) {
      if (!selectedSceneId.value || !selectedFeeId.value) return;
      if (!await mayDiscardPricing()) return;
      loading.detail = true;
      try {
        const detail = rule?.ruleId ? await getApi().getRule(rule.ruleId) : {};
        const source = Object.keys(detail).length ? detail : rule || {};
        resetObject(ruleForm, {
          ruleId: source.ruleId,
          sceneId: selectedSceneId.value,
          feeId: selectedFeeId.value,
          ruleCode: source.ruleCode || "",
          ruleName: source.ruleName || "",
          ruleType: source.ruleType || "FIXED_RATE",
          conditionLogic: source.pricingMode === "GROUPED" ? "OR" : source.conditionLogic || "AND",
          priority: Number(source.priority ?? 100),
          quantityVariableCode: source.quantityVariableCode || "",
          pricingMode: source.pricingMode || "TYPED",
          pricingConfig: {
            ...source.pricingConfig || {},
            rateValue: source.pricingConfig?.rateValue ?? source.pricingConfig?.unitPrice,
            amountValue: source.pricingConfig?.amountValue ?? source.pricingConfig?.amount
          },
          amountFormulaCode: source.amountFormulaCode || "",
          amountFormula: source.amountFormula || "",
          noteTemplate: source.noteTemplate || "",
          status: source.status ?? "0",
          sortNo: Number(source.sortNo ?? 10),
          remark: source.remark || "",
          conditions: Array.isArray(source.conditions) ? source.conditions.map((item, index) => ({
            ...item,
            groupNo: Math.max(1, Number(item.groupNo || 1)),
            sortNo: Number(item.sortNo ?? index + 1),
            status: item.status ?? "0"
          })) : [],
          tiers: Array.isArray(source.tiers) ? source.tiers.map((item, index) => ({
            ...item,
            tierNo: Number(item.tierNo ?? index + 1),
            status: item.status ?? "0"
          })) : []
        });
        rulePreviewInputJson.value = formatJsonValue(
          source.previewInputJson,
          buildRulePreviewInput(source)
        );
        ruleDialogVisible.value = true;
        if (ruleForm.pricingMode === "GROUPED") syncGroupedPricingConfig();
      } catch (error) {
        ElMessage.error(errorMessage(error, "规则详情加载失败"));
      } finally {
        loading.detail = false;
      }
    }
    function buildRulePreviewInput(source) {
      const input = {};
      const quantityCode = String(source.quantityVariableCode || "").trim();
      if (quantityCode) input[quantityCode] = 1;
      const conditions = Array.isArray(source.conditions) ? source.conditions : [];
      conditions.forEach((condition) => {
        const variableCode = String(condition.variableCode || "").trim();
        if (!variableCode || Object.prototype.hasOwnProperty.call(input, variableCode)) return;
        const operator = String(condition.operatorCode || "").toUpperCase();
        if (operator === "IS_NULL") {
          input[variableCode] = null;
          return;
        }
        if (operator === "IS_NOT_NULL") {
          input[variableCode] = "已填写";
          return;
        }
        const values = String(condition.compareValue ?? "").replace(/，/g, ",").split(",").map((item) => item.trim()).filter(Boolean);
        const rawValue = values[0] || "";
        const variable = variables.value.find((item) => String(item.variableCode) === variableCode);
        const dataType = String(variable?.dataType || variable?.variableType || "").toUpperCase();
        if (NUMERIC_DATA_TYPES.has(dataType)) {
          const numberValue = Number(rawValue);
          input[variableCode] = Number.isFinite(numberValue) ? numberValue : 1;
        } else if (["BOOLEAN", "BOOL"].includes(dataType)) {
          input[variableCode] = rawValue.toLowerCase() === "true";
        } else {
          input[variableCode] = rawValue || "SAMPLE";
        }
      });
      return JSON.stringify(input, null, 2);
    }
    function handleRuleTypeChange(ruleType) {
      if (!ruleForm.pricingConfig) ruleForm.pricingConfig = {};
      if (ruleType !== "FIXED_RATE") ruleForm.pricingConfig.rateValue = void 0;
      if (ruleType !== "FIXED_AMOUNT") ruleForm.pricingConfig.amountValue = void 0;
      if (ruleType !== "FIXED_RATE" && ruleType !== "FIXED_AMOUNT") {
        ruleForm.pricingConfig.groupPrices = [];
      }
      if (ruleType !== "FORMULA") {
        ruleForm.amountFormulaCode = "";
        ruleForm.amountFormula = "";
      }
      if (ruleType !== "TIER_RATE") {
        ruleForm.tiers = [];
      } else if (!Array.isArray(ruleForm.tiers) || !ruleForm.tiers.length) {
        ruleForm.tiers = [newTier(0)];
      }
      if (ruleType !== "FIXED_RATE" && ruleType !== "TIER_RATE") {
        ruleForm.quantityVariableCode = "";
      }
      syncGroupedPricingConfig();
    }
    function variableName(code) {
      return variables.value.find((item) => item.variableCode === code)?.variableName || String(code || "");
    }
    async function loadVariableOptions(meta, keyword = "", force = false, pageNum = 1) {
      if (!meta?.variableId) return;
      const variableCode = String(meta.variableCode || "");
      const optionSourceType = normalizedOptionSourceType(meta);
      if (!optionSourceType || optionSourceType === "NONE") return;
      if (optionSourceType === "PLATFORM_DICT") {
        const dictType = String(meta.dictType || "").trim();
        if (dictType && !dictionaryOptions.value[dictType]) {
          const dynamicDictionaries = await getApi().listDictionaries([dictType]);
          dictionaryOptions.value = { ...dictionaryOptions.value, ...dynamicDictionaries };
        }
        return;
      }
      if (!getApi().listVariableOptions) return;
      if (!force && !keyword && variableOptionMap.value[variableCode]) return;
      const requestId = (variableOptionRequestIds.value[variableCode] || 0) + 1;
      variableOptionRequestIds.value = {
        ...variableOptionRequestIds.value,
        [variableCode]: requestId
      };
      if (!keyword && force) {
        variableOptionPageMap.value = {
          ...variableOptionPageMap.value,
          [variableCode]: {
            total: 0,
            hasMore: true,
            hasPageMetadata: false,
            hasOptionSnapshot: false
          }
        };
      }
      variableOptionLoading.value = { ...variableOptionLoading.value, [variableCode]: true };
      try {
        const page = await getApi().listVariableOptions(meta.variableId, {
          keyword,
          pageNum,
          // Business dictionaries load one bounded snapshot for matrix columns.
          // High-cardinality masters only fetch a small search page.
          pageSize: optionSourceType === "BUSINESS_MASTER" ? 20 : 101
        });
        if (variableOptionRequestIds.value[variableCode] !== requestId) return;
        const rows = Array.isArray(page?.rows) ? page.rows : [];
        const total = Number(page?.total ?? rows.length);
        const previous = pageNum > 1 ? variableOptionMap.value[variableCode] || [] : [];
        const seen = new Set(previous.map((item) => String(item.value)));
        const combined = [...previous, ...rows.filter((item) => !seen.has(String(item.value)))];
        variableOptionMap.value = {
          ...variableOptionMap.value,
          [variableCode]: combined
        };
        if (!keyword || optionSourceType === "BUSINESS_MASTER") {
          variableOptionPageMap.value = {
            ...variableOptionPageMap.value,
            [variableCode]: {
              total: Number.isFinite(total) ? total : rows.length,
              hasMore: Boolean(page?.hasMore) || page?.hasPageMetadata !== true || Number.isFinite(total) && total > combined.length,
              hasPageMetadata: page?.hasPageMetadata === true,
              hasOptionSnapshot: page?.hasOptionSnapshot === true,
              pageNum,
              keyword
            }
          };
        }
      } catch (error) {
        if (variableOptionRequestIds.value[variableCode] === requestId) {
          ElMessage.warning(errorMessage(error, `${meta.variableName || variableCode}选项加载失败`));
        }
      } finally {
        if (variableOptionRequestIds.value[variableCode] === requestId) {
          variableOptionLoading.value = { ...variableOptionLoading.value, [variableCode]: false };
        }
      }
    }
    async function handleConditionVariableChange(condition, variableCode) {
      const meta = variableMetaMap.value[String(variableCode || "")];
      condition.displayName = meta?.variableName || variableCode;
      const allowedOperators = conditionOperatorOptions(variableCode);
      if (!allowedOperators.some((item) => item.value === String(condition.operatorCode || "").toUpperCase())) {
        condition.operatorCode = allowedOperators[0]?.value || "EQ";
      }
      condition.compareValue = "";
      const dictType = String(meta?.dictType || "").trim();
      if (dictType && !dictionaryOptions.value[dictType]) {
        try {
          const dynamicDictionaries = await getApi().listDictionaries([dictType]);
          dictionaryOptions.value = { ...dictionaryOptions.value, ...dynamicDictionaries };
        } catch (error) {
          ElMessage.warning(errorMessage(error, `字典 ${dictType} 加载失败，当前按编码输入`));
        }
      }
      await loadVariableOptions(meta);
    }
    async function handleConditionOptionSearch(meta, keyword) {
      await loadVariableOptions(meta, keyword, true);
    }
    async function handleMatrixOptionSearch(variableCode, keyword) {
      const meta = feeVariableOptions.value.find((item) => String(item.variableCode || "") === String(variableCode || ""));
      await loadVariableOptions(meta, keyword, true);
    }
    async function handleMatrixOptionLoadMore(variableCode) {
      if (variableOptionLoading.value[variableCode]) return;
      const meta = feeVariableOptions.value.find((item) => String(item.variableCode || "") === String(variableCode || ""));
      const page = variableOptionPageMap.value[variableCode];
      if (page && !page.hasMore) return;
      await loadVariableOptions(meta, page?.keyword || "", true, (page?.pageNum || 0) + 1);
    }
    function handleConditionOperatorChange(condition, operatorCode) {
      const meta = variableMetaMap.value[String(condition.variableCode || "")];
      const normalizedOperator = String(operatorCode || "").toUpperCase();
      const allowedOperators = conditionOperatorOptions(condition.variableCode);
      if (meta && !allowedOperators.some((item) => item.value === normalizedOperator)) {
        condition.operatorCode = allowedOperators[0]?.value || "EQ";
        return;
      }
      if (!["IN", "NOT_IN"].includes(normalizedOperator) && typeof condition.compareValue === "string" && condition.compareValue.includes(",")) {
        condition.compareValue = condition.compareValue.split(",").map((item) => item.trim()).filter(Boolean)[0] || "";
      }
      if (["IS_NULL", "IS_NOT_NULL"].includes(normalizedOperator)) {
        condition.compareValue = "";
      }
    }
    function buildRemoteVariableRequest(source) {
      const payload = {
        variableId: source.variableId,
        variableCode: source.variableCode,
        sourceSystem: source.sourceSystem,
        remoteApi: source.remoteApi,
        requestMethod: source.requestMethod,
        contentType: source.contentType,
        queryConfigJson: source.queryConfigJson,
        requestHeadersJson: source.requestHeadersJson,
        bodyTemplateJson: source.bodyTemplateJson,
        authType: source.authType,
        authConfigJson: source.authConfigJson,
        dataPath: source.dataPath,
        responseConfigJson: source.responseConfigJson,
        mappingConfigJson: source.mappingConfigJson,
        pageConfigJson: source.pageConfigJson,
        adapterType: source.adapterType,
        adapterConfigJson: source.adapterConfigJson,
        syncMode: source.syncMode,
        cachePolicy: source.cachePolicy,
        fallbackPolicy: source.fallbackPolicy
      };
      if (typeof payload.authConfigJson === "string" && payload.authConfigJson.includes('"masked"')) {
        delete payload.authConfigJson;
      }
      return payload;
    }
    async function testRemoteVariable() {
      if (!getApi().testRemoteVariable) return;
      loading.detail = true;
      try {
        const result = await getApi().testRemoteVariable(buildRemoteVariableRequest(variableForm));
        openJsonDetail("远程要素接口测试", result);
        if (result.success) ElMessage.success(result.message || "第三方接口调用成功");
        else ElMessage.warning(result.message || "第三方接口调用失败");
      } catch (error) {
        ElMessage.error(errorMessage(error, "第三方接口测试失败"));
      } finally {
        loading.detail = false;
      }
    }
    async function previewRemoteVariable() {
      if (!getApi().previewRemoteVariable) return;
      loading.detail = true;
      try {
        const result = await getApi().previewRemoteVariable(buildRemoteVariableRequest(variableForm));
        openJsonDetail("远程要素数据预览", result);
        if (result.success) ElMessage.success(result.message || "第三方数据预览成功");
        else ElMessage.warning(result.message || "第三方数据预览失败");
      } catch (error) {
        ElMessage.error(errorMessage(error, "第三方数据预览失败"));
      } finally {
        loading.detail = false;
      }
    }
    async function refreshRemoteVariables() {
      if (!getApi().refreshRemoteVariables || !selectedSceneId.value) return;
      loading.detail = true;
      try {
        const result = await getApi().refreshRemoteVariables(selectedSceneId.value);
        openJsonDetail("远程要素刷新检查", result);
        ElMessage[result.cacheRefreshSupported === false ? "warning" : "success"](
          result.message || "远程要素刷新检查完成"
        );
      } catch (error) {
        ElMessage.error(errorMessage(error, "远程要素刷新检查失败"));
      } finally {
        loading.detail = false;
      }
    }
    function addCondition(targetGroupNo) {
      const groupNo = targetGroupNo ?? (conditionGroups.value.length ? conditionGroups.value[conditionGroups.value.length - 1].groupNo : 1);
      ruleForm.conditions.push(newCondition(groupNo));
      syncGroupedPricingConfig();
    }
    function addConditionGroup() {
      const groupNo = conditionGroups.value.length ? Math.max(...conditionGroups.value.map((group) => Number(group.groupNo))) + 1 : 1;
      ruleForm.conditions.push(newCondition(groupNo));
      syncGroupedPricingConfig();
    }
    function removeConditionFromGroup(groupNo, index) {
      const group = conditionGroups.value.find((item) => item.groupNo === Number(groupNo));
      const target = group?.items[index];
      if (target?.conditionIndex == null) return;
      ruleForm.conditions.splice(target.conditionIndex, 1);
      syncGroupedPricingConfig();
    }
    async function removeConditionGroup(groupNo) {
      const group = conditionGroups.value.find((item) => item.groupNo === Number(groupNo));
      if (!group) return;
      const confirmed = await confirmAction(
        `确认删除组合组 ${groupNo} 及其中的 ${group.items.length} 个条件？`,
        "删除条件组合组",
        { confirmButtonText: "确认删除", cancelButtonText: "取消" }
      );
      if (!confirmed) return;
      ruleForm.conditions = (ruleForm.conditions || []).filter(
        (item) => Number(item.groupNo || 1) !== Number(groupNo)
      );
      syncGroupedPricingConfig();
    }
    function addTier() {
      ruleForm.tiers.push(newTier(ruleForm.tiers.length));
    }
    function removeTier(index) {
      ruleForm.tiers.splice(index, 1);
      ruleForm.tiers.forEach((item, itemIndex) => item.tierNo = itemIndex + 1);
    }
    function buildRulePayload() {
      const payload = JSON.parse(JSON.stringify(ruleForm));
      payload.pricingMode = payload.pricingMode || "TYPED";
      if (payload.pricingMode === "GROUPED") payload.conditionLogic = "OR";
      payload.conditions = (payload.conditions || []).map((item, index) => ({
        ...item,
        sceneId: selectedSceneId.value,
        groupNo: Math.max(1, Number(item.groupNo || 1)),
        sortNo: Number(item.sortNo || index + 1),
        displayName: item.displayName || variableName(item.variableCode),
        compareValue: item.compareValue == null ? "" : String(item.compareValue),
        status: item.status || "0"
      }));
      const groupSortCounters = /* @__PURE__ */ new Map();
      payload.conditions.forEach((item) => {
        const next = (groupSortCounters.get(item.groupNo) || 0) + 1;
        groupSortCounters.set(item.groupNo, next);
        item.sortNo = next;
      });
      payload.tiers = (payload.tiers || []).map((item, index) => ({
        ...item,
        sceneId: selectedSceneId.value,
        tierNo: index + 1,
        status: item.status || "0"
      }));
      if (payload.pricingMode === "GROUPED") {
        const valueKey = payload.ruleType === "FIXED_RATE" ? "rateValue" : "amountValue";
        payload.pricingConfig = {
          ...payload.pricingConfig || {},
          groupPrices: (payload.pricingConfig?.groupPrices || []).map((item) => ({
            groupNo: Number(item.groupNo),
            [valueKey]: item[valueKey]
          }))
        };
      }
      return payload;
    }
    function syncGroupedPricingConfig() {
      if (!ruleForm.pricingConfig) ruleForm.pricingConfig = {};
      if (!["FIXED_RATE", "FIXED_AMOUNT"].includes(ruleForm.ruleType) || ruleForm.pricingMode !== "GROUPED") {
        return;
      }
      const valueKey = ruleForm.ruleType === "FIXED_RATE" ? "rateValue" : "amountValue";
      const existing = Array.isArray(ruleForm.pricingConfig.groupPrices) ? ruleForm.pricingConfig.groupPrices : [];
      const existingMap = new Map(existing.map((item) => [Number(item.groupNo), item]));
      ruleForm.pricingConfig.groupPrices = conditionGroups.value.map((group) => ({
        groupNo: Number(group.groupNo),
        [valueKey]: existingMap.get(Number(group.groupNo))?.[valueKey]
      }));
    }
    function setGroupPricingValue(groupNo, value) {
      syncGroupedPricingConfig();
      const valueKey = ruleForm.ruleType === "FIXED_RATE" ? "rateValue" : "amountValue";
      const item = (ruleForm.pricingConfig.groupPrices || []).find(
        (candidate) => Number(candidate.groupNo) === Number(groupNo)
      );
      if (item) item[valueKey] = value;
    }
    function validateRuleEditor(payload) {
      const conditions = payload.conditions || [];
      if (conditions.some((item) => !item.variableCode)) {
        ElMessage.warning("每条条件都必须选择变量；如果不需要条件，请删除空白条件行");
        return false;
      }
      for (const [index, condition] of conditions.entries()) {
        const operator = String(condition.operatorCode || "").toUpperCase();
        const variableMeta = variableMetaMap.value[String(condition.variableCode || "")] || {};
        const dataType = String(variableMeta.dataType || variableMeta.variableType || "").toUpperCase();
        if (!operator) {
          ElMessage.warning(`第 ${index + 1} 条条件请选择操作符`);
          return false;
        }
        if (!["IS_NULL", "IS_NOT_NULL"].includes(operator) && !hasNonBlankValue(condition.compareValue)) {
          ElMessage.warning(`第 ${index + 1} 条条件请填写比较值`);
          return false;
        }
        if (["BETWEEN"].includes(operator) && String(condition.compareValue).split(",").map((value) => value.trim()).filter(Boolean).length < 2) {
          ElMessage.warning(`第 ${index + 1} 条区间条件请按“起始值,截止值”填写`);
          return false;
        }
        if (["IN", "NOT_IN", "BETWEEN"].includes(operator) && NUMERIC_DATA_TYPES.has(dataType) && String(condition.compareValue).split(",").map((value) => value.trim()).some((value) => !isStrictFiniteDecimal(value))) {
          ElMessage.warning(`第 ${index + 1} 条数值条件只能填写有限十进制数值`);
          return false;
        }
      }
      if (payload.ruleType === "FIXED_RATE" && payload.pricingMode !== "GROUPED" && !isStrictFiniteDecimal(payload.pricingConfig?.rateValue)) {
        ElMessage.warning("固定费率规则必须填写费率");
        return false;
      }
      if (payload.ruleType === "FIXED_AMOUNT" && payload.pricingMode !== "GROUPED" && !isStrictFiniteDecimal(payload.pricingConfig?.amountValue)) {
        ElMessage.warning("固定金额规则必须填写金额");
        return false;
      }
      if (payload.pricingMode === "GROUPED") {
        if (!conditions.length) {
          ElMessage.warning("组合定价至少需要配置一个条件组合组");
          return false;
        }
        const valueKey = payload.ruleType === "FIXED_RATE" ? "rateValue" : "amountValue";
        const priceMap = new Map((payload.pricingConfig?.groupPrices || []).map((item) => [Number(item.groupNo), item]));
        for (const group of conditionGroups.value) {
          if (!isStrictFiniteDecimal(priceMap.get(group.groupNo)?.[valueKey])) {
            ElMessage.warning(`组合组 ${group.groupNo} 未填写${valueKey === "rateValue" ? "费率" : "固定金额"}`);
            return false;
          }
        }
      }
      if (payload.ruleType === "TIER_RATE") {
        if (!payload.tiers?.length) {
          ElMessage.warning("阶梯规则至少需要配置一档阶梯");
          return false;
        }
        for (const [index, tier] of payload.tiers.entries()) {
          if (!isStrictFiniteDecimal(tier.rateValue)) {
            ElMessage.warning(`第 ${index + 1} 档阶梯请填写费率`);
            return false;
          }
          if (!isOptionalStrictFiniteDecimal(tier.startValue) || !isOptionalStrictFiniteDecimal(tier.endValue)) {
            ElMessage.warning(`第 ${index + 1} 档阶梯起止值必须是有效数字或留空表示开区间`);
            return false;
          }
          if (hasNonBlankValue(tier.startValue) && hasNonBlankValue(tier.endValue) && Number(tier.startValue) >= Number(tier.endValue)) {
            ElMessage.warning(`第 ${index + 1} 档阶梯起始值必须小于截止值`);
            return false;
          }
          const previous = payload.tiers[index - 1];
          if (hasNonBlankValue(previous?.endValue) && hasNonBlankValue(tier.startValue) && Number(previous.endValue) !== Number(tier.startValue)) {
            ElMessage.warning(`第 ${index + 1} 档阶梯与上一档不连续，请检查区间`);
            return false;
          }
        }
      }
      if (payload.ruleType === "FORMULA" && !payload.amountFormulaCode && !String(payload.amountFormula || "").trim()) {
        ElMessage.warning("公式规则请选择公式编码或填写手写公式");
        return false;
      }
      return true;
    }
    async function loadMatrixRuleSources(sourceRules = rules.value) {
      const sourceRows = await Promise.all(sourceRules.map(async (rule) => {
        if (ruleFingerprint.value) return rule;
        if (!rule.ruleId) return rule;
        try {
          const detail = await getApi().getRule(rule.ruleId);
          return Object.keys(detail || {}).length ? detail : { ...rule, matrixDetailUnavailable: true };
        } catch {
          return { ...rule, matrixDetailUnavailable: true };
        }
      }));
      return sourceRows.map((rule) => ({
        ...rule,
        sceneId: rule.sceneId ?? selectedSceneId.value,
        feeId: rule.feeId ?? selectedFeeId.value
      }));
    }
    async function openRateMatrix() {
      if (!selectedSceneId.value || !selectedFeeId.value) return;
      const requestId = ++matrixRequestId;
      const feeId = selectedFeeId.value;
      const sourceRules = rules.value;
      loading.matrix = true;
      try {
        await Promise.all(feeVariableOptions.value.map(async (variable) => {
          const source = normalizedOptionSourceType(variable);
          if (source === "PLATFORM_DICT" || source === "BUSINESS_DICT" || source === "BUSINESS_MASTER") {
            await loadVariableOptions(variable, "", true);
          }
        }));
        const sourceRows = await loadMatrixRuleSources(sourceRules);
        if (requestId !== matrixRequestId || String(feeId) !== String(selectedFeeId.value)) return;
        matrixSourceRules.value = sourceRows;
        matrixRows.value = sourceRows.map((rule) => ruleToMatrixRow(rule, matrixColumns.value)).filter((row) => Boolean(row));
        matrixDeletedRuleIds.value = [];
        matrixBaseline.value = JSON.stringify(matrixRows.value);
      } catch (error) {
        ElMessage.error(errorMessage(error, "动态费率矩阵加载失败"));
      } finally {
        if (requestId === matrixRequestId) loading.matrix = false;
      }
    }
    function matrixConditionSummary(row) {
      const content = formatMatrixConditionSummary(row, matrixColumns.value);
      const codes = row.pricingConfig?.prerequisiteFeeCodes || [];
      if (!codes.length) return content;
      const names = codes.map((code) => fees.value.find((fee) => fee.feeCode === code)?.feeName || code);
      return `${content}；前置费目：${names.join(row.pricingConfig?.prerequisiteMode === "ALL" ? " 且 " : " 或 ")} 已命中`;
    }
    function matrixPriceSummary(row) {
      const unit = dictOptions("cost_unit_code").find((item) => String(item.value) === String(selectedFee.value?.unitCode))?.label || "元";
      const quantity = feeQuantityVariableOptions.value.find((item) => String(item.variableCode) === String(row.quantityVariableCode));
      if (row.pricingConfig?.rateVariableCode) return "单价要素 " + row.pricingConfig.rateVariableCode + " × " + (quantity?.variableName || row.quantityVariableCode);
      return `${row.rateValue ?? "待填写"} 元 / ${unit} × ${quantity?.variableName || "计量要素"}`;
    }
    function showRateMatrix() {
      if (!selectedFeeId.value || loading.rules || loading.matrix) return;
      matrixDialogVisible.value = true;
    }
    async function requestCloseMatrixDialog(done) {
      if (matrixSaving.value) return;
      if (matrixDirty.value) {
        const confirmed = await confirmAction("当前动态矩阵有未保存修改，关闭后将放弃这些修改。", "未保存的费率修改", {
          confirmButtonText: "放弃修改",
          cancelButtonText: "继续编辑"
        });
        if (!confirmed) return;
        matrixRows.value = JSON.parse(matrixBaseline.value);
        matrixDeletedRuleIds.value = [];
      }
      if (done) done();
      else matrixDialogVisible.value = false;
    }
    function addMatrixRow() {
      if (pricingBusy.value) return;
      if (directFormulaRules.value.length) {
        ElMessage.warning("当前费目使用“公式直接计算费用”，不能同时配置动态矩阵。请先移除金额公式，再配置矩阵。");
        return;
      }
      const quantity = feeQuantityVariableOptions.value[0]?.variableCode || "";
      matrixRows.value.push(createEmptyMatrixRow(matrixColumns.value, {
        sceneId: selectedSceneId.value,
        feeId: selectedFeeId.value,
        ruleCode: generatedPricingCode("RATE"),
        ruleName: `${selectedFee.value?.feeName || "费目"}费率${matrixRows.value.length + 1}`,
        ruleType: "FIXED_RATE",
        quantityVariableCode: quantity,
        pricingMode: "TYPED",
        status: "0",
        sortNo: nextMatrixSortNo(100)
      }));
    }
    function generatedPricingCode(prefix) {
      return `${prefix}_${selectedFeeId.value}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`.slice(0, 64);
    }
    function nextMatrixSortNo(priority) {
      return Math.max(0, ...matrixRows.value.filter((row) => Number(row.priority ?? 100) === priority).map((row) => Number(row.sortNo || 0))) + 10;
    }
    function moveMatrixRow(row, direction) {
      if (pricingBusy.value) return;
      const ordered = [...matrixRows.value].sort((left, right) => Number(right.priority || 0) - Number(left.priority || 0) || Number(left.sortNo || 0) - Number(right.sortNo || 0) || Number(left.ruleId || Number.MAX_SAFE_INTEGER) - Number(right.ruleId || Number.MAX_SAFE_INTEGER));
      const index = ordered.indexOf(row);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= ordered.length) return;
      const positions = ordered.map((item) => ({ priority: Number(item.priority ?? 100), sortNo: Number(item.sortNo ?? 10) }));
      if (positions[index].priority === positions[target].priority && positions[index].sortNo === positions[target].sortNo) {
        ElMessage.info("这两行的优先级和顺序相同，请在规则明细中设置不同顺序后调整");
        return;
      }
      const firstPosition = positions[index];
      const secondPosition = positions[target];
      [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
      ordered[index].priority = secondPosition.priority;
      ordered[index].sortNo = secondPosition.sortNo;
      ordered[target].priority = firstPosition.priority;
      ordered[target].sortNo = firstPosition.sortNo;
      matrixRows.value = ordered;
    }
    function copyMatrixRow(row) {
      if (pricingBusy.value) return;
      matrixRows.value.push(createEmptyMatrixRow(matrixColumns.value, {
        ...row,
        ruleId: void 0,
        sourceRule: void 0,
        ruleCode: generatedPricingCode("RATE"),
        ruleName: `${row.ruleName || "费率"}（复制）`,
        sortNo: nextMatrixSortNo(Number(row.priority ?? 100))
      }));
    }
    function validateMatrixPayload(payload, rowIndex) {
      if (!String(payload.ruleCode || "").trim() || !String(payload.ruleName || "").trim()) {
        ElMessage.warning(`第 ${rowIndex + 1} 行请填写规则编码和规则名称`);
        return false;
      }
      if (!isStrictFiniteDecimal(payload.priority)) {
        ElMessage.warning(`第 ${rowIndex + 1} 行优先级必须是数字`);
        return false;
      }
      if (payload.ruleType === "FIXED_RATE") {
        if (!payload.quantityVariableCode) {
          ElMessage.warning(`第 ${rowIndex + 1} 行请选择计量要素`);
          return false;
        }
        if (!payload.pricingConfig?.rateVariableCode && !isStrictFiniteDecimal(payload.pricingConfig?.rateValue)) {
          ElMessage.warning(`第 ${rowIndex + 1} 行请填写固定费率`);
          return false;
        }
      }
      return true;
    }
    async function saveRateMatrix() {
      if (!selectedSceneId.value || !selectedFeeId.value) return;
      if (directFormulaRules.value.length && matrixRows.value.length) {
        ElMessage.error("一个费目只能选一种计价方式。要使用动态矩阵，请先删除当前金额公式，或先移除全部矩阵费率。");
        return;
      }
      if (!getApi().saveRulesBatch || !ruleFingerprint.value) {
        ElMessage.error("当前服务未提供完整的矩阵批量保存能力，请更新轻量平台服务和前端适配器后重试。");
        return;
      }
      if (!matrixRows.value.length && !matrixDeletedRuleIds.value.length) {
        ElMessage.warning("请先添加费率行");
        return;
      }
      const matrixValidation = validateMatrixRows(matrixRows.value, matrixColumns.value);
      if (matrixValidation.errors.length) {
        ElMessage.error(matrixValidation.errors.slice(0, 3).map((item) => item.message).join("\n"));
        return;
      }
      const payloads = matrixRows.value.map((row) => matrixRowToRulePayload(row, matrixColumns.value, {
        sceneId: selectedSceneId.value,
        feeId: selectedFeeId.value
      }));
      for (const [index, payload] of payloads.entries()) {
        if (!validateMatrixPayload(payload, index)) return;
      }
      matrixSaving.value = true;
      try {
        const backendWarnings = [];
        for (const payload of payloads) {
          const warnings = await getApi().previewRuleConflict(payload);
          if (Array.isArray(warnings)) backendWarnings.push(...warnings);
        }
        if (matrixValidation.warnings.length || backendWarnings.length) {
          const messages = [
            ...matrixValidation.warnings,
            ...backendWarnings
          ].slice(0, 6).map((item) => item.message || item.summary || JSON.stringify(item));
          const confirmed = await confirmAction(
            messages.join("\n"),
            "发现矩阵规则冲突",
            { confirmButtonText: "确认保存", cancelButtonText: "取消保存" }
          );
          if (!confirmed) return;
        }
        await getApi().saveRulesBatch({
          sceneId: selectedSceneId.value,
          feeId: selectedFeeId.value,
          rules: payloads,
          deleteRuleIds: matrixDeletedRuleIds.value,
          expectedFingerprint: ruleFingerprint.value
        });
        ElMessage.success("动态费率矩阵已保存");
        await loadRules();
      } catch (error) {
        ElMessage.error(`${errorMessage(error, "动态费率矩阵保存失败")}；本次修改未保存，表格内容已保留。若提示配置已变化，请刷新后重新维护。`);
      } finally {
        matrixSaving.value = false;
      }
    }
    async function deleteMatrixRow(row) {
      if (pricingBusy.value) return;
      if (!row.ruleId) {
        const index2 = matrixRows.value.indexOf(row);
        if (index2 >= 0) matrixRows.value.splice(index2, 1);
        return;
      }
      const source = row.sourceRule || row;
      const confirmed = await confirmGovernedDelete(
        `规则“${source.ruleName || source.ruleCode}”`,
        getApi().getRuleGovernance ? () => getApi().getRuleGovernance(source.ruleId) : void 0
      );
      if (!confirmed) return;
      matrixDeletedRuleIds.value.push(source.ruleId);
      const index = matrixRows.value.indexOf(row);
      if (index >= 0) matrixRows.value.splice(index, 1);
      ElMessage.info("该行已移出草稿，点击“保存费率表”后删除生效");
    }
    async function openMatrixAdvanced(row) {
      const source = row.sourceRule || row;
      if (source.matrixDetailUnavailable === true) {
        ElMessage.warning("该规则详情暂时不可用，不能安全地按矩阵规则修改；请刷新后重试。");
        return;
      }
      await openRuleDialog(source);
    }
    async function resetPricingDraft() {
      if (!await mayDiscardPricing()) return;
      await loadRules();
    }
    async function refreshFormulaAssets() {
      if (!selectedSceneId.value) return;
      try {
        formulaOptions.value = await getApi().listFormulaOptions(selectedSceneId.value);
      } catch (error) {
        ElMessage.error(errorMessage(error, "公式列表刷新失败"));
      }
    }
    async function formulaPricingSaved() {
      await Promise.all([loadRules(), refreshFormulaAssets()]);
    }
    async function saveRule() {
      if (!await ruleFormRef.value?.validate().catch(() => false)) return;
      if (["FIXED_RATE", "TIER_RATE"].includes(ruleForm.ruleType) && !ruleForm.quantityVariableCode) {
        ElMessage.warning("请选择计量要素");
        return;
      }
      const payload = buildRulePayload();
      if (!validateRuleEditor(payload)) return;
      loading.saving = true;
      try {
        const warnings = await getApi().previewRuleConflict(payload);
        if (warnings.length) {
          const confirmed = await confirmAction(
            warnings.slice(0, 3).map((item) => item.message || item.summary || JSON.stringify(item)).join("\n"),
            "发现规则冲突",
            { confirmButtonText: "仍然保存", cancelButtonText: "取消保存" }
          );
          if (!confirmed) return;
        }
        if (payload.ruleId) await getApi().updateRule(payload);
        else await getApi().createRule(payload);
        ElMessage.success("费率规则已保存");
        ruleDialogVisible.value = false;
        await loadRules();
      } catch (error) {
        ElMessage.error(errorMessage(error, "费率规则保存失败"));
      } finally {
        loading.saving = false;
      }
    }
    async function previewRule() {
      const rule = buildRulePayload();
      if (!validateRuleEditor(rule)) return;
      let inputValues;
      try {
        inputValues = parseJsonObject(rulePreviewInputJson.value, "规则预览样例");
      } catch (error) {
        ElMessage.error(error.message);
        return;
      }
      loading.detail = true;
      try {
        const result = await getApi().previewRule({ rule, inputValues });
        openJsonDetail("规则预览", result);
      } catch (error) {
        ElMessage.error(errorMessage(error, "规则预览失败"));
      } finally {
        loading.detail = false;
      }
    }
    async function deleteRule(rule) {
      if (!await mayDiscardPricing()) return;
      const confirmed = await confirmGovernedDelete(
        `规则“${rule.ruleName || rule.ruleCode}”`,
        getApi().getRuleGovernance ? () => getApi().getRuleGovernance(rule.ruleId) : void 0
      );
      if (!confirmed) return;
      try {
        await getApi().deleteRules([rule.ruleId]);
        ElMessage.success("规则已删除");
        await loadRules();
      } catch (error) {
        ElMessage.error(errorMessage(error, "规则删除失败"));
      }
    }
    const formulaRules = {
      formulaCode: [{ required: true, message: "请输入公式编码", trigger: "blur" }],
      formulaName: [{ required: true, message: "请输入公式名称", trigger: "blur" }],
      formulaExpr: [{ required: true, message: "请输入标准执行表达式", trigger: "blur" }],
      returnType: [{ required: true, message: "请选择返回类型", trigger: "change" }],
      status: [{ required: true, message: "请选择公式状态", trigger: "change" }]
    };
    function ensureFormulaManagement() {
      if (formulaManagementSupported.value) return true;
      ElMessage.error("当前 CostLiteApi 未提供完整的公式维护接口，请更新前端适配器");
      return false;
    }
    function formatJsonValue(value, fallback) {
      if (value === void 0 || value === null || value === "") return fallback;
      if (typeof value === "string") {
        try {
          return JSON.stringify(JSON.parse(value), null, 2);
        } catch {
          return value;
        }
      }
      return JSON.stringify(value, null, 2);
    }
    function parseJsonObject(text, label) {
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error(`${label}必须是合法 JSON`);
      }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error(`${label}必须是 JSON 对象`);
      }
      return parsed;
    }
    function formulaSampleInput() {
      const sample = {};
      variables.value.forEach((variable) => {
        const code = String(variable.variableCode || "").trim();
        if (!code) return;
        sample[code] = formulaSampleVariableValue(variable);
      });
      if (!Object.keys(sample).length) sample.quantity = 8;
      return JSON.stringify(sample, null, 2);
    }
    function fillFormulaSampleInput() {
      formulaTestInputJson.value = formulaSampleInput();
      clearFormulaTestResult();
    }
    function formulaSampleVariableValue(variable) {
      const type = String(variable.dataType || variable.variableType || "").toUpperCase();
      const code = String(variable.variableCode || "");
      const value = variable.defaultValue !== void 0 && variable.defaultValue !== null && variable.defaultValue !== "" ? variable.defaultValue : variableOptionMap.value[code]?.[0]?.value;
      if (value !== void 0 && value !== null && value !== "") {
        if (["NUMBER", "NUMERIC", "DECIMAL", "INTEGER", "INT", "LONG", "DOUBLE", "BIGDECIMAL"].includes(type)) return Number(value);
        if (["BOOLEAN", "BOOL"].includes(type)) return String(value).toLowerCase() === "true" || value === 1;
        return value;
      }
      if (["NUMBER", "NUMERIC", "DECIMAL", "INTEGER", "INT", "LONG", "DOUBLE", "BIGDECIMAL"].includes(type)) return 10;
      if (["BOOLEAN", "BOOL"].includes(type)) return true;
      if (type.includes("DATE")) {
        const now = /* @__PURE__ */ new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      }
      return "示例";
    }
    function seedFormulaTestVariable(variable) {
      const code = String(variable.variableCode || "").trim();
      if (!code) return;
      try {
        const parsed = parseJsonObject(formulaTestInputJson.value, "测试输入");
        const hasNamespaces = ["V", "C", "I", "F", "T"].some((key) => parsed[key] && typeof parsed[key] === "object" && !Array.isArray(parsed[key]));
        const values = hasNamespaces ? parsed.V && typeof parsed.V === "object" && !Array.isArray(parsed.V) ? parsed.V : (parsed.V = {}, parsed.V) : parsed;
        values[code] = formulaSampleVariableValue(variable);
        formulaTestInputJson.value = JSON.stringify(parsed, null, 2);
        clearFormulaTestResult();
      } catch {
        ElMessage.warning("当前试算 JSON 格式有误，请先修正右侧试算样本");
      }
    }
    function clearFormulaTestResult() {
      formulaTestResult.value = {};
    }
    function generateFormulaCode() {
      const timestamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
      const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
      return `FORMULA_${timestamp}_${suffix}`;
    }
    async function openFormulaDialog(formula) {
      if (!await mayDiscardPricing()) return;
      if (!selectedSceneId.value || !ensureFormulaManagement()) return;
      resetObject(formulaForm, {
        formulaId: formula?.formulaId,
        sceneId: selectedSceneId.value,
        formulaCode: formula?.formulaCode || generateFormulaCode(),
        formulaName: formula?.formulaName || "",
        formulaDesc: formula?.formulaDesc || "",
        businessFormula: formula?.businessFormula || "",
        formulaExpr: formula?.formulaExpr || "",
        assetType: "FORMULA",
        workbenchMode: formula?.workbenchMode || "GUIDED",
        workbenchPattern: formula?.workbenchPattern || "IF_ELSE",
        templateCode: formula?.templateCode || "",
        workbenchConfigJson: formula?.workbenchConfigJson || "",
        namespaceScope: formula?.namespaceScope || "V,C,I,F,T",
        returnType: formula?.returnType || "NUMBER",
        testCaseJson: formula?.testCaseJson || "",
        sampleResultJson: formula?.sampleResultJson || "",
        lastTestTime: formula?.lastTestTime,
        status: formula?.status ?? "0",
        sortNo: Number(formula?.sortNo ?? 10),
        remark: formula?.remark || ""
      });
      formulaTestInputJson.value = formatJsonValue(formula?.testCaseJson, formulaSampleInput());
      formulaTestResult.value = {};
      formulaEditorSections.value = [];
      formulaDialogVisible.value = true;
      if (!formula?.formulaId || !getApi().getFormula) return;
      loading.detail = true;
      try {
        const detail = await getApi().getFormula(formula.formulaId);
        resetObject(formulaForm, { ...formulaForm, ...detail, sceneId: selectedSceneId.value });
        formulaTestInputJson.value = formatJsonValue(detail.testCaseJson, formulaSampleInput());
      } catch (error) {
        ElMessage.error(errorMessage(error, "公式详情加载失败"));
      } finally {
        loading.detail = false;
      }
    }
    function buildFormulaPayload() {
      const payload = JSON.parse(JSON.stringify(formulaForm));
      payload.sceneId = selectedSceneId.value;
      payload.assetType = "FORMULA";
      payload.workbenchMode = payload.workbenchMode || "GUIDED";
      payload.workbenchPattern = payload.workbenchPattern || "IF_ELSE";
      payload.namespaceScope = String(payload.namespaceScope || "V,C,I,F,T").trim();
      payload.formulaCode = String(payload.formulaCode || "").trim();
      payload.formulaName = String(payload.formulaName || "").trim();
      payload.formulaExpr = String(payload.formulaExpr || "").trim();
      payload.businessFormula = String(payload.businessFormula || "").trim();
      if (formulaTestInputJson.value.trim()) {
        payload.testCaseJson = JSON.stringify(parseJsonObject(formulaTestInputJson.value, "测试输入"));
      }
      return payload;
    }
    async function saveFormula() {
      if (!ensureFormulaManagement()) return;
      if (!await formulaFormRef.value?.validate().catch(() => false)) return;
      if (!formulaEditorValidation.value.valid) {
        ElMessage.warning(formulaEditorValidation.value.issues[0]?.message || "请检查公式表达式");
        return;
      }
      let payload;
      try {
        payload = buildFormulaPayload();
      } catch (error) {
        ElMessage.error(error.message);
        return;
      }
      loading.saving = true;
      try {
        if (payload.formulaId) await getApi().updateFormula(payload);
        else await getApi().createFormula(payload);
        ElMessage.success("公式已保存，并已生成新的公式版本");
        formulaDialogVisible.value = false;
        await loadSceneContext(selectedFeeId.value);
      } catch (error) {
        ElMessage.error(errorMessage(error, "公式保存失败"));
      } finally {
        loading.saving = false;
      }
    }
    async function testFormula() {
      if (!ensureFormulaManagement() || !getApi().testFormula) return;
      const formulaExpr = String(formulaForm.formulaExpr || "").trim();
      if (!formulaExpr) {
        ElMessage.warning("请先填写标准执行表达式");
        return;
      }
      if (!formulaEditorValidation.value.valid) {
        ElMessage.warning(formulaEditorValidation.value.issues[0]?.message || "请检查公式表达式");
        return;
      }
      try {
        parseJsonObject(formulaTestInputJson.value, "测试输入");
      } catch (error) {
        ElMessage.error(error.message);
        return;
      }
      loading.formulaTesting = true;
      try {
        formulaTestResult.value = await getApi().testFormula({
          sceneId: selectedSceneId.value,
          formulaExpr,
          inputJson: formulaTestInputJson.value,
          namespaceScope: String(formulaForm.namespaceScope || "V,C,I,F,T")
        });
        ElMessage.success("公式试算通过");
      } catch (error) {
        formulaTestResult.value = {};
        ElMessage.error(errorMessage(error, "公式试算失败"));
      } finally {
        loading.formulaTesting = false;
      }
    }
    async function deleteFormula(formula) {
      if (!await mayDiscardPricing()) return;
      if (!ensureFormulaManagement() || !getApi().getFormulaGovernance || !getApi().deleteFormulas) return;
      const confirmed = await confirmGovernedDelete(
        `公式“${formula.formulaName || formula.formulaCode}”`,
        () => getApi().getFormulaGovernance(formula.formulaId)
      );
      if (!confirmed) return;
      try {
        await getApi().deleteFormulas([formula.formulaId]);
        ElMessage.success("公式已删除");
        await loadSceneContext(selectedFeeId.value);
      } catch (error) {
        ElMessage.error(errorMessage(error, "公式删除失败"));
      }
    }
    async function openFormulaVersions(formula) {
      if (!ensureFormulaManagement() || !getApi().listFormulaVersions) return;
      formulaVersionFormula.value = formula;
      formulaVersionDialogVisible.value = true;
      loading.formulaVersions = true;
      try {
        formulaVersions.value = await getApi().listFormulaVersions(formula.formulaId);
      } catch (error) {
        ElMessage.error(errorMessage(error, "公式版本加载失败"));
      } finally {
        loading.formulaVersions = false;
      }
    }
    async function showFormulaVersion(version) {
      if (!getApi().getFormulaVersion) return;
      loading.detail = true;
      try {
        openJsonDetail(
          `公式版本 V${version.versionNo || version.versionId}`,
          await getApi().getFormulaVersion(version.versionId)
        );
      } catch (error) {
        ElMessage.error(errorMessage(error, "公式版本详情加载失败"));
      } finally {
        loading.detail = false;
      }
    }
    async function compareFormulaVersion(version) {
      if (!getApi().getFormulaVersion || !getApi().getFormula) return;
      loading.detail = true;
      try {
        const [history, current] = await Promise.all([
          getApi().getFormulaVersion(version.versionId),
          getApi().getFormula(formulaVersionFormula.value.formulaId)
        ]);
        openComparison("公式历史比对", [{
          title: "公式快照",
          left: history.snapshotJson || history,
          right: current
        }], "历史版本 " + version.versionNo, "当前公式");
      } catch (error) {
        ElMessage.error(errorMessage(error, "公式比对加载失败"));
      } finally {
        loading.detail = false;
      }
    }
    async function rollbackFormulaVersion(version) {
      if (!getApi().rollbackFormulaVersion) return;
      const confirmed = await confirmAction(
        `确认将公式 ${formulaVersionFormula.value.formulaCode || ""} 回退为 V${version.versionNo || version.versionId}？回退会生成新的当前版本。`,
        "公式版本回退",
        { confirmButtonText: "确认回退", cancelButtonText: "取消" }
      );
      if (!confirmed) return;
      try {
        await getApi().rollbackFormulaVersion(version.versionId);
        ElMessage.success("公式已回退，并已生成新的当前版本");
        formulaVersionDialogVisible.value = false;
        await loadSceneContext(selectedFeeId.value);
      } catch (error) {
        ElMessage.error(errorMessage(error, "公式版本回退失败"));
      }
    }
    const publishDialogVisible = ref(false);
    const publishFormRef = ref();
    const publishForm = reactive({ publishDesc: "", activateNow: true });
    const publishRules = {
      publishDesc: [{ required: true, message: "请输入发布说明", trigger: "blur" }]
    };
    async function runPublishPrecheck() {
      if (pricingPathConflict.value) return ElMessage.error("当前费目同时配置了金额公式和动态矩阵，请只保留一种计价方式后再检查发布");
      if (matrixAdvancedRules.value.length) return ElMessage.error("当前费目仍有待迁移规则，请先处理后发布");
      if (!selectedSceneId.value) return;
      if (pricingDirty.value) {
        ElMessage.warning("请先保存当前费目的计价修改，再进行发布检查");
        return;
      }
      loading.precheck = true;
      try {
        const result = await getApi().precheckVersion(selectedSceneId.value);
        precheckResult.value = result;
        openJsonDetail("发布检查", result);
        if (result.publishable === false) {
          ElMessage.warning(`发布检查存在 ${result.blockingCount ?? ""} 项阻断项，请处理后再发布`);
        } else {
          ElMessage.success("发布检查通过");
        }
      } catch (error) {
        ElMessage.error(errorMessage(error, "发布检查失败"));
      } finally {
        loading.precheck = false;
      }
    }
    function openPublishDialog() {
      if (pricingPathConflict.value) return ElMessage.error("当前费目同时配置了金额公式和动态矩阵，请只保留一种计价方式后再发布");
      if (matrixAdvancedRules.value.length) return ElMessage.error("当前费目有待迁移规则，请完成迁移后发布");
      if (pricingDirty.value) {
        ElMessage.warning("请先保存当前费目的计价修改，再发布版本");
        return;
      }
      publishForm.publishDesc = "";
      publishForm.activateNow = true;
      publishDialogVisible.value = true;
    }
    async function publishVersion() {
      if (!await publishFormRef.value?.validate().catch(() => false) || !selectedSceneId.value) return;
      loading.publishing = true;
      try {
        const precheck = await getApi().precheckVersion(selectedSceneId.value);
        precheckResult.value = precheck;
        if (precheck.publishable === false) {
          openJsonDetail("发布检查", precheck);
          ElMessage.warning("发布检查存在阻断项，当前版本未发布");
          return;
        }
        await getApi().createVersion({
          sceneId: selectedSceneId.value,
          publishDesc: publishForm.publishDesc,
          activateNow: publishForm.activateNow
        });
        ElMessage.success(publishForm.activateNow ? "版本已发布并生效" : "版本已发布");
        publishDialogVisible.value = false;
        await loadScenes(selectedSceneId.value);
        await loadSceneContext();
      } catch (error) {
        ElMessage.error(errorMessage(error, "版本发布失败"));
      } finally {
        loading.publishing = false;
      }
    }
    async function activateVersion(version) {
      const confirmed = await confirmAction(
        `确认将版本 ${version.versionNo || version.versionId} 设为生效？`,
        "版本生效",
        { confirmButtonText: "确认生效", cancelButtonText: "取消" }
      );
      if (!confirmed) return;
      try {
        await getApi().activateVersion(version.versionId);
        ElMessage.success("版本已生效");
        await loadScenes(selectedSceneId.value);
        await loadSceneContext();
      } catch (error) {
        ElMessage.error(errorMessage(error, "版本生效失败"));
      }
    }
    async function rollbackVersion(version) {
      if (!getApi().rollbackVersion) return;
      const confirmed = await confirmAction(
        `确认回退版本 ${version.versionNo || version.versionId}？回退后该版本不再作为可生效版本。`,
        "版本回退",
        { confirmButtonText: "确认回退", cancelButtonText: "取消" }
      );
      if (!confirmed) return;
      try {
        await getApi().rollbackVersion(version.versionId);
        ElMessage.success("版本已回退");
        await loadScenes(selectedSceneId.value);
        await loadSceneContext();
      } catch (error) {
        ElMessage.error(errorMessage(error, "版本回退失败"));
      }
    }
    async function showPublishVersion(version) {
      if (!getApi().getVersion) {
        openJsonDetail(`发布版本 V${version.versionNo || version.versionId}`, version);
        return;
      }
      loading.detail = true;
      try {
        openJsonDetail(
          `发布版本 V${version.versionNo || version.versionId}`,
          await getApi().getVersion(version.versionId)
        );
      } catch (error) {
        ElMessage.error(errorMessage(error, "发布版本详情加载失败"));
      } finally {
        loading.detail = false;
      }
    }
    async function showPublishDiff(version) {
      if (!getApi().getPublishDiff) return;
      const previousVersionId = version.previousVersionId || versions.value.filter((item) => Number(item.versionId) < Number(version.versionId)).sort((left, right) => Number(right.versionId) - Number(left.versionId))[0]?.versionId;
      if (!previousVersionId) {
        ElMessage.info("当前版本没有上一版可对比");
        return;
      }
      loading.detail = true;
      try {
        const diff = await getApi().getPublishDiff({
          fromVersionId: previousVersionId,
          toVersionId: version.versionId
        });
        const sections = [
          { title: "场景", left: diff.fromScene, right: diff.toScene }
        ];
        for (const item of diff.feeDiffs || []) {
          const name = item.feeName || item.feeCode;
          sections.push({ title: name + " · 费目", left: item.fromFee, right: item.toFee });
          sections.push({ title: name + " · 规则", left: item.fromRules, right: item.toRules });
          sections.push({ title: name + " · 要素", left: item.fromVariables, right: item.toVariables });
        }
        for (const item of diff.ruleDiffs || []) {
          const name = item.ruleName || item.ruleCode;
          sections.push({ title: name + " · 规则配置", left: item.fromRule, right: item.toRule });
          sections.push({ title: name + " · 条件", left: item.fromConditions, right: item.toConditions });
          sections.push({ title: name + " · 阶梯", left: item.fromTiers, right: item.toTiers });
        }
        openComparison(
          "发布版本比对",
          sections,
          "版本 " + previousVersionId,
          "版本 " + (version.versionNo || version.versionId)
        );
      } catch (error) {
        ElMessage.error(errorMessage(error, "版本差异加载失败"));
      } finally {
        loading.detail = false;
      }
    }
    const simulationForm = reactive({
      versionId: void 0,
      billMonth: (/* @__PURE__ */ new Date()).toISOString().slice(0, 7),
      includeExplain: true,
      inputJson: '{\n  "bizNo": "DEMO-001"\n}'
    });
    const simulationResult = ref({});
    const simulationResultTab = ref("result");
    const selectedBatchSimulationIndex = ref(0);
    const completedSimulationIncludeExplain = ref(false);
    const hasSimulationResult = computed(() => Object.keys(simulationResult.value).length > 0);
    const batchSimulationRows = computed(() => {
      const records = simulationResult.value.records;
      if (!Array.isArray(records)) {
        return [];
      }
      return records.map((record) => ({
        record,
        result: record?.result && typeof record.result === "object" && !Array.isArray(record.result) ? record.result : {}
      }));
    });
    const batchSimulationAmountTotal = computed(() => batchSimulationRows.value.reduce(
      (total, row) => total + Number(row.result.amountTotal || 0),
      0
    ));
    const selectedSimulationEntry = computed(() => batchSimulationRows.value.length ? batchSimulationRows.value[selectedBatchSimulationIndex.value]?.record || batchSimulationRows.value[0].record : simulationResult.value);
    const selectedCalculationResult = computed(() => selectedSimulationEntry.value.result || {});
    const selectedSimulationExplain = computed(() => selectedSimulationEntry.value.explain || {});
    const selectedSimulationStatus = computed(() => selectedSimulationEntry.value.status || selectedSimulationEntry.value.record?.status);
    const selectedSimulationError = computed(() => selectedSimulationStatus.value === "FAILED" ? String(selectedSimulationEntry.value.errorMessage || selectedSimulationEntry.value.record?.errorMessage || "试算失败，请查看试算日志中的异常原因") : "");
    const hasSimulationExplain = computed(() => Object.keys(selectedSimulationExplain.value).length > 0);
    const displayedSimulationJson = computed(() => simulationResultTab.value === "response" ? simulationResult.value : simulationResultTab.value === "explain" ? selectedSimulationExplain.value : selectedCalculationResult.value);
    const displayedSimulationTitle = computed(() => ({
      result: "计算结果 JSON",
      explain: "规则解释 JSON",
      response: "完整响应 JSON"
    })[simulationResultTab.value]);
    function openSimulationResultDetail() {
      detailTitle.value = displayedSimulationTitle.value;
      detailJson.value = displayedSimulationJson.value;
      detailVisible.value = true;
    }
    const integrationExample = computed(() => {
      const sceneId = selectedSceneId.value || "<sceneId>";
      const versionId = simulationForm.versionId || activeVersionId.value || "<versionId>";
      const exampleFee = integrationExampleScope.value === "fee" ? selectedFee.value : void 0;
      const parsedInput = (() => {
        try {
          return JSON.parse(simulationForm.inputJson);
        } catch {
          return { bizNo: "ORDER-001", objectCode: "ORDER-001", quantity: 1 };
        }
      })();
      const isBatch = integrationExampleMode.value === "batch";
      const input = isBatch ? Array.isArray(parsedInput) ? parsedInput : [
        parsedInput,
        {
          ...parsedInput && typeof parsedInput === "object" ? parsedInput : {},
          bizNo: "ORDER-002",
          objectCode: "ORDER-002"
        }
      ] : Array.isArray(parsedInput) ? parsedInput[0] || {} : parsedInput;
      const payload = {
        sceneId,
        versionId,
        billMonth: simulationForm.billMonth || "2026-09",
        inputJson: JSON.stringify(input),
        includeExplain: false
      };
      if (exampleFee?.feeId) {
        payload.feeId = exampleFee.feeId;
      }
      const requestJson = JSON.stringify(payload, null, 2);
      const baseUrl = typeof window === "undefined" ? "http://127.0.0.1:8080" : window.location.origin;
      const endpointPath = isBatch ? "/cost/run/simulation/batch-execute" : "/cost/run/fee/calculate";
      const endpoint = `${baseUrl}${endpointPath}`;
      const shellBody = requestJson.replace(/'/g, "'\\''");
      const curl = [
        `curl -X POST ${endpoint}`,
        '  -H "Content-Type: application/json"',
        `  -d '${shellBody}'`
      ].join("\n");
      return {
        sceneName: selectedScene.value?.sceneName || "当前场景",
        sceneCode: selectedScene.value?.sceneCode || "-",
        scope: integrationExampleScope.value,
        mode: integrationExampleMode.value,
        modeName: isBatch ? "批量试算" : "同步计费",
        feeName: exampleFee?.feeName || "场景全部费目",
        feeCode: exampleFee?.feeCode || "ALL_FEES",
        endpointPath,
        requestJson,
        curl,
        params: [
          { name: "sceneId", required: "是", description: "场景主键，来自场景列表。" },
          { name: "versionId", required: "是", description: isBatch ? "受保护试算建议传要验证的配置版本；生产正式核算固定传生效版本。" : "生产调用传生效版本主键，禁止业务系统自行读取配置表。" },
          { name: "feeId", required: exampleFee?.feeId ? "当前示例已传" : "可选", description: "传入后只计算当前费目；不传则计算场景下全部费目。" },
          { name: "billMonth", required: "是", description: "账期，格式 yyyy-MM。" },
          { name: "inputJson", required: "是", description: isBatch ? "JSON 字符串，内容必须是业务对象数组；每条建议带唯一 bizNo。" : "业务真实数据 JSON 字符串，内容必须是对象，字段以生成的费目模板为准。" },
          { name: "includeExplain", required: "否", description: isBatch ? "是否把逐条规则解释写入试算结果；批量联调可按响应大小决定。" : "是否返回规则、要素和定价解释，联调阶段建议 true。" }
        ]
      };
    });
    function trialScopeLabel() {
      if (!trialFeeIds.value.length) return "全场景";
      const names = trialFeeIds.value.map((id) => fees.value.find((item) => String(item.feeId) === String(id))?.feeName || String(id));
      return (names.length === 1 ? "单费用：" : "多费用：") + names.join("、");
    }
    function openIntegrationExample() {
      if (!selectedSceneId.value) {
        ElMessage.warning("请先选择场景");
        return;
      }
      integrationExampleTab.value = "request";
      integrationExampleMode.value = "sync";
      integrationDialogVisible.value = true;
    }
    async function copyText(value) {
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(value);
        } else {
          const textarea = document.createElement("textarea");
          textarea.value = value;
          textarea.style.position = "fixed";
          textarea.style.opacity = "0";
          document.body.appendChild(textarea);
          textarea.select();
          document.execCommand("copy");
          textarea.remove();
        }
        ElMessage.success("示例已复制");
      } catch {
        ElMessage.error("复制失败，请手动选择文本");
      }
    }
    async function fillInputTemplate() {
      if (!selectedSceneId.value) return;
      loading.template = true;
      try {
        const template = await getApi().getInputTemplate(
          selectedSceneId.value,
          trialFeeIds.value.length ? trialFeeIds.value : void 0
        );
        const value = template.inputJson || template.sampleInputJson || template.template || template;
        if (simulationMode.value === "batch") {
          let parsedTemplate = value;
          if (typeof value === "string") {
            try {
              parsedTemplate = JSON.parse(value);
            } catch {
              parsedTemplate = {};
            }
          }
          const items = Array.isArray(parsedTemplate) ? parsedTemplate : [parsedTemplate];
          simulationForm.inputJson = JSON.stringify(items, null, 2);
        } else {
          simulationForm.inputJson = typeof value === "string" ? value : JSON.stringify(value, null, 2);
        }
        ElMessage.success("输入模板已生成");
      } catch (error) {
        ElMessage.error(errorMessage(error, "输入模板生成失败"));
      } finally {
        loading.template = false;
      }
    }
    function validateInputJson() {
      try {
        return JSON.parse(simulationForm.inputJson);
      } catch {
        throw new Error("输入数据不是合法 JSON");
      }
    }
    async function runSimulation() {
      if (!selectedSceneId.value) return;
      let parsed;
      try {
        parsed = validateInputJson();
      } catch (error) {
        ElMessage.error(error.message);
        return;
      }
      if (simulationMode.value === "batch" && !Array.isArray(parsed)) {
        ElMessage.warning("批量试算输入必须是 JSON 数组，每个数组项是一条业务数据");
        return;
      }
      if (simulationMode.value === "single" && (parsed === null || typeof parsed !== "object" || Array.isArray(parsed))) {
        ElMessage.warning("单条试算输入必须是 JSON 对象");
        return;
      }
      loading.running = true;
      try {
        const request = {
          sceneId: selectedSceneId.value,
          versionId: simulationForm.versionId || activeVersionId.value,
          feeIds: trialFeeIds.value.length ? trialFeeIds.value : void 0,
          billMonth: simulationForm.billMonth,
          inputJson: JSON.stringify(parsed),
          includeExplain: simulationForm.includeExplain
        };
        simulationResult.value = simulationMode.value === "batch" ? await getApi().executeSimulationBatch(request) : await getApi().executeSimulation(request);
        completedSimulationIncludeExplain.value = request.includeExplain;
        selectedBatchSimulationIndex.value = 0;
        simulationResultTab.value = "result";
        const failed = simulationMode.value === "batch" ? Number(simulationResult.value.failedCount || 0) > 0 : simulationResult.value.record?.status === "FAILED";
        if (failed) {
          ElMessage.error(simulationResult.value.record?.errorMessage || "批量试算存在失败，请查看日志中的异常原因");
        } else {
          ElMessage.success("试算完成，试算日志和结果已留存");
        }
        logQuery.pageNum = 1;
        logQuery.status = "";
        await loadBillingLogs();
      } catch (error) {
        ElMessage.error(errorMessage(error, "计费执行失败"));
      } finally {
        loading.running = false;
      }
    }
    function openComparison(title, sections, leftTitle = "基准版本", rightTitle = "目标版本") {
      comparisonTitle.value = title;
      comparisonSections.value = sections;
      comparisonLeftTitle.value = leftTitle;
      comparisonRightTitle.value = rightTitle;
      comparisonActive.value = "0";
      comparisonVisible.value = true;
    }
    async function compareBillingLogs() {
      if (selectedLogRows.value.length !== 2) return;
      const ids = selectedLogRows.value.map((row) => row.simulationId);
      loading.detail = true;
      try {
        const [left, right] = await Promise.all(ids.map((id) => getApi().getBillingLog(id)));
        openComparison("试算日志比对", [
          { title: "输入", left: left.input, right: right.input },
          { title: "要素", left: left.variables, right: right.variables },
          { title: "结果", left: left.result, right: right.result },
          { title: "解释", left: left.explain, right: right.explain },
          { title: "日志", left: left.record, right: right.record }
        ], `日志 ${ids[0]}`, `日志 ${ids[1]}`);
      } catch (error) {
        ElMessage.error(errorMessage(error, "试算日志比对加载失败"));
      } finally {
        loading.detail = false;
      }
    }
    function logFeeScope(row) {
      const labels = { ALL: "全场景", SINGLE: "单费用", MULTIPLE: "多费用" };
      const scope = labels[String(row.feeScope || "")];
      return scope ? scope + (row.feeName ? " · " + row.feeName : "") : "—";
    }
    function canSelectBillingLog(row) {
      return selectedLogRows.value.length < 2 || selectedLogRows.value.some((item) => item.simulationId === row.simulationId);
    }
    const logQuery = reactive({ pageNum: 1, pageSize: 20, status: "" });
    const billingLogs = ref([]);
    const billingLogTotal = ref(0);
    const simulationLogRecord = computed(() => simulationLogDetail.value.record || {});
    const simulationLogRows = computed(() => {
      const result = simulationLogDetail.value.result || {};
      if (Array.isArray(result.records)) return result.records;
      if (!simulationLogDetail.value.record) return [];
      const input = simulationLogDetail.value.input || {};
      return [{
        recordIndex: 1,
        bizNo: input.bizNo || input.biz_no || "",
        status: simulationLogRecord.value.status,
        errorMessage: simulationLogRecord.value.errorMessage,
        input,
        variables: simulationLogDetail.value.variables,
        explain: simulationLogDetail.value.explain,
        result
      }];
    });
    const simulationLogAmountTotal = computed(() => {
      const amount = Number(simulationLogDetail.value.result?.amountTotal);
      return Number.isFinite(amount) ? amount : simulationLogRows.value.reduce(
        (total, item) => total + Number(item.result?.amountTotal || 0),
        0
      );
    });
    function simulationInputFields(item) {
      const input = item?.input && typeof item.input === "object" && !Array.isArray(item.input) ? item.input : {};
      return Object.entries(input).map(([key, value]) => ({
        key,
        value: value === null || value === void 0 ? "-" : typeof value === "object" ? JSON.stringify(value, null, 2) : String(value)
      }));
    }
    function simulationFeeResults(item) {
      return Array.isArray(item?.result?.feeResults) ? item.result.feeResults : [];
    }
    async function loadBillingLogs() {
      loading.logs = true;
      try {
        const page = await getApi().listBillingLogs({
          ...logQuery,
          sceneId: selectedSceneId.value
        });
        selectedLogRows.value = [];
        billingLogs.value = page.rows;
        billingLogTotal.value = page.total;
      } catch (error) {
        ElMessage.error(errorMessage(error, "试算日志加载失败"));
      } finally {
        loading.logs = false;
      }
    }
    watch(bottomTab, (tab) => {
      if (tab === "logs") void loadBillingLogs();
    });
    async function showBillingLog(row) {
      loading.detail = true;
      try {
        simulationLogDetail.value = await getApi().getBillingLog(row.simulationId);
        simulationLogDialogVisible.value = true;
      } catch (error) {
        ElMessage.error(errorMessage(error, "试算日志详情加载失败"));
      } finally {
        loading.detail = false;
      }
    }
    function warnUnsavedPricing(event) {
      if (!pricingDirty.value) return;
      event.preventDefault();
      event.returnValue = "";
    }
    async function refreshWorkbench() {
      if (!await mayDiscardPricing()) return;
      await initialize();
    }
    onMounted(() => {
      window.addEventListener("beforeunload", warnUnsavedPricing);
      void initialize();
    });
    onBeforeUnmount(() => window.removeEventListener("beforeunload", warnUnsavedPricing));
    const __returned__ = { DICTIONARY_TYPES, props, injectedApi, workspaceRef, layoutMode, layoutStyle, isResizing, separatorProps, resetLayout, resolvedApi, rollbackSupported, getApi, loading, bootstrap, connected, dictionaryOptions, variableOptionCatalogs, optionCatalogTesting, sceneKeyword, scenes, selectedSceneId, fees, selectedFeeId, variables, feeVariableContracts, variableGroups, rules, versions, formulaOptions, feeGovernance, variableOptionMap, variableOptionPageMap, variableOptionLoading, variableOptionRequestIds, formulaKeyword, formulaDialogVisible, formulaFormRef, formulaForm, formulaTestInputJson, formulaTestResult, formulaEditorSections, formulaVersionDialogVisible, formulaVersions, formulaVersionFormula, centerTab, bottomTab, detailVisible, detailTitle, detailJson, simulationLogDialogVisible, simulationLogDetail, comparisonVisible, comparisonTitle, comparisonSections, comparisonLeftTitle, comparisonRightTitle, comparisonActive, selectedLogRows, precheckResult, trialFeeIds, simulationMode, integrationDialogVisible, integrationExampleTab, integrationExampleScope, integrationExampleMode, pricingMode, matrixDialogVisible, feeFormulaEditor, ruleFingerprint, matrixBaseline, matrixDeletedRuleIds, matrixDirty, pricingDirty, pricingBusy, selectedScene, selectedFee, allVariableCodes, allFeeCodes, formulaEditorValidation, variableMetaMap, feeVariableOptions, feeQuantityVariableOptions, orderedMatrixRows, activeVersionId, activeVersion, filteredScenes, filteredFormulas, formulaStats, formulaManagementSupported, masterWritePermissions, linkedVariableCodes, dictOptions, dictLabel, versionStatusText, ruleTypeText, variableSourceText, variableDataTypeText, variableTypeText, variableOptionSourceText, sceneTypeText, formulaReturnTypeText, formulaReferenceSummary, statusTagType, formatDateTime, formatSimulationAmount, simulationFeeSummary, errorMessage, conditionOperatorOptions, hasNonBlankValue, isOptionalStrictFiniteDecimal, loadAllPages, confirmAction, openJsonDetail, governanceSummary, confirmGovernedDelete, initialize, get sceneRequestId() {
      return sceneRequestId;
    }, set sceneRequestId(v) {
      sceneRequestId = v;
    }, get contextRequestId() {
      return contextRequestId;
    }, set contextRequestId(v) {
      contextRequestId = v;
    }, get rulesRequestId() {
      return rulesRequestId;
    }, set rulesRequestId(v) {
      rulesRequestId = v;
    }, get matrixRequestId() {
      return matrixRequestId;
    }, set matrixRequestId(v) {
      matrixRequestId = v;
    }, loadScenes, clearSceneContext, loadSceneContext, loadRules, mayDiscardPricing, selectScene, selectFee, sceneDialogVisible, sceneFormRef, sceneForm, sceneRules, resetObject, openSceneDialog, saveScene, deleteScene, feeDialogVisible, feeFormRef, feeForm, feeRules, feeVariableDialogVisible, feeVariableDialogLoading, feeVariableDraft, feeVariableKeyword, feeVariableAvailableSelection, feeVariableConfiguredSelection, feeVariableAvailable, feeVariableConfiguredRows, mergeFeeVariableContracts, isNumericVariable, openFeeDialog, saveFee, deleteFee, optionSourceText, onAvailableFeeVariableSelection, onConfiguredFeeVariableSelection, addFeeVariables, removeFeeVariables, moveFeeVariable, openFeeVariableDialog, saveFeeVariables, disableFee, variableDialogVisible, variableFormRef, variableForm, elementValueTypeOptions, businessMasterOptionCatalogs, formulaVariableOptions, formulaVariableCodes, formulaVariableValidation, variableRules, elementValueType, handleElementValueTypeChange, handleDictionarySourceChange, previewOptionCatalog, dictionaryCode, variablePayload, openVariableDialog, handleOptionSourceTypeChange, saveVariable, deleteVariable, groupDialogVisible, groupEditorVisible, groupFormRef, groupForm, groupRules, openGroupEditor, saveVariableGroup, deleteVariableGroup, ruleDialogVisible, ruleFormRef, ruleForm, rulePreviewInputJson, matrixRows, matrixSourceRules, matrixSaving, matrixOptionState, matrixColumns, matrixAdvancedRules, directFormulaRules, matrixPricingRules, pricingPathConflict, matrixExcludedVariableCount, matrixExcludedVariableSummary, ruleRules, conditionGroups, groupPricingRows, newCondition, newTier, openRuleDialog, buildRulePreviewInput, handleRuleTypeChange, variableName, loadVariableOptions, handleConditionVariableChange, handleConditionOptionSearch, handleMatrixOptionSearch, handleMatrixOptionLoadMore, handleConditionOperatorChange, buildRemoteVariableRequest, testRemoteVariable, previewRemoteVariable, refreshRemoteVariables, addCondition, addConditionGroup, removeConditionFromGroup, removeConditionGroup, addTier, removeTier, buildRulePayload, syncGroupedPricingConfig, setGroupPricingValue, validateRuleEditor, loadMatrixRuleSources, openRateMatrix, matrixConditionSummary, matrixPriceSummary, showRateMatrix, requestCloseMatrixDialog, addMatrixRow, generatedPricingCode, nextMatrixSortNo, moveMatrixRow, copyMatrixRow, validateMatrixPayload, saveRateMatrix, deleteMatrixRow, openMatrixAdvanced, resetPricingDraft, refreshFormulaAssets, formulaPricingSaved, saveRule, previewRule, deleteRule, formulaRules, ensureFormulaManagement, formatJsonValue, parseJsonObject, formulaSampleInput, fillFormulaSampleInput, formulaSampleVariableValue, seedFormulaTestVariable, clearFormulaTestResult, generateFormulaCode, openFormulaDialog, buildFormulaPayload, saveFormula, testFormula, deleteFormula, openFormulaVersions, showFormulaVersion, compareFormulaVersion, rollbackFormulaVersion, publishDialogVisible, publishFormRef, publishForm, publishRules, runPublishPrecheck, openPublishDialog, publishVersion, activateVersion, rollbackVersion, showPublishVersion, showPublishDiff, simulationForm, simulationResult, simulationResultTab, selectedBatchSimulationIndex, completedSimulationIncludeExplain, hasSimulationResult, batchSimulationRows, batchSimulationAmountTotal, selectedSimulationEntry, selectedCalculationResult, selectedSimulationExplain, selectedSimulationStatus, selectedSimulationError, hasSimulationExplain, displayedSimulationJson, displayedSimulationTitle, openSimulationResultDetail, integrationExample, trialScopeLabel, openIntegrationExample, copyText, fillInputTemplate, validateInputJson, runSimulation, openComparison, compareBillingLogs, logFeeScope, canSelectBillingLog, logQuery, billingLogs, billingLogTotal, simulationLogRecord, simulationLogRows, simulationLogAmountTotal, simulationInputFields, simulationFeeResults, loadBillingLogs, showBillingLog, warnUnsavedPricing, refreshWorkbench, get Coin() {
      return Coin;
    }, get CopyDocument() {
      return CopyDocument;
    }, get Connection() {
      return Connection;
    }, get Delete() {
      return Delete;
    }, get DocumentChecked() {
      return DocumentChecked;
    }, get Edit() {
      return Edit;
    }, get Link() {
      return Link;
    }, get Plus() {
      return Plus;
    }, get Promotion() {
      return Promotion;
    }, get Refresh() {
      return Refresh;
    }, get Search() {
      return Search;
    }, get Setting() {
      return Setting;
    }, get Tickets() {
      return Tickets;
    }, get VideoPlay() {
      return VideoPlay;
    }, get View() {
      return View;
    }, get Warning() {
      return Warning;
    }, FormulaCalculatorEditor, JsonEditor, JsonDiffViewer, RateMatrixEditor, FeePricingFormula };
    Object.defineProperty(__returned__, "__isScriptSetup", { enumerable: false, value: true });
    return __returned__;
  }
});
export {
  stdin_default as default
};

</script>
<style scoped>

.log-error { color: var(--el-color-danger); }
.comparison-tabs { max-height: 75vh; overflow: auto; }
.cost-lite-workbench,
.cost-lite-workbench *,
.cost-lite-workbench *::before,
.cost-lite-workbench *::after {
  box-sizing: border-box;
}

.cost-lite-workbench {
  --line: #d8dee8;
  --line-strong: #b8c2d0;
  --surface: #ffffff;
  --surface-soft: #f5f7fa;
  --surface-active: #eef6ff;
  --text: #1f2937;
  --muted: #667085;
  --primary: #2563eb;
  width: 100%;
  min-width: 0;
  min-height: min(760px, 100dvh);
  padding: 14px;
  color: var(--text);
  background: #edf1f5;
  box-sizing: border-box;
  container: workbench / inline-size;
}

.workbench-header,
.work-panel,
.runtime-band {
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--surface);
}

.workbench-header {
  margin-bottom: 12px;
}

.header-main {
  min-height: 66px;
  padding: 12px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  flex-wrap: wrap;
}

.header-main > div:first-child { min-width: 0; flex: 1 1 360px; }
.header-actions { flex-wrap: wrap; margin-left: auto; }
.header-meta > span { min-width: 0; overflow-wrap: anywhere; }

.header-main h1 {
  margin: 0 0 7px;
  font-size: 20px;
  line-height: 1.2;
  letter-spacing: 0;
}

.header-meta,
.header-actions,
.panel-title,
.panel-actions,
.panel-header-actions,
.rule-heading,
.rule-meta,
.simulation-toolbar,
.simulation-actions,
.runtime-table-toolbar,
.linked-tags,
.editor-section-header,
.dialog-toolbar {
  display: flex;
  align-items: center;
  gap: 9px;
}

.header-meta {
  flex-wrap: wrap;
  color: var(--muted);
  font-size: 12px;
}

.connection-state {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.state-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #d92d20;
}

.connection-state.online .state-dot {
  background: #16a34a;
}

.version-strip {
  min-height: 54px;
  padding: 8px 12px;
  display: flex;
  align-items: stretch;
  gap: 8px;
  overflow-x: auto;
  border-top: 1px solid var(--line);
  background: var(--surface-soft);
}

.strip-label {
  min-width: 46px;
  display: grid;
  place-items: center;
  color: var(--muted);
  font-size: 12px;
}

.version-item {
  min-width: 145px;
  padding: 7px 9px;
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 2px 8px;
  border: 1px solid var(--line);
  border-radius: 4px;
  color: var(--text);
  background: var(--surface);
  text-align: left;
  cursor: pointer;
}

.version-item strong,
.version-item small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.version-item small {
  color: var(--muted);
  font-size: 11px;
}

.version-item-actions {
  min-width: 0;
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
}

.version-item.active {
  border-color: #60a5fa;
  background: var(--surface-active);
}

.workspace-toolbar {
  min-height: 32px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  color: var(--muted);
  font-size: 12px;
}

.configuration-grid {
  display: grid;
  min-width: 0;
  gap: 0;
}

.layout-wide .scene-panel,
.layout-medium .scene-panel { grid-column: 1; grid-row: 1; }
.layout-wide .master-panel,
.layout-medium .master-panel { grid-column: 3; grid-row: 1; }
.layout-wide .rule-panel { grid-column: 5; grid-row: 1; }
.layout-medium .rule-panel { grid-column: 1 / -1; grid-row: 3; }
.scene-resizer { grid-column: 2; grid-row: 1; }
.master-resizer { grid-column: 4; grid-row: 1; }
.rows-resizer { grid-column: 1 / -1; grid-row: 2; }

.workspace-resizer {
  min-width: 0;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  cursor: col-resize;
  touch-action: none;
  user-select: none;
}

.workspace-resizer > span {
  width: 3px;
  height: 42px;
  border-radius: 4px;
  background: var(--line-strong);
  pointer-events: none;
}

.workspace-resizer:hover,
.workspace-resizer:focus-visible { background: #dce8fb; }
.workspace-resizer:focus-visible { outline: 2px solid var(--primary); outline-offset: -2px; }
.workspace-resizer:hover > span,
.workspace-resizer:focus-visible > span { background: var(--primary); }
.workspace-resizer-horizontal { cursor: row-resize; }
.workspace-resizer-horizontal > span { width: 48px; height: 3px; }
.height-resizer { height: 16px; margin-bottom: 2px; }
.is-resizing { user-select: none; }

.layout-narrow {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-bottom: 12px;
}

.layout-narrow .scene-panel { min-height: 260px; }
.layout-narrow .master-panel { min-height: 320px; }
.layout-narrow .rule-panel { min-height: 460px; }

.rule-panel {
  container: pricing / inline-size;
}

.work-panel {
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.panel-header {
  min-height: 50px;
  padding: 8px 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  border-bottom: 1px solid var(--line);
  flex-shrink: 0;
}

.panel-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.matrix-safety-note {
  margin: 0 12px 10px;
}

.fee-pricing-content {
  flex: 1;
  overflow: auto;
  min-height: 0;
}

.pricing-tabs ::v-deep .el-tabs__nav-wrap { padding: 0 12px; }
.matrix-summary-toolbar,
.matrix-summary-heading,
.matrix-summary-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.matrix-summary-toolbar {
  justify-content: space-between;
  flex-wrap: wrap;
  padding: 14px 12px 10px;
}
.matrix-summary-heading { min-width: 0; flex-wrap: wrap; }
.matrix-summary-actions { flex-wrap: wrap; }
.matrix-summary-heading span,
.matrix-summary-note { color: var(--muted); font-size: 12px; }
.matrix-summary-table { margin: 0 12px; width: calc(100% - 24px); }
.matrix-summary-table ::v-deep .el-table__cell { vertical-align: top; }
.matrix-summary-table ::v-deep .cell {
  white-space: normal;
  overflow-wrap: anywhere;
  word-break: normal;
  line-height: 1.6;
}
.matrix-summary-cards { display: none; }
.matrix-summary-empty { display: none; }
.matrix-summary-note { margin: 8px 12px 14px; }
.matrix-dialog { max-width: calc(100vw - 24px); }
.cost-lite-workbench ::v-deep .matrix-dialog .el-dialog__body {
  max-height: 81vh;
  overflow: auto;
}
.cost-lite-workbench ::v-deep .matrix-dialog .el-dialog__footer {
  border-top: 1px solid var(--line);
}
.pricing-legacy { margin: 4px 12px 12px; }
.legacy-add-button { margin-top: 12px; }

.panel-title {
  min-width: 0;
  font-weight: 600;
}

.panel-icon,
.tab-icon {
  width: 17px;
  height: 17px;
  color: #475467;
}

.tab-icon {
  margin-right: 5px;
  vertical-align: -3px;
}

.panel-filter {
  padding: 10px 12px;
  border-bottom: 1px solid var(--line);
  flex-shrink: 0;
}

.scene-list,
.master-list,
.rule-list {
  min-height: 0;
  flex: 1;
  overflow: auto;
}

.scene-row,
.master-row {
  width: 100%;
  min-height: 106px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
  border: 0;
  border-bottom: 1px solid #e9edf2;
  color: var(--text);
  background: #fff;
  text-align: left;
  cursor: pointer;
}

.scene-row:hover,
.master-row:hover,
.scene-row.selected,
.master-row.selected {
  background: var(--surface-active);
}

.scene-row.selected,
.master-row.selected {
  box-shadow: inset 3px 0 0 var(--primary);
}

.scene-row-main,
.master-row-content,
.scene-row-side {
  min-width: 0;
  display: flex;
}

.scene-row-main,
.master-row-content {
  flex: none;
  flex-direction: column;
  gap: 5px;
}

.scene-row-main strong,
.scene-row-main small,
.master-row-content strong,
.master-row-content small,
.row-summary {
  white-space: normal;
  overflow-wrap: anywhere;
  line-height: 1.5;
}

.scene-row-main small,
.master-row-content small,
.row-summary,
.cell-subtitle,
.rule-meta,
.rule-row p,
.linked-tags > span,
.linked-tags > small,
.empty-inline {
  color: var(--muted);
  font-size: 12px;
}

.scene-row-side,
.master-row-footer {
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-direction: row;
  gap: 8px;
}

.row-actions {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 4px;
}

.row-actions ::v-deep .el-button { min-width: 28px; min-height: 28px; padding: 4px; }
.row-actions ::v-deep .el-button + .el-button,
.header-actions ::v-deep .el-button + .el-button,
.panel-actions ::v-deep .el-button + .el-button,
.matrix-summary-actions ::v-deep .el-button + .el-button { margin-left: 0; }

.master-toolbar {
  min-height: 48px;
  padding: 8px 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  flex-shrink: 0;
  gap: 8px;
  border-bottom: 1px solid var(--line);
  background: var(--surface-soft);
}
.master-toolbar > span { color: var(--muted); font-size: 12px; }
.master-toolbar .panel-actions { flex-wrap: wrap; gap: 6px; }

.master-row-title {
  display: block;
}

.tab-header {
  display: block;
  padding: 0 12px;
}

.master-tabs {
  min-width: 0;
  flex: 1;
}

.master-tabs ::v-deep .el-tabs__header {
  margin: 0;
}
.master-tabs ::v-deep .el-tabs__item { height: 50px; padding: 0 8px; }
.master-tabs ::v-deep .el-tabs__nav-wrap::after { height: 0; }

.master-tabs ::v-deep .el-tabs__content {
  display: none;
}

.variable-table-wrap {
  min-height: 0;
  flex: 1;
  padding: 10px;
}

.formula-list {
  min-height: 0;
  flex: 1;
  overflow: auto;
}

.formula-summary {
  padding: 10px 12px;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  border-bottom: 1px solid var(--line);
  background: var(--surface-soft);
}

.formula-summary > div {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.formula-summary span {
  color: var(--muted);
  font-size: 11px;
}

.formula-summary strong {
  font-size: 16px;
  line-height: 1;
}

.formula-filter {
  padding-top: 8px;
  padding-bottom: 8px;
}

.formula-support-tip {
  margin: 0 12px 8px;
  padding: 8px 10px;
  color: #92400e;
  border: 1px solid #f3d19e;
  border-radius: 4px;
  background: #fdf6ec;
  font-size: 12px;
  line-height: 1.45;
}

.formula-row {
  min-height: 116px;
  padding: 11px 12px;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: space-between;
  gap: 10px;
  border-bottom: 1px solid #e9edf2;
}

.formula-row:hover {
  background: #fafcff;
}

.formula-row-main {
  min-width: 0;
  flex: 1;
}

.formula-heading,
.formula-meta,
.formula-version-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
}

.formula-heading strong {
  min-width: 0;
  overflow-wrap: anywhere;
}

.formula-meta {
  margin: 6px 0;
  color: var(--muted);
  font-size: 11px;
}

.formula-meta > span { min-width: 0; overflow-wrap: anywhere; }

.formula-meta span + span::before {
  margin-right: 7px;
  color: #c0c7d1;
  content: "|";
}

.formula-business,
.formula-expression {
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  line-height: 1.5;
}

.formula-business {
  color: var(--text);
  font-size: 12px;
}

.formula-expression {
  color: var(--muted);
  font-family: Consolas, "Courier New", monospace;
  font-size: 11px;
}

.formula-row-actions {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 2px;
}

.fee-context {
  padding: 11px 12px;
  display: grid;
  gap: 8px;
  border-bottom: 1px solid var(--line);
  background: var(--surface-soft);
  flex-shrink: 0;
}

.fee-context > div:first-child {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8px;
  overflow-wrap: anywhere;
}

.fee-context > div:first-child span {
  color: var(--muted);
  font-size: 12px;
}

.linked-tags {
  min-width: 0;
  flex-wrap: wrap;
}

.linked-tags ::v-deep .el-tag { max-width: 100%; height: auto; min-height: 20px; white-space: normal; }
.linked-tags ::v-deep .el-tag__content { min-width: 0; overflow-wrap: anywhere; white-space: normal; }

.rule-row {
  min-height: 112px;
  padding: 12px;
  display: flex;
  justify-content: space-between;
  gap: 12px;
  border-bottom: 1px solid #e9edf2;
}

.rule-row:hover {
  background: #fafcff;
}

.rule-row-main {
  min-width: 0;
  flex: 1;
}

.rule-heading,
.rule-meta {
  flex-wrap: wrap;
}

.rule-meta {
  margin: 8px 0 6px;
}

.rule-meta span + span::before {
  margin-right: 9px;
  color: #c0c7d1;
  content: "|";
}

.rule-row p {
  margin: 0;
  line-height: 1.5;
}

.rule-row-actions {
  display: flex;
  align-items: flex-start;
  gap: 6px;
}

.runtime-band {
  padding: 0 14px 14px;
}

.runtime-tabs ::v-deep .el-tabs__header {
  margin-bottom: 12px;
}

.simulation-layout {
  display: grid;
  grid-template-columns: minmax(480px, 1.35fr) minmax(320px, 0.9fr);
  gap: 14px;
}

.simulation-form,
.result-preview {
  min-width: 0;
}

.simulation-toolbar {
  margin-bottom: 10px;
  flex-wrap: wrap;
}

.simulation-toolbar .el-select {
  width: 230px;
}

.simulation-actions {
  margin-top: 10px;
  justify-content: flex-end;
}

.simulation-scope-note {
  margin-top: 8px;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.5;
}

.result-preview {
  min-height: 360px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface);
  overflow: hidden;
  container-type: inline-size;
}

.preview-header {
  min-height: 46px;
  padding: 0 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: var(--text);
  border-bottom: 1px solid var(--line);
}

.batch-result-summary {
  padding: 10px 12px;
  color: var(--text);
  background: var(--surface-soft);
  border-bottom: 1px solid var(--line);
}

.batch-result-summary-header,
.batch-result-row {
  display: grid;
  align-items: center;
  gap: 8px;
}

.batch-result-summary-header {
  grid-template-columns: minmax(0, 1fr) auto;
  margin-bottom: 8px;
  font-size: 12px;
  color: var(--muted);
}

.batch-result-summary-header strong {
  color: var(--text);
  font-size: 14px;
}

.batch-result-list {
  max-height: 148px;
  overflow: auto;
}

.batch-result-row {
  grid-template-columns: minmax(80px, 0.8fr) auto minmax(110px, 1.5fr) auto;
  width: 100%;
  min-height: 36px;
  padding: 5px 6px;
  border: 0;
  border-top: 1px solid var(--line);
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}

.batch-result-row:hover,
.batch-result-row.is-active {
  background: var(--surface-active);
}

.batch-result-row:focus-visible {
  outline: 2px solid var(--primary);
  outline-offset: -2px;
}

.batch-result-biz-no,
.batch-result-fees {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.batch-result-fees {
  color: var(--muted);
}

.batch-result-fees.is-error {
  color: #b42318;
}

.batch-result-amount {
  color: #15803d;
  text-align: right;
}

.single-result-summary {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--line);
  background: var(--surface-soft);
  color: var(--muted);
  font-size: 12px;
}

.single-result-summary strong {
  margin-left: auto;
  color: var(--text);
  font-size: 16px;
}

.result-preview-error {
  margin: 10px 12px 0;
  width: auto;
}

.result-preview-tabs {
  min-width: 0;
  padding: 0 12px 12px;
}

.result-preview-tabs ::v-deep .el-tabs__header {
  margin-bottom: 10px;
}

.result-preview-tabs ::v-deep .el-tabs__content {
  min-width: 0;
}

.result-preview-description {
  margin: 0 0 8px;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.5;
}

@container (max-width: 440px) {
  .batch-result-row {
    grid-template-columns: minmax(0, 1fr) auto;
  }
  .batch-result-fees {
    grid-column: 1;
  }
  .batch-result-amount {
    grid-column: 2;
  }
}

.json-detail pre {
  margin: 0;
  padding: 12px;
  overflow: auto;
  font-family: Consolas, "Courier New", monospace;
  font-size: 12px;
  line-height: 1.55;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.simulation-log-summary {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px 18px;
  margin-bottom: 14px;
  color: var(--muted);
  font-size: 12px;
}

.simulation-log-summary strong {
  margin-left: auto;
  color: var(--text);
  font-size: 15px;
}

.simulation-log-expanded {
  display: grid;
  gap: 16px;
  padding: 4px 8px 8px 32px;
}

.simulation-log-expanded h3 {
  margin: 0 0 8px;
  font-size: 13px;
}

.simulation-log-value {
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-family: Consolas, "Courier New", monospace;
  font-size: 12px;
}

.simulation-log-error { margin-top: 10px; }

.simulation-log-dialog ::v-deep .el-dialog__body { padding-top: 8px; }

.runtime-table-toolbar {
  min-height: 36px;
  margin-bottom: 10px;
  justify-content: flex-end;
}

.runtime-table-toolbar > span {
  margin-right: auto;
  color: var(--muted);
  font-size: 12px;
}

.runtime-band .el-pagination {
  margin-top: 10px;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 6px;
  white-space: normal;
}

.fee-variable-config {
  margin-top: 14px;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 112px minmax(0, 1fr);
  gap: 12px;
  align-items: center;
}

.fee-variable-pane {
  min-width: 0;
  border: 1px solid var(--line);
  border-radius: 4px;
  overflow: hidden;
}

.fee-variable-pane-header {
  min-height: 42px;
  padding: 0 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  background: var(--surface-soft);
  border-bottom: 1px solid var(--line);
}

.fee-variable-pane-header span {
  color: var(--muted);
  font-size: 12px;
}

.fee-variable-transfer-actions {
  display: grid;
  gap: 10px;
}

.fee-variable-transfer-actions .el-button {
  width: 100%;
  margin-left: 0;
}

.dialog-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 16px;
}

.option-catalog-control {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-width: 0;
}

.option-catalog-control > ::v-deep .el-select,
.option-catalog-control > ::v-deep .el-input {
  flex: 1;
  width: auto;
  min-width: 0;
}

.dialog-grid .span-2 {
  grid-column: 1 / -1;
}

.remote-editor-actions {
  display: flex;
  gap: 8px;
  margin: -2px 0 4px;
}

.dialog-grid ::v-deep .el-select,
.dialog-grid ::v-deep .el-input-number {
  width: 100%;
}

.dialog-toolbar {
  margin-bottom: 10px;
  justify-content: flex-end;
}

.editor-section {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid var(--line);
}

.formula-editor-form {
  margin-top: 0;
}

.formula-editor-meta {
  display: grid;
  grid-template-columns: minmax(280px, 0.38fr) minmax(0, 1fr);
  align-items: start;
  gap: 0 14px;
}

.formula-editor-meta ::v-deep .el-form-item { margin-bottom: 12px; }
.formula-name-field { max-width: 440px; }

.formula-editor-workbench {
  display: grid;
  grid-template-columns: minmax(0, 1.45fr) minmax(330px, 0.85fr);
  align-items: start;
  gap: 16px;
}

.formula-editor-main { min-width: 0; }
.formula-editor-section-heading { display: flex; align-items: baseline; flex-wrap: wrap; gap: 8px; margin: 2px 0 8px; }
.formula-editor-section-heading strong { color: #344054; font-size: 13px; }
.formula-editor-section-heading span { color: #98a2b3; font-size: 11px; }
.formula-expression-field { margin-bottom: 0; }

.formula-editor-sample {
  display: grid;
  min-width: 0;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: #f8fafc;
}

.formula-editor-sample-heading,
.formula-sample-result-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.formula-editor-sample-heading > div { display: grid; gap: 3px; }
.formula-editor-sample-heading strong,
.formula-sample-result-heading strong { color: #344054; font-size: 13px; }
.formula-editor-sample-heading span,
.formula-sample-result-heading > span { color: #98a2b3; font-size: 11px; line-height: 1.5; }
.formula-sample-result { min-height: 152px; padding: 10px; border: 1px solid #e4e7ec; border-radius: 6px; background: #fff; }
.formula-sample-result-heading { min-height: 24px; margin-bottom: 8px; }
.formula-sample-result ::v-deep .el-empty { padding: 10px 0; }
.formula-sample-run { width: 100%; }

.formula-editor-options {
  margin-top: 12px;
  border-top: 0;
}

.formula-advanced-grid {
  padding: 4px 8px 0;
}

:global(.formula-asset-dialog.el-dialog) {
  max-width: calc(100vw - 24px);
}

:global(.formula-asset-dialog .el-dialog__body) {
  max-height: 74vh;
  overflow: auto;
}

@media (max-width: 1040px) {
  .formula-editor-workbench { grid-template-columns: minmax(0, 1fr); }
}

@media (max-width: 760px) {
  .formula-editor-meta { grid-template-columns: minmax(0, 1fr); }
  .formula-name-field { max-width: none; }
  .formula-editor-sample-heading { align-items: flex-start; }
  .formula-editor-sample-heading > div { min-width: 0; }
}

.formula-test-result pre {
  margin: 0;
  max-height: 220px;
  padding: 10px;
  overflow: auto;
  color: #166534;
  font-family: Consolas, "Courier New", monospace;
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.formula-version-head {
  justify-content: space-between;
  margin-bottom: 10px;
}

.formula-version-head > div {
  min-width: 0;
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8px;
}

.formula-version-head > div span {
  color: var(--muted);
  font-size: 12px;
}

.editor-section-header {
  margin-bottom: 9px;
  justify-content: space-between;
  align-items: flex-start;
}

.editor-section-header > div:first-child {
  min-width: 0;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.editor-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.condition-group-note {
  color: var(--muted);
  font-size: 12px;
  font-weight: 400;
}

.condition-groups {
  display: grid;
  gap: 10px;
}

.condition-group {
  padding: 10px;
  border: 1px solid var(--line);
  border-radius: 4px;
  background: var(--surface-soft);
}

.condition-group-header {
  min-height: 28px;
  margin-bottom: 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.condition-group-header > div:first-child {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.condition-group ::v-deep .el-table {
  background: var(--surface);
}

.group-pricing-table ::v-deep .el-input-number {
  width: 100%;
}

.editor-section ::v-deep .el-select,
.editor-section ::v-deep .el-input-number {
  width: 100%;
}

.json-detail {
  max-height: 620px;
  position: relative;
  border: 1px solid var(--line);
  border-radius: 4px;
  background: var(--surface-soft);
  overflow: auto;
}

.integration-context {
  margin-bottom: 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.integration-context > div:first-child {
  min-width: 0;
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.integration-context span,
.integration-context small,
.integration-code-toolbar span {
  color: var(--muted);
  font-size: 12px;
}

.integration-context strong {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.integration-tabs {
  margin-top: 14px;
}

.integration-code-toolbar {
  min-height: 28px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.integration-code {
  min-height: 150px;
  margin: 0;
  padding: 14px;
  border: 1px solid var(--line);
  border-radius: 4px;
  color: #e5eefc;
  background: #172033;
  font: 12px/1.65 Consolas, "Courier New", monospace;
  white-space: pre-wrap;
  word-break: break-word;
  overflow: auto;
}

.integration-params {
  margin-top: 14px;
}

.integration-section-title {
  margin-bottom: 8px;
  font-weight: 600;
}

.cost-lite-workbench ::v-deep .el-overlay-dialog {
  overflow: auto;
}

.cost-lite-workbench ::v-deep .el-dialog__body {
  max-height: 70vh;
  overflow: auto;
}

.detail-icon {
  width: 18px;
  height: 18px;
  position: absolute;
  top: 12px;
  right: 12px;
  color: #d97706;
}

.workbench-narrow .header-main { align-items: flex-start; flex-direction: column; }
.workbench-narrow .header-main > div:first-child { flex: none; }
.workbench-narrow .header-actions { width: 100%; margin-left: 0; }

@container workbench (max-width: 900px) {
  .simulation-layout { grid-template-columns: minmax(0, 1fr); }
}

@media (max-width: 900px) {

  .dialog-grid {
    grid-template-columns: 1fr;
  }

  .dialog-grid .span-2 {
    grid-column: auto;
  }

  .fee-variable-config {
    grid-template-columns: 1fr;
  }

  .fee-variable-transfer-actions {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .integration-context {
    align-items: flex-start;
    flex-direction: column;
  }

  .formula-summary {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .formula-row {
    flex-direction: column;
  }

  .formula-row-actions {
    width: 100%;
    justify-content: flex-end;
  }

  .simulation-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .simulation-actions .el-button {
    width: 100%;
    min-width: 0;
    margin-left: 0;
  }

  .simulation-actions .el-button:last-child {
    grid-column: 1 / -1;
  }
}

@container pricing (max-width: 640px) {
  .matrix-summary-table { display: none; }

  .matrix-summary-cards {
    display: grid;
    gap: 0;
    margin: 0 12px;
    border-top: 1px solid var(--line);
  }

  .matrix-summary-card {
    min-width: 0;
    padding: 10px 0;
    display: grid;
    gap: 7px;
    border-bottom: 1px solid var(--line);
  }

  .matrix-summary-card-condition {
    color: var(--text);
    font-size: 12px;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  .matrix-summary-card-details {
    min-width: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    color: var(--muted);
    font-size: 12px;
  }

  .matrix-summary-card-details > span { min-width: 0; overflow-wrap: anywhere; }
  .matrix-summary-card-details ::v-deep .el-tag { flex-shrink: 0; }
  .matrix-summary-empty { display: flex; }
}

</style>
