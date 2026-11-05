const COST_CARGO_TYPES = new Set(["JM", "KK", "FK", "PK"]);
const ODD_WORK_UNITS = new Set(["HOUR", "TIME"]);
export const SGMTGS_EQUIPMENT_SCENE_CODE = "SGMTGS_EQUIPMENT_2026";
const PAGE_SCENE = {
  equipmentOdd: SGMTGS_EQUIPMENT_SCENE_CODE,
  equipmentCabin: SGMTGS_EQUIPMENT_SCENE_CODE,
  equipmentGrabHigh: SGMTGS_EQUIPMENT_SCENE_CODE,
  equipmentShovelTransfer: SGMTGS_EQUIPMENT_SCENE_CODE,
  equipmentTransfer: SGMTGS_EQUIPMENT_SCENE_CODE,
};
if (new Set(Object.values(PAGE_SCENE)).size !== 1) throw new Error("五个设备页面必须共用一个 SGMTGS 设备外付场景。");

function decimal(value, label, { positive = false, nonNegative = false } = {}) {
  if (value === undefined || value === null || value === "" || !Number.isFinite(Number(value))) {
    throw new Error(`${label}缺失或不是有效数字，停止计费。`);
  }
  const number = Number(value);
  if (positive && number <= 0) throw new Error(`${label}必须大于0，停止计费。`);
  if (nonNegative && number < 0) throw new Error(`${label}不能为负数，停止计费。`);
  return number;
}

function required(value, label) {
  if (value === undefined || value === null || String(value).trim() === "") throw new Error(`${label}缺失，停止计费。`);
  return String(value).trim();
}

function billMonth(record, selectedBillMonth) {
  // 账单归属由业务系统明确指定，跨月补计时不能从作业时间推断。
  const month = required(selectedBillMonth ?? record.billMonth ?? record.settlementMonth, "账单月份");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error(`账期格式无效：${month}，请使用 yyyy-MM。`);
  return month;
}

function commonInput(record, values) {
  const objectCode = record.certificateId || record.id || record.bizNo || "SGMTGS_PREVIEW";
  return {
    bizNo: objectCode,
    objectCode,
    workDate: record.workDate || null,
    auditTime: record.auditTime || null,
    ...values,
  };
}

