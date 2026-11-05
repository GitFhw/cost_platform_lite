import assert from "node:assert/strict";
import fs from "node:fs";
import { migrateSgmtgsRawInputs, buildSgmtgsDictionarySql } from "./sgmtgs-equipment-config.mjs";

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  return index < 0 ? fallback : args[index + 1];
};
const sourcePath = option("--source", "");
const outputPath = option("--output", "tools/fixtures/sgmtgs-equipment-2026-draft.json");
const dictionaryPath = option("--dictionary-sql", "tools/fixtures/sgmtgs-equipment-dictionaries-mysql.sql");
if (!sourcePath) throw new Error("Pass the read-only Oracle JSONL with --source.");
const source = fs.readFileSync(sourcePath, "utf8").split(/\r?\n/)
  .filter((line) => line.trim().startsWith("{"))
  .map(JSON.parse);
const rows = (kind) => source.filter((row) => row.kind === kind);
const activeRules = rows("rule").filter((row) => row.delFlag !== "1");
const activeConditions = rows("condition").filter((row) => row.delFlag !== "1");
const conditionsFor = (rule) => activeConditions.filter((condition) => condition.ruleId === rule.id);
const findRule = (itemId) => activeRules.filter((rule) => rule.itemId === itemId);
const itemName = (itemId) => rows("fee").find((fee) => fee.itemId === itemId)?.itemName;

const dictionaries = {
  cost_sgmtgs_cargo: [["焦煤", "JM"], ["块矿", "KK"], ["粉矿", "FK"], ["球团矿", "PK"]],
  cost_sgmtgs_yes_no: [["是", "Y"], ["否", "N"]],
  cost_sgmtgs_mark_type: [["大铲清舱", "DCC"], ["小铲清舱", "XCC"], ["抓车清舱", "XCZC"]],
  cost_sgmtgs_shovel_transfer_type: [["普通疏港", "shovel_transfer_dxc"], ["长臂/集装箱疏港", "shovel_transfer_bc"]],
  cost_sgmtgs_area: [
    ...rows("dump").flatMap((route) => [[route.startName, route.start], [route.endName, route.end]]),
    ...rows("chute").flatMap((route) => [[route.startName, route.start], [route.endName, route.end]]),
  ],
  cost_sgmtgs_work_project: [],
  cost_sgmtgs_work_unit: [["小时", "HOUR"], ["次", "TIME"]],
  cost_sgmtgs_content_flag: [["适用", "Y"], ["不适用", "N"]],
};
dictionaries.cost_sgmtgs_area = [...new Map(dictionaries.cost_sgmtgs_area.map(([label, value]) => [value, [label, value]])).values()];
const oddCatalog = rows("oddCatalog");
const activeUnits = new Map();
for (const entry of oddCatalog) {
  const units = activeUnits.get(entry.workProject) || new Set();
  units.add(entry.workUnit);
  activeUnits.set(entry.workProject, units);
}
for (const [project, units] of activeUnits) {
  const catalogEntry = oddCatalog.find((entry) => entry.workProject === project);
  dictionaries.cost_sgmtgs_work_project.push([catalogEntry.workProjectName, project]);
}
for (const rule of findRule("694476263735089669")) {
  for (const condition of conditionsFor(rule)) {
    if (condition.keyName !== "getOddWorkTypeList" || activeUnits.has(condition.value)) continue;
    dictionaries.cost_sgmtgs_work_project.push([`待同步业务目录（${condition.value}）`, condition.value]);
  }
}
dictionaries.cost_sgmtgs_work_project = [...new Map(dictionaries.cost_sgmtgs_work_project.map((item) => [item[1], item])).values()];

