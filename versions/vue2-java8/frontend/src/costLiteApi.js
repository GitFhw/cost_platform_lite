const COST_LITE_API_KEY = Symbol("cost-lite-api");
const COST_LITE_PERMISSION_KEY = Symbol("cost-lite-permission");
function isRecord(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
function responseBody(response) {
  if (isRecord(response) && "data" in response && "config" in response && "headers" in response) {
    return response.data;
  }
  return response;
}
function assertSuccess(body) {
  if (!isRecord(body)) {
    return;
  }
  if (typeof body.status === "number" && body.status !== 1) {
    throw new Error(body.error || body.statusText || "轻量计费接口调用失败");
  }
  if (typeof body.code === "number" && ![0, 200].includes(body.code)) {
    throw new Error(body.msg || body.message || "轻量计费接口调用失败");
  }
}
function payloadOf(response) {
  const body = responseBody(response);
  assertSuccess(body);
  if (!isRecord(body)) {
    return body;
  }
  if (typeof body.status === "number") {
    return body.data;
  }
  if (typeof body.code === "number" && "data" in body) {
    return body.data;
  }
  return body;
}
function recordOf(response) {
  const payload = payloadOf(response);
  return isRecord(payload) ? payload : {};
}
function arrayOf(response) {
  const payload = payloadOf(response);
  if (Array.isArray(payload)) {
    return payload.filter(isRecord);
  }
  if (isRecord(payload)) {
    const candidates = [payload.rows, payload.records, payload.list, payload.items];
    const rows = candidates.find(Array.isArray);
    return Array.isArray(rows) ? rows.filter(isRecord) : [];
  }
  return [];
}
function pageOf(response) {
  const body = responseBody(response);
  assertSuccess(body);
  const payload = payloadOf(body);
  const pageSource = isRecord(payload) ? payload : isRecord(body) ? body : {};
  const directRows = Array.isArray(payload) ? payload : void 0;
  const rows = directRows ?? [pageSource.rows, pageSource.records, pageSource.list, pageSource.items].find(Array.isArray);
  const bodyRows = isRecord(body) && Array.isArray(body.rows) ? body.rows : void 0;
  const normalizedRows = (rows || bodyRows || []).filter(isRecord);
  const explicitTotal = pageSource.total ?? (isRecord(body) ? body.total : void 0);
  const rawTotal = explicitTotal ?? normalizedRows.length;
  const total = Number(rawTotal);
  const explicitHasMore = pageSource.hasMore ?? pageSource.hasNext ?? (isRecord(body) ? body.hasMore ?? body.hasNext : void 0);
  const explicitOptionSnapshot = pageSource.hasOptionSnapshot ?? (isRecord(body) ? body.hasOptionSnapshot : void 0);
  const hasPageMetadata = explicitTotal !== void 0 || typeof explicitHasMore === "boolean";
  const hasMore = typeof explicitHasMore === "boolean" ? explicitHasMore : Number.isFinite(total) && total > normalizedRows.length;
  return {
    rows: normalizedRows,
    total: Number.isFinite(total) ? total : normalizedRows.length,
    hasMore,
    hasPageMetadata,
    hasOptionSnapshot: typeof explicitOptionSnapshot === "boolean" ? explicitOptionSnapshot : void 0
  };
}
function cleanParams(params) {
  if (!params) {
    return void 0;
  }
  const cleaned = Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== void 0 && value !== null && value !== "")
  );
  return Object.keys(cleaned).length ? cleaned : void 0;
}
function joinPath(basePath, path) {
  const base = `/${basePath}`.replace(/\/{2,}/g, "/").replace(/\/$/, "");
  const suffix = `/${path}`.replace(/\/{2,}/g, "/");
  return `${base}${suffix}`.replace(/\/{2,}/g, "/");
}
function createCostLiteApi(transport, options = {}) {
  const basePath = options.basePath || "/cost";
  const request = (method, path, params, data) => transport({ method, url: joinPath(basePath, path), params: cleanParams(params), data });
  const getRecord = async (path, params) => recordOf(await request("GET", path, params));
  const getArray = async (path, params) => arrayOf(await request("GET", path, params));
  const getPage = async (path, params) => pageOf(await request("GET", path, params));
  const send = async (method, path, data) => payloadOf(await request(method, path, void 0, data));
  return {
    health: () => getRecord("/lite/health"),
    bootstrap: () => getRecord("/lite/bootstrap"),
    listDictionaries: async (dictTypes) => recordOf(await request(
      "GET",
      "/dictionary/options",
      { types: dictTypes.join(",") }
    )),
    listScenes: (params) => getPage("/scene/list", params),
    getScene: (sceneId) => getRecord(`/scene/${sceneId}`),
    getSceneGovernance: (sceneId) => getRecord(`/scene/governance/${sceneId}`),
    createScene: (data) => send("POST", "/scene", data),
    copyScene: async (data) => recordOf(await request("POST", "/scene/copy", void 0, data)),
    updateScene: (data) => send("PUT", "/scene", data),
    deleteScenes: (sceneIds) => send("DELETE", `/scene/${sceneIds.join(",")}`),
    listFees: (sceneId, params) => getPage(
      "/fee/list",
      { ...params, sceneId }
    ),
    getFee: (feeId) => getRecord(`/fee/${feeId}`),
    getFeeGovernance: (feeId) => getRecord(`/fee/governance/${feeId}`),
    listFeeVariables: (feeId) => getArray(`/fee/${feeId}/variables`),
    replaceFeeVariables: (feeId, data) => send("PUT", `/fee/${feeId}/variables`, data),
    createFee: (data) => send("POST", "/fee", data),
    updateFee: (data) => send("PUT", "/fee", data),
    disableFees: (feeIds) => send("PUT", `/fee/disable/${feeIds.join(",")}`),
    deleteFees: (feeIds) => send("DELETE", `/fee/${feeIds.join(",")}`),
    listVariables: (sceneId, params) => getPage(
      "/variable/list",
      { ...params, sceneId }
    ),
    getVariable: (variableId) => getRecord(`/variable/${variableId}`),
    getVariableGovernance: (variableId) => getRecord(`/variable/governance/${variableId}`),
    createVariable: (data) => send("POST", "/variable", data),
    copyVariable: async (data) => recordOf(await request("POST", "/variable/copy", void 0, data)),
    updateVariable: (data) => send("PUT", "/variable", data),
    deleteVariables: (variableIds) => send("DELETE", `/variable/${variableIds.join(",")}`),
    listOptionCatalogs: (params) => getArray("/variable/options/catalogs", params),
    previewOptionCatalog: (catalogCode, params) => getPage(
      `/variable/options/catalogs/${encodeURIComponent(catalogCode)}/options`,
      params
    ),
    listVariableOptions: (variableId, params) => getPage(
      "/variable/options",
      { ...params, variableId }
    ),
    testRemoteVariable: async (data) => recordOf(await request(
      "POST",
      "/variable/remote/test",
      void 0,
      data
    )),
    previewRemoteVariable: async (data) => recordOf(await request(
      "POST",
      "/variable/remote/preview",
      void 0,
      data
    )),
    refreshRemoteVariables: async (sceneId) => recordOf(await request(
      "POST",
      "/variable/remote/refresh",
      void 0,
      sceneId === void 0 ? {} : { sceneId }
    )),
    listVariableGroups: (sceneId) => getArray(
      "/variable/group/list",
      { sceneId }
    ),
    createVariableGroup: (data) => send("POST", "/variable/group", data),
    updateVariableGroup: (data) => send("PUT", "/variable/group", data),
    deleteVariableGroups: (groupIds) => send(
      "DELETE",
      `/variable/group/${groupIds.join(",")}`
    ),
    listRules: (sceneId, feeId, params) => getPage(
      "/rule/list",
      { ...params, sceneId, feeId }
    ),
    getRule: (ruleId) => getRecord(`/rule/${ruleId}`),
    getRuleGovernance: (ruleId) => getRecord(`/rule/governance/${ruleId}`),
    getRulesBatch: async (sceneId, feeId) => recordOf(await request(
      "GET",
      "/rule/batch",
      { sceneId, feeId }
    )),
    saveRulesBatch: async (data) => recordOf(await request(
      "POST",
      "/rule/batch-save",
      void 0,
      data
    )),
    createRule: (data) => send("POST", "/rule", data),
    copyRule: (data) => send("POST", "/rule/copy", data),
    updateRule: (data) => send("PUT", "/rule", data),
    deleteRules: (ruleIds) => send("DELETE", `/rule/${ruleIds.join(",")}`),
    previewRule: async (data) => recordOf(await request(
      "POST",
      "/rule/tierPreview",
      void 0,
      data
    )),
    previewRuleConflict: async (data) => arrayOf(await request(
      "POST",
      "/rule/conflictPreview",
      void 0,
      data
    )),
    listFormulaOptions: (sceneId) => getArray(
      "/formula/optionselect",
      { sceneId }
    ),
    getFormula: (formulaId) => getRecord(`/formula/${formulaId}`),
    getFormulaGovernance: (formulaId) => getRecord(
      `/formula/governance/${formulaId}`
    ),
    createFormula: (data) => send("POST", "/formula", data),
    updateFormula: (data) => send("PUT", "/formula", data),
    deleteFormulas: (formulaIds) => send(
      "DELETE",
      `/formula/${formulaIds.join(",")}`
    ),
    listFormulaVersions: (formulaId) => getArray(
      `/formula/versions/${formulaId}`
    ),
    getFormulaVersion: (versionId) => getRecord(
      `/formula/version/${versionId}`
    ),
    rollbackFormulaVersion: (versionId) => send(
      "PUT",
      `/formula/version/rollback/${versionId}`
    ),
    testFormula: async (data) => recordOf(await request(
      "POST",
      "/formula/test",
      void 0,
      data
    )),
    listVersions: (sceneId, params) => getPage(
      "/publish/list",
      { ...params, sceneId }
    ),
    precheckVersion: (sceneId) => getRecord(`/publish/precheck/${sceneId}`),
    getVersion: (versionId, params) => getRecord(`/publish/${versionId}`, params),
    getPublishDiff: (params) => getRecord("/publish/diff", params),
    createVersion: async (data) => recordOf(await request(
      "POST",
      "/publish",
      void 0,
      data
    )),
    activateVersion: (versionId) => send("PUT", `/publish/activate/${versionId}`),
    rollbackVersion: (versionId) => send("PUT", `/publish/rollback/${versionId}`),
    getInputTemplate: (sceneId, feeIds) => getRecord(
      feeIds?.length ? "/run/input-template/fee" : "/run/input-template",
      { sceneId, feeIds: feeIds?.join(",") }
    ),
    calculate: async (data) => recordOf(await request(
      "POST",
      "/run/fee/calculate",
      void 0,
      data
    )),
    executeSimulation: async (data) => recordOf(await request(
      "POST",
      "/run/simulation/execute",
      void 0,
      data
    )),
    executeSimulationBatch: async (data) => recordOf(await request(
      "POST",
      "/run/simulation/batch-execute",
      void 0,
      data
    )),
    precheckTask: async (data) => recordOf(await request(
      "POST",
      "/run/task/precheck",
      void 0,
      data
    )),
    submitTask: async (data) => recordOf(await request(
      "POST",
      "/run/task/submit",
      void 0,
      data
    )),
    listTasks: (params) => getPage("/run/task/list", params),
    getTask: (taskId, params) => getRecord("/run/task/" + taskId, params),
    listBillingLogs: (params) => getPage(
      "/lite/billing-log/list",
      params
    ),
    getBillingLog: (simulationId) => getRecord(
      `/lite/billing-log/${simulationId}`
    ),
    listResults: (params) => getPage("/run/result/list", params),
    getResultStats: (params) => getRecord("/run/result/stats", params),
    getResult: (resultId) => getRecord(`/run/result/${resultId}`),
    getTrace: (traceId) => getRecord(`/run/trace/${traceId}`)
  };
}
export {
  COST_LITE_API_KEY,
  COST_LITE_PERMISSION_KEY,
  createCostLiteApi
};