function translateRecord(pageKey, record) {
  if (!PAGE_SCENE[pageKey]) throw new Error(`不支持的劳务计费页面：${pageKey}`);
  if (pageKey === "equipmentOdd") {
    const isksFlag = required(record.isksFlag, "是否矿三");
    if (!["Y", "N"].includes(isksFlag)) throw new Error(`是否矿三取值无效：${isksFlag}`);
    const workUnit = required(record.workUnit, "零工单位").toUpperCase();
    if (!ODD_WORK_UNITS.has(workUnit)) throw new Error(`零工单位 ${workUnit} 暂无映射，停止计费。`);
    const project = required(record.workProject, "零工作业项目");
    const quantity = decimal(record.workWeight, "零工完工证数量", { nonNegative: true });
    return { feeCodes: [`SBLG_WORK_PROJECT_${workUnit}`], input: commonInput(record, { workProject: project, isksFlag, workUnit, workWeight: quantity }) };
  }

  if (pageKey === "equipmentCabin") {
    const machineMarkType = required(record.markType || record.machineMarkType, "清舱设备类型");
    const cargoType = required(record.cargoTypeCode || record.cargoType, "清舱货类");
    if (!["DCC", "XCC", "XCZC"].includes(machineMarkType)) throw new Error(`清舱设备类型未配置：${machineMarkType}`);
    if (!COST_CARGO_TYPES.has(cargoType)) throw new Error(`清舱货类未配置：${cargoType}`);
    if (machineMarkType === "DCC") {
      const quantity = decimal(record.hatchNumberCount ?? record.hatchCount, "大铲清舱舱数", { nonNegative: true });
      const priceYear = Number(record.priceYear || String(record.settlementMonth || "2026").slice(0, 4));
      return { feeCodes: ["DCQC_EQUIPMENT"], input: commonInput(record, { cargoType, machineMarkType, hatchCount: quantity, priceYear }) };
    }
    if (machineMarkType === "XCC") {
      const quantity = decimal(record.hatchNumberCount ?? record.hatchCount, "小铲清舱舱数", { nonNegative: true });
      const shipCap = decimal(record.shipCap, "小铲清舱船舶载重吨", { nonNegative: true });
      return { feeCodes: ["XCQC_EQUIPMENT"], input: commonInput(record, { cargoType, machineMarkType, hatchCount: quantity, shipCap }) };
    }
    const totalHour = decimal(record.totalHour, "抓车清舱作业小时", { nonNegative: true });
    return { feeCodes: ["ZCQC_EQUIPMENT"], input: commonInput(record, { cargoType, machineMarkType, totalHour }) };
  }

  if (pageKey === "equipmentGrabHigh") {
    const cargoType = required(record.cargoTypeCode || record.cargoType, "抓高货类");
    if (!COST_CARGO_TYPES.has(cargoType)) throw new Error(`抓高货类未配置：${cargoType}`);
    const quantity = decimal(record.workWeight, "抓高完工证吨数", { nonNegative: true });
    return { feeCodes: ["ZCZG_EQUIPMENT"], input: commonInput(record, { cargoType, workWeight: quantity }) };
  }

  if (pageKey === "equipmentShovelTransfer") {
    const markType = required(record.markType, "疏港作业标记类型");
    const cargoType = required(record.cargoTypeCode || record.cargoType, "疏港货类");
    if (!["N", "Y"].includes(markType)) throw new Error(`疏港作业标记类型未配置：${markType}`);
    if (!COST_CARGO_TYPES.has(cargoType)) throw new Error(`疏港货类未配置：${cargoType}`);
    const quantity = decimal(record.workWeight, "疏港完工证吨数", { nonNegative: true });
    const shovelTransferType = markType === "N" ? "shovel_transfer_dxc" : "shovel_transfer_bc";
    const feeCode = markType === "N" ? "SG_EQUIPMENT" : "JZXSG_EQUIPMENT";
    return { feeCodes: [feeCode], input: commonInput(record, { cargoType, markType, isksFlag: record.isksFlag, workWeight: quantity, shovelTransferType }) };
  }

  const certType = required(record.certType, "倒运完工证类型");
  const cargoType = required(record.cargoTypeCode || record.cargoType, "倒运货类");
  if (!COST_CARGO_TYPES.has(cargoType)) throw new Error(`倒运货类未配置：${cargoType}`);
  if (certType === "INMOVE" || certType === "TROUGH") {
    const quantity = decimal(record.workWeight, "倒运完工证吨数", { positive: true });
    const beginArea = required(record.beginCargoAreaCode || record.beginArea, "倒运起始货区");
    const destArea = required(record.destCargoAreaCode || record.destArea, "倒运目标货区");
    return {
      feeCodes: [certType === "INMOVE" ? "FD_TRANSFER_EQUIPMENT" : "TROUGH_TRANSFER_EQUIPMENT", "FD_TRANSFER_STORING", "FD_TRANSFER_LOAD", "FD_TRANSFER_OIL"],
      requiredFeeCodes: [certType === "INMOVE" ? "FD_TRANSFER_EQUIPMENT" : "TROUGH_TRANSFER_EQUIPMENT"],
      input: commonInput(record, { cargoType, beginArea, destArea, workWeight: quantity, certType, contentType: record.contentType ?? "" }),
    };
  }
  if (certType === "UNLOAD") {
    const quantity = decimal(record.preSettleWeight, "卸船预结算量", { positive: true });
    return {
      feeCodes: ["SG_XCDY_EQUIPMENT", "LOAD_TRANSFER_OIL"],
      requiredFeeCodes: ["SG_XCDY_EQUIPMENT"],
      input: commonInput(record, { cargoType, preSettleWeight: quantity, certType, contentType: record.contentType ?? "" }),
    };
  }
  throw new Error(`倒运完工证类型 ${certType} 暂无计价配置，停止计费。`);
}

function unwrap(result) {
  return result?.result || result?.data?.result || result?.data || result;
}