const input = (variableCode, variableName, dataType = "STRING", dictType = null) => ({
  variableCode,
  variableName,
  variableType: dictType ? "DICT" : dataType === "NUMBER" ? "NUMBER" : "TEXT",
  sourceType: dictType ? "DICT" : "INPUT",
  dataType,
  dictType,
  optionSourceType: dictType ? "PLATFORM_DICT" : "NONE",
  optionSourceCode: dictType,
  requiredFlag: "0",
  status: "0",
});
const variables = {
  cargoType: input("cargoType", "货类", "STRING", "cost_sgmtgs_cargo"),
  isksFlag: input("isksFlag", "是否矿三", "STRING", "cost_sgmtgs_yes_no"),
  workProject: input("workProject", "作业项目", "STRING", "cost_sgmtgs_work_project"),
  workUnit: input("workUnit", "完工证计量单位", "STRING", "cost_sgmtgs_work_unit"),
  workWeight: input("workWeight", "完工证数量", "NUMBER"),
  hatchCount: input("hatchCount", "舱数", "NUMBER"),
  shipCap: input("shipCap", "船舶载重吨", "NUMBER"),
  totalHour: input("totalHour", "抓车作业小时", "NUMBER"),
  machineMarkType: input("machineMarkType", "设备作业类型", "STRING", "cost_sgmtgs_mark_type"),
  shovelTransferType: input("shovelTransferType", "疏港类型", "STRING", "cost_sgmtgs_shovel_transfer_type"),
  priceYear: input("priceYear", "年度预付标准年份", "NUMBER"),
  beginArea: input("beginArea", "起始货区", "STRING", "cost_sgmtgs_area"),
  destArea: input("destArea", "目标货区", "STRING", "cost_sgmtgs_area"),
  preSettleWeight: input("preSettleWeight", "预结算量", "NUMBER"),
  hasBaseFee: input("hasBaseFee", "基础倒运费用已命中", "STRING", "cost_sgmtgs_content_flag"),
  hasStoring: input("hasStoring", "完工内容包含攒垛", "STRING", "cost_sgmtgs_content_flag"),
  hasLoading: input("hasLoading", "完工内容包含装车", "STRING", "cost_sgmtgs_content_flag"),
};
const variableGroups = {
  equipmentOdd: ["workProject", "isksFlag", "workUnit", "workWeight"],
  equipmentCabin: ["cargoType", "hatchCount", "shipCap", "machineMarkType", "totalHour", "priceYear"],
  equipmentGrabHigh: ["cargoType", "workWeight"],
  equipmentShovelTransfer: ["cargoType", "workWeight", "isksFlag", "shovelTransferType"],
  equipmentTransfer: ["cargoType", "workWeight", "beginArea", "destArea", "preSettleWeight", "hasBaseFee", "hasStoring", "hasLoading"],
};
const fees = {
  equipmentOdd: [
    { feeCode: "SBLG_WORK_PROJECT_HOUR", feeName: "设备零工费用（小时）", unitCode: "小时", rateUnit: "元/小时", sourceItemId: "694476263735089669", quantityVariableCode: "workWeight", workUnit: "HOUR" },
    { feeCode: "SBLG_WORK_PROJECT_TIME", feeName: "设备零工费用（次数）", unitCode: "次", rateUnit: "元/次", sourceItemId: "694476263735089669", quantityVariableCode: "workWeight", workUnit: "TIME" },
  ],
  equipmentCabin: [
    { feeCode: "DCQC_EQUIPMENT", feeName: "大铲清舱", unitCode: "舱", rateUnit: "元/舱", sourceItemId: null, quantityVariableCode: "hatchCount" },
    { feeCode: "XCQC_EQUIPMENT", feeName: itemName("692721989913048901"), unitCode: "舱", rateUnit: "元/舱", sourceItemId: "692721989913048901", quantityVariableCode: "hatchCount" },
    { feeCode: "ZCQC_EQUIPMENT", feeName: itemName("16106370559486770"), unitCode: "小时", rateUnit: "元/小时", sourceItemId: "16106370559486770", quantityVariableCode: "totalHour" },
  ],
  equipmentGrabHigh: [
    { feeCode: "ZCZG_EQUIPMENT", feeName: itemName("16828150113311417"), unitCode: "吨", rateUnit: "元/吨", sourceItemId: "16828150113311417", quantityVariableCode: "workWeight" },
  ],
  equipmentShovelTransfer: [
    { feeCode: "SG_EQUIPMENT", feeName: itemName("693412353506453957"), unitCode: "吨", rateUnit: "元/吨", sourceItemId: "693412353506453957", quantityVariableCode: "workWeight", markType: "N" },
    { feeCode: "JZXSG_EQUIPMENT", feeName: itemName("693412469197941189"), unitCode: "吨", rateUnit: "元/吨", sourceItemId: "693412469197941189", quantityVariableCode: "workWeight", markType: "Y" },
  ],
  equipmentTransfer: [
    { feeCode: "FD_TRANSFER_EQUIPMENT", feeName: "内部倒运费", unitCode: "吨", rateUnit: "元/吨", sourceItemId: null, quantityVariableCode: "workWeight", routeKind: "dump" },
    { feeCode: "TROUGH_TRANSFER_EQUIPMENT", feeName: "受料槽倒运费", unitCode: "吨", rateUnit: "元/吨", sourceItemId: null, quantityVariableCode: "workWeight", routeKind: "chute" },
    { feeCode: "SG_XCDY_EQUIPMENT", feeName: itemName("17230112688665017"), unitCode: "吨", rateUnit: "元/吨", sourceItemId: "17230112688665017", quantityVariableCode: "preSettleWeight", positiveQuantity: true },
    { feeCode: "FD_TRANSFER_STORING", feeName: itemName("697099165137877893"), unitCode: "吨", rateUnit: "元/吨", sourceItemId: "697099165137877893", quantityVariableCode: "workWeight", contentFlag: "hasStoring" },
    { feeCode: "FD_TRANSFER_LOAD", feeName: itemName("697098959377906565"), unitCode: "吨", rateUnit: "元/吨", sourceItemId: "697098959377906565", quantityVariableCode: "workWeight", contentFlag: "hasLoading" },
    { feeCode: "FD_TRANSFER_OIL", feeName: itemName("697098734366079877"), unitCode: "吨", rateUnit: "元/吨", sourceItemId: "697098734366079877", quantityVariableCode: "workWeight", energy: true },
    { feeCode: "LOAD_TRANSFER_OIL", feeName: itemName("17230277176961971"), unitCode: "吨", rateUnit: "元/吨", sourceItemId: "17230277176961971", quantityVariableCode: "preSettleWeight", unloadEnergy: true },
  ],
};
const labelValue = (dictType, value) => dictionaries[dictType].find((item) => item[1] === value)?.[0] || value;
const rule = (fee, ruleCode, ruleName, rateValue, conditions, priority = 100) => ({
  ruleCode,
  ruleName,
  ruleType: "FIXED_RATE",
  conditionLogic: "AND",
  quantityVariableCode: fee.quantityVariableCode,
  pricingMode: "TYPED",
  pricingConfig: { rateValue },
  status: "0",
  priority,
  sortNo: priority,
  conditions: conditions.map(([variableCode, operatorCode, compareValue], index) => ({
    variableCode,
    displayName: variables[variableCode]?.variableName || variableCode,
    operatorCode,
    compareValue: String(compareValue),
    groupNo: 1,
    sortNo: index + 1,
    status: "0",
  })),
});

