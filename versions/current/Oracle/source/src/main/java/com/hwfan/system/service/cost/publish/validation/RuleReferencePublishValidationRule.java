package com.hwfan.system.service.cost.publish.validation;

import com.hwfan.common.utils.StringUtils;
import com.hwfan.system.domain.vo.CostPublishCheckItemVo;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Component
public class RuleReferencePublishValidationRule implements PublishValidationRule {

    @Override
    public void validate(PublishValidationContext context, List<CostPublishCheckItemVo> items) {
        List<String> missingFeeRefs = new ArrayList<>();
        List<String> missingQuantityVariables = new ArrayList<>();
        List<String> missingRateVariables = new ArrayList<>();
        List<String> missingConditionVariables = new ArrayList<>();
        List<String> unsupportedPricingRules = new ArrayList<>();
        Map<String, Boolean> formulaPathByFee = new java.util.LinkedHashMap<>();
        java.util.Set<String> mixedPricingPaths = new java.util.LinkedHashSet<>();
        Map<String, Map<String, Object>> variablesByCode = context.getVariablesByCode();
        Map<String, Map<String, Object>> feesByCode = context.getFeesByCode();

        for (Map<String, Object> rule : context.getRulesByCode().values()) {
            String ruleCode = PublishValidationSupport.stringValue(rule.get("ruleCode"));
            String ruleName = PublishValidationSupport.stringValue(rule.get("ruleName"));
            String feeCode = PublishValidationSupport.stringValue(rule.get("feeCode"));
            String ruleLabel = PublishValidationSupport.assetLabel(rule, "ruleName", "ruleCode");
            String ruleType = PublishValidationSupport.stringValue(rule.get("ruleType")).toUpperCase();
            String pricingMode = PublishValidationSupport.firstNonBlank(
                    PublishValidationSupport.stringValue(rule.get("pricingMode")), "TYPED");
            String conditionLogic = PublishValidationSupport.firstNonBlank(
                    PublishValidationSupport.stringValue(rule.get("conditionLogic")), "AND");
            boolean formulaPath = "FORMULA".equals(ruleType);
            if (!java.util.Arrays.asList("FIXED_RATE", "FORMULA").contains(ruleType)
                    || !"TYPED".equalsIgnoreCase(pricingMode)
                    || !"AND".equalsIgnoreCase(conditionLogic)) {
                unsupportedPricingRules.add(ruleLabel);
            }
            Boolean existingPath = formulaPathByFee.putIfAbsent(feeCode, formulaPath);
            if (existingPath != null && existingPath.booleanValue() != formulaPath) {
                mixedPricingPaths.add(PublishValidationSupport.firstNonBlank(
                        PublishValidationSupport.stringValue(feesByCode.get(feeCode) == null ? null : feesByCode.get(feeCode).get("feeName")), feeCode));
            }
            if (StringUtils.isEmpty(feeCode) || !feesByCode.containsKey(feeCode)) {
                missingFeeRefs.add(ruleLabel + " -> " + PublishValidationSupport.firstNonBlank(feeCode, "UNKNOWN_FEE"));
            }
            String quantityVariableCode = PublishValidationSupport.stringValue(rule.get("quantityVariableCode"));
            if (StringUtils.isNotEmpty(quantityVariableCode) && !variablesByCode.containsKey(quantityVariableCode)) {
                missingQuantityVariables.add(ruleLabel + " -> " + quantityVariableCode);
            } else if ("FIXED_RATE".equals(ruleType)) {
                if (StringUtils.isEmpty(quantityVariableCode)) {
                    unsupportedPricingRules.add(ruleLabel + "（缺少计量数量要素）");
                } else {
                    String quantityDataType = PublishValidationSupport.stringValue(variablesByCode.get(quantityVariableCode).get("dataType"));
                    if (!java.util.Arrays.asList("NUMBER", "NUMERIC", "DECIMAL", "FLOAT", "INTEGER", "INT", "INT32", "INT64",
                            "LONG", "BIGINT", "SMALLINT", "TINYINT", "DOUBLE", "REAL", "BIGDECIMAL")
                            .contains(quantityDataType.toUpperCase())) {
                        unsupportedPricingRules.add(ruleLabel + "（计量数量要素必须是数值类型）");
                    }
                }
            }
            Object rawPricing = rule.get("pricingJson");
            Map<String, Object> pricing = rawPricing instanceof Map
                    ? (Map<String, Object>) rawPricing
                    : PublishJsonSupport.parseJsonMap(PublishValidationSupport.stringValue(rawPricing));
            String rateVariableCode = PublishValidationSupport.stringValue(pricing.get("rateVariableCode"));
            if (StringUtils.isNotEmpty(rateVariableCode) && !variablesByCode.containsKey(rateVariableCode)) {
                missingRateVariables.add(ruleLabel + " -> " + rateVariableCode);
            } else if (StringUtils.isNotEmpty(rateVariableCode)) {
                String rateDataType = PublishValidationSupport.stringValue(variablesByCode.get(rateVariableCode).get("dataType"));
                if (!java.util.Arrays.asList("NUMBER", "NUMERIC", "DECIMAL", "FLOAT", "INTEGER", "INT", "INT32", "INT64",
                        "LONG", "BIGINT", "SMALLINT", "TINYINT", "DOUBLE", "REAL", "BIGDECIMAL")
                        .contains(rateDataType.toUpperCase())) {
                    unsupportedPricingRules.add(ruleLabel + "（单价要素必须是数值类型）");
                }
            }
            for (Map<String, Object> condition : context.getRuleConditionsByRuleCode().getOrDefault(ruleCode, java.util.Arrays.asList())) {
                String variableCode = PublishValidationSupport.stringValue(condition.get("variableCode"));
                String conditionStatus = PublishValidationSupport.firstNonBlank(
                        PublishValidationSupport.stringValue(condition.get("status")), "0");
                String groupNo = PublishValidationSupport.firstNonBlank(
                        PublishValidationSupport.stringValue(condition.get("groupNo")), "1");
                if (!"0".equals(conditionStatus) || !"1".equals(groupNo)) {
                    unsupportedPricingRules.add(ruleLabel);
                }
                if (StringUtils.isEmpty(variableCode)) {
                    continue;
                }
                if (!variablesByCode.containsKey(variableCode)) {
                    String conditionLabel = PublishValidationSupport.firstNonBlank(
                            PublishValidationSupport.stringValue(condition.get("displayName")), variableCode);
                    missingConditionVariables.add(ruleName + "(" + ruleCode + ")" + " -> " + conditionLabel + "(" + variableCode + ")");
                }
            }
        }

        if (!missingFeeRefs.isEmpty()) {
            items.add(PublishValidationSupport.checkItem("BLOCK", "RULE_FEE_MISSING", "规则引用完整性",
                    "以下规则引用的费用不存在或未启用：" + String.join("、", missingFeeRefs)));
        }
        if (!missingQuantityVariables.isEmpty()) {
            items.add(PublishValidationSupport.checkItem("BLOCK", "RULE_QUANTITY_VARIABLE_MISSING", "规则引用完整性",
                    "以下规则的计量变量不存在或未启用：" + String.join("、", missingQuantityVariables)));
        }
        if (!missingRateVariables.isEmpty()) {
            items.add(PublishValidationSupport.checkItem("BLOCK", "RULE_RATE_VARIABLE_MISSING", "规则引用完整性",
                    "以下规则的单价要素不存在或未启用：" + String.join("、", missingRateVariables)));
        }
        if (!missingConditionVariables.isEmpty()) {
            items.add(PublishValidationSupport.checkItem("BLOCK", "RULE_CONDITION_VARIABLE_MISSING", "规则引用完整性",
                    "以下规则条件引用的变量不存在或未启用：" + String.join("、", missingConditionVariables)));
        }
        if (!mixedPricingPaths.isEmpty()) {
            items.add(PublishValidationSupport.checkItem("BLOCK", "FEE_PRICING_PATH_MIXED", "费目计价方式",
                    "以下费目同时配置了动态矩阵规则和金额公式规则，请每个费目只保留一种方式：" + String.join("、", mixedPricingPaths)));
        } else {
            items.add(PublishValidationSupport.checkItem("PASS", "FEE_PRICING_PATH_EXCLUSIVE", "费目计价方式",
                    "每个费目只配置了动态矩阵或公式直接计费中的一种方式。"));
        }
        if (!unsupportedPricingRules.isEmpty()) {
            items.add(PublishValidationSupport.checkItem("BLOCK", "FEE_PRICING_RULE_UNSUPPORTED", "轻量计价规则",
                    "以下规则包含轻量工作台未开放的类型或条件设置，请先迁移为单价矩阵或公式直接计费："
                            + String.join("、", new java.util.LinkedHashSet<>(unsupportedPricingRules))));
        } else {
            items.add(PublishValidationSupport.checkItem("PASS", "FEE_PRICING_RULE_SUPPORTED", "轻量计价规则",
                    "当前计价规则均可由轻量工作台的矩阵或金额公式入口表达。"));
        }
        if (missingFeeRefs.isEmpty() && missingQuantityVariables.isEmpty() && missingRateVariables.isEmpty()
                && missingConditionVariables.isEmpty()) {
            items.add(PublishValidationSupport.checkItem("PASS", "RULE_REFERENCE_OK", "规则引用完整性",
                    "规则引用的费用与变量均在当前场景快照中。"));
        }
    }
}
