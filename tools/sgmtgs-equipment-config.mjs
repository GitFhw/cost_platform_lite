/** 用原始完工内容和平台前置费目替代布尔占位条件，保持费目、规则和价格。 */
export function migrateSgmtgsRawInputs(original) {
  const config = structuredClone(original);
  const scene = config.scenes.find(item => item.scene.sceneCode === "SGMTGS_EQUIPMENT_2026");
  if (!scene || config.scenes.length !== 1) throw new Error("设备配置必须只有一个统一场景");
  const oldFlags = new Set(["hasBaseFee", "hasStoring", "hasLoading"]);
  for (const code of oldFlags) delete scene.variables[code];
  const dictVariable = (variableCode, variableName, dictType) => ({
    variableCode, variableName, variableType: "DICT", sourceType: "DICT", dataType: "STRING",
    optionSourceType: "PLATFORM_DICT", dictType, status: "0", sortNo: 10,
  });
  scene.variables.contentType = dictVariable("contentType", "完工内容", "cost_sgmtgs_content");
  scene.variables.certType = dictVariable("certType", "倒运完工证类型", "cost_sgmtgs_cert_type");
  config.dictionaries.cost_sgmtgs_content = [["装车", "装车"], ["攒垛", "攒垛"], ["抓车", "抓车"]];
  config.dictionaries.cost_sgmtgs_cert_type = [["内部倒运", "INMOVE"], ["受料槽倒运", "TROUGH"], ["卸船倒运", "UNLOAD"]];
  delete config.dictionaries.cost_sgmtgs_content_flag;
  const baseTypes = { FD_TRANSFER_EQUIPMENT: "INMOVE", TROUGH_TRANSFER_EQUIPMENT: "TROUGH", SG_XCDY_EQUIPMENT: "UNLOAD" };
  const contentItems = { FD_TRANSFER_STORING: "攒垛", FD_TRANSFER_LOAD: "装车" };
  const prerequisites = {
    FD_TRANSFER_STORING: ["FD_TRANSFER_EQUIPMENT", "TROUGH_TRANSFER_EQUIPMENT"],
    FD_TRANSFER_LOAD: ["FD_TRANSFER_EQUIPMENT", "TROUGH_TRANSFER_EQUIPMENT"],
    FD_TRANSFER_OIL: ["FD_TRANSFER_EQUIPMENT", "TROUGH_TRANSFER_EQUIPMENT"],
    LOAD_TRANSFER_OIL: ["SG_XCDY_EQUIPMENT"],
  };
  for (const fee of scene.fees) {
    for (const rule of fee.rules) {
      rule.conditions = rule.conditions.filter(condition => !oldFlags.has(condition.variableCode));
      const addCondition = (variableCode, operatorCode, compareValue) => {
        if (rule.conditions.some(condition => condition.variableCode === variableCode)) return;
        rule.conditions.push({ sceneId: scene.scene.sceneId, variableCode, displayName: scene.variables[variableCode].variableName, operatorCode, compareValue, groupNo: 1, status: "0" });
      };
      if (baseTypes[fee.feeCode]) addCondition("certType", "EQ", baseTypes[fee.feeCode]);
      if (contentItems[fee.feeCode]) addCondition("contentType", "CONTAINS_ANY", contentItems[fee.feeCode]);
      if (prerequisites[fee.feeCode]) Object.assign(rule.pricingConfig, { prerequisiteFeeCodes: prerequisites[fee.feeCode], prerequisiteMode: "ANY" });
      rule.conditions.forEach((condition, index) => { condition.sortNo = index + 1; });
    }
    fee.variableCodes = [...new Set(fee.rules.flatMap(rule => [rule.quantityVariableCode, ...rule.conditions.map(condition => condition.variableCode)]).filter(Boolean))];
  }
  config.inputDesignVersion = 2;
  config.inputContract = {
    billMonth: "由业务系统选择账单月份；作业日期、审核时间不推断账期",
    contentType: "传完工证原始项目字符串或项目数组；包含按中英文逗号拆分后精确匹配",
    certType: "传源完工证类型 INMOVE/TROUGH/UNLOAD",
    prerequisites: "附加费读取本次执行的基础费命中结果；无需传 hasBaseFee、hasStoring、hasLoading",
  };
  return config;
}

export function buildSgmtgsDictionarySql(config) {
  const escape = value => String(value).replaceAll("'", "''");
  const statements = ["-- SGMTGS equipment draft dictionaries; local development MySQL only.", "SET NAMES utf8mb4;", "START TRANSACTION;"];
  for (const [type, entries] of Object.entries(config.dictionaries)) {
    const quotedType = "'" + escape(type) + "'";
    statements.push("INSERT INTO cost_dict_type (dict_name, dict_type, status, create_by, remark)\nSELECT '" + escape(type.replace("cost_sgmtgs_", "SGMTGS 设备-")) + "', " + quotedType + ", '0', 'cost-lite', 'SGMTGS 2026 设备费率规则显示选项'\nWHERE NOT EXISTS (SELECT 1 FROM cost_dict_type WHERE dict_type=" + quotedType + ");");
    const seed = entries.map(([label, value], index) => "SELECT " + (index + 1) + " dict_sort, '" + escape(label) + "' dict_label, '" + escape(value) + "' dict_value").join("\nUNION ALL\n");
    statements.push("INSERT INTO cost_dict_data (dict_sort, dict_label, dict_value, dict_type, status, create_by)\nSELECT seed.dict_sort, seed.dict_label, seed.dict_value, " + quotedType + ", '0', 'cost-lite'\nFROM (\n" + seed + "\n) seed\nWHERE NOT EXISTS (SELECT 1 FROM cost_dict_data current_data WHERE current_data.dict_type=" + quotedType + " AND current_data.dict_value=seed.dict_value);");
  }
  statements.push("INSERT INTO cost_dict_data (dict_sort, dict_label, dict_value, dict_type, status, create_by) SELECT seed.dict_sort, seed.dict_label, seed.dict_value, 'cost_unit_code', '0', 'cost-lite' FROM (SELECT 9 dict_sort, '小时' dict_label, '小时' dict_value UNION ALL SELECT 10, '舱', '舱') seed WHERE NOT EXISTS (SELECT 1 FROM cost_dict_data current_data WHERE current_data.dict_type='cost_unit_code' AND current_data.dict_value=seed.dict_value);");
  statements.push("COMMIT;");
  return statements.join("\n\n") + "\n";
}