const pages = [
  ["equipmentOdd", "设备零工", "按作业项目和矿三属性配置单价；数量使用完工证原数量，单位按小时/次拆分。"],
  ["equipmentCabin", "设备清舱", "含年度大铲预付标准、小铲载重吨档位、抓车清舱小时费率。"],
  ["equipmentGrabHigh", "抓车抓高", "按货类配置抓高费率，数量使用完工证吨数。"],
  ["equipmentShovelTransfer", "疏港设备", "普通/集装箱疏港费率按货类和作业类型区分。"],
  ["equipmentTransfer", "翻斗倒运", "含内部路线、受料槽路线、卸船预结算量和适用附加费。"],
];
const allFeeSpecs = pages.flatMap(([pageKey]) => fees[pageKey]);
const rulesByFee = new Map(allFeeSpecs.map((fee) => [fee.feeCode, []]));
for (const fee of allFeeSpecs) {
    const push = (code, name, rate, conditions, priority) => rulesByFee.get(fee.feeCode).push(rule(fee, code, name, rate, conditions, priority));
    if (fee.feeCode === "SBLG_WORK_PROJECT_HOUR" || fee.feeCode === "SBLG_WORK_PROJECT_TIME") {
      const catalogUnit = fee.workUnit;
      for (const sourceRule of findRule(fee.sourceItemId)) {
        const originalConditions = conditionsFor(sourceRule);
        const project = originalConditions.find((condition) => condition.keyName === "getOddWorkTypeList")?.value;
        if (!project || !(activeUnits.get(project)?.has(catalogUnit))) continue;
        const mapped = originalConditions.map((condition) => {
          const variableCode = { getOddWorkTypeList: "workProject", sys_yes_no: "isksFlag" }[condition.keyName];
          const operatorCode = condition.operator === "=" ? (condition.value.includes(",") ? "IN" : "EQ") : condition.operator;
          if (!variableCode) throw new Error(`零工条件需要人工映射: ${condition.keyName}`);
          return [variableCode, operatorCode, condition.value];
        });
        mapped.push(["workUnit", "EQ", catalogUnit]);
        const projectName = labelValue("cost_sgmtgs_work_project", project);
        const isks = originalConditions.find((condition) => condition.keyName === "sys_yes_no")?.value;
        const isksName = isks === "Y" ? "矿三" : isks === "N" ? "非矿三" : "矿三/非矿三";
        push(`ODD_${sourceRule.id}_${catalogUnit}`, `${projectName} / ${isksName}`, sourceRule.rate, mapped);
      }
    } else if (fee.routeKind) {
      const routes = rows(fee.routeKind);
      for (const [routeIndex, route] of routes.entries()) {
        for (const [cargoCondition, cargoName, rate] of [["JM", "焦煤", route.cokePrice], ["KK,FK", "矿石", route.orePrice]]) {
          const fwdCode = `${fee.routeKind === "dump" ? "DUMP" : "CHUTE"}_${routeIndex + 1}_F_${cargoName === "焦煤" ? "JM" : "ORE"}`;
          const revCode = `${fee.routeKind === "dump" ? "DUMP" : "CHUTE"}_${routeIndex + 1}_R_${cargoName === "焦煤" ? "JM" : "ORE"}`;
          const directionName = `${route.startName}→${route.endName}`;
          push(fwdCode, `${cargoName} ${directionName}`, rate, [["beginArea", "EQ", route.start], ["destArea", "EQ", route.end], ["cargoType", cargoCondition.includes(",") ? "IN" : "EQ", cargoCondition], ["hasBaseFee", "EQ", "Y"]], 200);
          if (route.start !== route.end) {
            push(revCode, `${cargoName} ${route.endName}→${route.startName}（反向兜底）`, rate,
              [["beginArea", "EQ", route.end], ["destArea", "EQ", route.start], ["cargoType", cargoCondition.includes(",") ? "IN" : "EQ", cargoCondition], ["hasBaseFee", "EQ", "Y"]], 100);
          }
        }
      }
    } else if (fee.feeCode === "DCQC_EQUIPMENT") {
      for (const [cargo, cargoName, rate] of [["KK", "块矿", 6813], ["FK", "粉矿", 7023], ["JM", "焦煤", 7096]]) {
        push(`LARGE_CABIN_${cargo}`, `${cargoName} / 2026年度预付`, rate,
          [["cargoType", "EQ", cargo], ["machineMarkType", "EQ", "DCC"], ["priceYear", "EQ", 2026]]);
      }
    } else if (fee.feeCode === "XCQC_EQUIPMENT") {
      for (const [rateKey, name, rate, bounds] of [
        ["TEN", "载重吨≥100000", 2031.5, [["shipCap", "GE", 100000]]],
        ["THREE", "30000≤载重吨<100000", 1195, [["shipCap", "GE", 30000], ["shipCap", "LT", 100000]]],
      ]) {
        push(`SMALL_CABIN_${rateKey}`, name, rate,
          [["cargoType", "IN", "JM,KK,FK,PK"], ["machineMarkType", "EQ", "XCC"], ...bounds]);
      }
    } else if (fee.feeCode === "ZCQC_EQUIPMENT") {
      const sourceRule = findRule(fee.sourceItemId)[0];
      push(`GRAB_CABIN_${sourceRule.id}`, "抓车清舱 / 小时", sourceRule.rate,
        [["machineMarkType", "EQ", "XCZC"]]);
    } else if (["ZCZG_EQUIPMENT", "SG_EQUIPMENT", "JZXSG_EQUIPMENT"].includes(fee.feeCode)) {
      for (const sourceRule of findRule(fee.sourceItemId)) {
        const mapped = conditionsFor(sourceRule).map((condition) => {
          const variableCode = { getCargoList: "cargoType", shovel_transfer_type: "shovelTransferType" }[condition.keyName];
          if (!variableCode) throw new Error(`费率条件需要人工映射: ${condition.keyName}`);
          return [variableCode, condition.value.includes(",") ? "IN" : "EQ", condition.value];
        });
        push(`AGREEMENT_${sourceRule.id}`, sourceRule.keyDescription || sourceRule.valDescription || fee.feeName, sourceRule.rate, mapped);
      }
    } else if (fee.contentFlag) {
      for (const sourceRule of findRule(fee.sourceItemId)) {
        const cargo = conditionsFor(sourceRule).find((condition) => condition.keyName === "getCargoList")?.value;
        const variable = fee.contentFlag;
        const labels = { hasStoring: "攒垛", hasLoading: "装车" };
        push(`ADDITIONAL_${sourceRule.id}`, `${labels[variable]} / ${cargo === "JM" ? "焦煤" : "矿石"}`, sourceRule.rate,
          [[variable, "EQ", "Y"], ["hasBaseFee", "EQ", "Y"], ["cargoType", cargo.includes(",") ? "IN" : "EQ", cargo]]);
      }
    } else if (fee.energy || fee.unloadEnergy) {
      const sourceRule = findRule(fee.sourceItemId)[0];
      push(`ENERGY_${sourceRule.id}`, "新能源补贴 / 基础倒运已命中", sourceRule.rate,
        [["hasBaseFee", "EQ", "Y"]]);
    } else {
      for (const sourceRule of findRule(fee.sourceItemId)) {
        const mapped = conditionsFor(sourceRule).map((condition) => {
          const variableCode = { getCargoList: "cargoType" }[condition.keyName];
          if (!variableCode) throw new Error(`独立费率条件需要人工映射: ${condition.keyName}`);
          return [variableCode, condition.value.includes(",") ? "IN" : "EQ", condition.value];
        });
        if (fee.positiveQuantity) mapped.push([fee.quantityVariableCode, "GT", 0]);
        push(`AGREEMENT_${sourceRule.id}`, sourceRule.keyDescription || fee.feeName, sourceRule.rate, mapped);
      }
    }
}
const allVariableCodes = [...new Set(pages.flatMap(([pageKey]) => variableGroups[pageKey]))];
const sceneDescriptions = pages.map(([, sceneName, description]) => `${sceneName}：${description}`).join(" ");
const scenes = [{
    scene: {
      sceneCode: "SGMTGS_EQUIPMENT_2026",
      sceneName: "SGMTGS 2026 设备外付计费",
      businessDomain: "PORT",
      orgCode: "SGMTGS",
      sceneType: "CONTRACT",
      defaultObjectDimension: "ORDER",
      status: "2",
      remark: `${sceneDescriptions} 适用协议 SGMTGS_EQUPMENT；单一场景维护全部设备费目，本地草稿，未发布。`,
    },
    legacySceneCodes: [
      "SGMTGS_EQUIPMENTODD_2026",
      "SGMTGS_EQUIPMENTCABIN_2026",
      "SGMTGS_EQUIPMENTGRABHIGH_2026",
      "SGMTGS_EQUIPMENTSHOVELTRANSFER_2026",
      "SGMTGS_EQUIPMENTTRANSFER_2026",
    ],
    variables: Object.fromEntries(allVariableCodes.map((code) => [code, variables[code]])),
    fees: allFeeSpecs.map((fee, feeIndex) => ({
      feeCode: fee.feeCode,
      feeName: fee.feeName,
      unitCode: fee.unitCode,
      feeCategory: "设备外付",
      objectDimension: "ORDER",
      sortNo: feeIndex + 1,
      status: "0",
      variableCodes: [...new Set([fee.quantityVariableCode, ...rulesByFee.get(fee.feeCode).flatMap((item) => item.conditions.map((condition) => condition.variableCode))])],
      sourceItemId: fee.sourceItemId,
      pricingHint: fee.rateUnit,
      rules: rulesByFee.get(fee.feeCode),
    })),
  }];

