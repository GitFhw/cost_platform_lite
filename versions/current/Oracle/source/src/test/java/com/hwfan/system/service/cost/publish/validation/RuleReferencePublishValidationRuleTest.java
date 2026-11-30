package com.hwfan.system.service.cost.publish.validation;

import com.hwfan.system.domain.vo.CostPublishCheckItemVo;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class RuleReferencePublishValidationRuleTest {
    @Test
    void blocksMixedMatrixAndDirectFormulaPricingForOneFee() {
        PublishValidationContext context = new PublishValidationContext();
        context.setFeesByCode(Collections.singletonMap("FEE", Collections.singletonMap("feeName", "运输费")));
        Map<String, Map<String, Object>> rules = new LinkedHashMap<>();
        rules.put("RATE", rule("FEE", "FIXED_RATE"));
        rules.put("AMOUNT", rule("FEE", "FORMULA"));
        context.setRulesByCode(rules);

        List<CostPublishCheckItemVo> checks = validate(context);

        CostPublishCheckItemVo pricingCheck = checks.stream()
                .filter(item -> "FEE_PRICING_PATH_MIXED".equals(item.getCode())
                        || "FEE_PRICING_PATH_EXCLUSIVE".equals(item.getCode()))
                .findFirst().orElseThrow(AssertionError::new);
        assertEquals("BLOCK", pricingCheck.getLevel());
        assertTrue(pricingCheck.getMessage().contains("运输费"));
    }

    @Test
    void allowsRulesUsingOnePricingPath() {
        PublishValidationContext context = new PublishValidationContext();
        context.setFeesByCode(Collections.singletonMap("FEE", Collections.singletonMap("feeName", "运输费")));
        Map<String, Map<String, Object>> rules = new LinkedHashMap<>();
        Map<String, Object> formulaElementPriceRule = rule("FEE", "FIXED_RATE");
        formulaElementPriceRule.put("quantityVariableCode", "QUANTITY");
        formulaElementPriceRule.put("pricingJson", Collections.singletonMap("rateVariableCode", "CALCULATED_PRICE"));
        rules.put("RATE_1", formulaElementPriceRule);
        Map<String, Object> secondRateRule = rule("FEE", "FIXED_RATE");
        secondRateRule.put("quantityVariableCode", "QUANTITY");
        rules.put("RATE_2", secondRateRule);
        context.setRulesByCode(rules);
        Map<String, Map<String, Object>> variables = new LinkedHashMap<>();
        variables.put("CALCULATED_PRICE", Collections.singletonMap("dataType", "NUMBER"));
        variables.put("QUANTITY", Collections.singletonMap("dataType", "NUMBER"));
        context.setVariablesByCode(variables);

        List<CostPublishCheckItemVo> checks = validate(context);

        assertFalse(checks.stream().anyMatch(item -> "FEE_PRICING_PATH_MIXED".equals(item.getCode())));
        assertTrue(checks.stream().anyMatch(item -> "FEE_PRICING_PATH_EXCLUSIVE".equals(item.getCode())
                && "PASS".equals(item.getLevel())));
        assertFalse(checks.stream().anyMatch(item -> "RULE_RATE_VARIABLE_MISSING".equals(item.getCode())
                || "FEE_PRICING_RULE_UNSUPPORTED".equals(item.getCode())));
    }

    @Test
    void blocksLegacyAdvancedRuleTypesFromBeingPublishedThroughLiteWorkbench() {
        PublishValidationContext context = new PublishValidationContext();
        context.setFeesByCode(Collections.singletonMap("FEE", Collections.singletonMap("feeName", "运输费")));
        context.setRulesByCode(Collections.singletonMap("TIER", rule("FEE", "TIER_RATE")));

        List<CostPublishCheckItemVo> checks = validate(context);

        assertTrue(checks.stream().anyMatch(item -> "FEE_PRICING_RULE_UNSUPPORTED".equals(item.getCode())
                && "BLOCK".equals(item.getLevel())));
    }

    private List<CostPublishCheckItemVo> validate(PublishValidationContext context) {
        List<CostPublishCheckItemVo> checks = new ArrayList<>();
        new RuleReferencePublishValidationRule().validate(context, checks);
        return checks;
    }

    private Map<String, Object> rule(String feeCode, String ruleType) {
        Map<String, Object> rule = new LinkedHashMap<>();
        rule.put("feeCode", feeCode);
        rule.put("ruleType", ruleType);
        return rule;
    }
}