/** 按业务系统选定的账单月份试算完工证，允许作业日期与账单月份不同。 */
export async function calculateSgmtgsEquipment(pageKey, record, { baseUrl = "http://127.0.0.1:18081", token, client, billMonth: selectedBillMonth } = {}) {
  const base = new URL(baseUrl);
  if (!["127.0.0.1", "localhost", "[::1]"].includes(base.hostname)) throw new Error("此适配器仅允许调用本机开发计费服务。");
  const billMonthValue = billMonth(record, selectedBillMonth);
  const translation = translateRecord(pageKey, record);
  const sceneCode = PAGE_SCENE[pageKey];
  const apiCall = client || (async (method, route, body) => {
    const response = await fetch(`${baseUrl.replace(/\/$/, "")}${route}`, {
      method,
      headers: { "Content-Type": "application/json", ...(token ? { "X-Cost-Lite-Token": token } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const payload = await response.json();
    if (!response.ok || payload.code !== undefined && ![0, 200].includes(payload.code)) throw new Error(payload.msg || payload.message || `HTTP ${response.status}`);
    return payload.data === undefined ? payload : payload.data;
  });
  const scenesResponse = await apiCall("GET", `/cost/scene/list?sceneCode=${encodeURIComponent(sceneCode)}&pageSize=100`, undefined);
  const scenes = scenesResponse.rows || scenesResponse.data?.rows || [];
  const scene = scenes.find((entry) => entry.sceneCode === sceneCode);
  if (!scene) throw new Error(`轻量平台草稿场景不存在：${sceneCode}`);
  const feesResponse = await apiCall("GET", `/cost/fee/list?sceneId=${scene.sceneId}&pageSize=1000`, undefined);
  const fees = feesResponse.rows || feesResponse.data?.rows || [];
  const selectedFees = translation.feeCodes.map(feeCode => {
    const fee = fees.find(entry => entry.feeCode === feeCode);
    if (!fee) throw new Error("统一场景缺少费目：" + feeCode);
    return fee;
  });
  // 一次联算，附加费条件和前置命中均由轻量平台处理。
  const rawResult = await apiCall("POST", "/cost/run/simulation/execute", {
    sceneId: scene.sceneId, feeIds: selectedFees.map(fee => fee.feeId),
    billMonth: billMonthValue, inputJson: JSON.stringify(translation.input), includeExplain: true,
  });
  const result = unwrap(rawResult);
  const allDetails = (result.feeResults || result.feeDetails || [])
    .filter(detail => translation.feeCodes.includes(detail.feeCode))
    .map(detail => {
      const fee = selectedFees.find(entry => entry.feeCode === detail.feeCode);
      return {
        feeCode: detail.feeCode, feeName: detail.feeName || fee?.feeName, unitCode: detail.unitCode || fee?.unitCode,
        ruleCode: detail.ruleCode, ruleName: detail.ruleName,
        quantity: Number(detail.quantityValue ?? detail.quantity ?? 0),
        unitPrice: Number(detail.unitPrice ?? detail.rateValue ?? 0),
        amount: Number(detail.amountValue ?? detail.amount ?? 0),
      };
    });
  const matched = new Set(allDetails.map(detail => detail.feeCode));
  const unmatchedFeeCodes = (translation.requiredFeeCodes || translation.feeCodes).filter(code => !matched.has(code));
  if (translation.requiredFeeCodes && unmatchedFeeCodes.length) throw new Error("倒运基础费未命中：" + unmatchedFeeCodes.join(", "));
  const amountTotal = allDetails.reduce((sum, detail) => sum + detail.amount, 0);
  if (!allDetails.length) throw new Error(`未命中已配置费率（${unmatchedFeeCodes.join(", ") || translation.feeCodes.join(", ")}），未返回成功费用。`);
  return { sceneCode, billMonth: billMonthValue, amountTotal: Math.round(amountTotal * 100) / 100, feeDetails: allDetails, unmatchedFeeCodes };
}

export const sgmtgsEquipmentInputMapping = Object.freeze({
  equipmentOdd: { workProject: "record.workProject", isksFlag: "record.isksFlag", quantity: "record.workWeight", unit: "record.workUnit" },
  equipmentCabin: { markType: "record.markType", cargo: "record.cargoTypeCode", quantityByType: { DCC: "hatchNumberCount", XCC: "hatchNumberCount", XCZC: "totalHour" } },
  equipmentGrabHigh: { cargo: "record.cargoTypeCode", quantity: "record.workWeight" },
  equipmentShovelTransfer: { markType: "record.markType", cargo: "record.cargoTypeCode", quantity: "record.workWeight" },
  equipmentTransfer: { type: "record.certType", route: ["beginCargoAreaCode", "destCargoAreaCode"], internalQuantity: "workWeight", unloadQuantity: "preSettleWeight", contentType: "record.contentType (raw string or array; matched by platform)" },
});