assert.equal(rows("fee").filter((fee) => fee.delFlag !== "1").length, 11);
assert.equal(scenes.length, 1);
assert.equal(scenes[0].fees.length, 15);
assert.equal(new Set(scenes[0].fees.map((fee) => fee.feeCode)).size, 15);
assert.equal(scenes[0].fees.filter((fee) => fee.rules.length).length, 15);
assert.ok(scenes[0].fees.some((fee) => fee.feeCode === "ZCQC_EQUIPMENT"));
assert.ok(rows("standard").some((row) => row.year === "2026" && row.payFlag === "prepaid"));
const configuration = migrateSgmtgsRawInputs({
  configurationCode: "SGMTGS_EQUIPMENT_2026_DRAFT",
  generatedAt: new Date().toISOString(),
  source: "DPOS_LABOR_DEV read-only 2026-10-21; 2026 protocol and independent price tables",
  sourceProtocol: { id: "645290143440327173", code: "SGMTGS_EQUPMENT", name: "矿石公司设备薪资" },
  dictionaries,
  scenes,
  omissions: [
    "过磅附加费 FD_TRANSFER_BANG 在当前协议中不存在费率，不能按0收费。",
    "抓车清舱总小时字段在导出的2026样本中全部为空；未用舱数代替小时。",
    "受料槽样本尚未覆盖全部有效起终点组合，未使用构造记录伪装真实完工证。",
    "没有设备零工单位样本的历史作业项目费率保留为未映射：不猜测小时/次数。",
    "现有协议费目 UNIT=CONTAINER 不能代表业务数量单位；费目单位按完工证真实字段单独配置。",
  ],
});
fs.writeFileSync(outputPath, `${JSON.stringify(configuration, null, 2)}\n`, "utf8");
fs.writeFileSync(dictionaryPath, buildSgmtgsDictionarySql(configuration), "utf8");
console.log(JSON.stringify({ outputPath, dictionaryPath, scenes: scenes.length, sceneCode: scenes[0].scene.sceneCode, fees: scenes.reduce((sum, scene) => sum + scene.fees.length, 0), rules: scenes.reduce((sum, scene) => sum + scene.fees.reduce((n, fee) => n + fee.rules.length, 0), 0), dictionaries: Object.keys(configuration.dictionaries).length, activeOddProjects: activeUnits.size }, null, 2));
