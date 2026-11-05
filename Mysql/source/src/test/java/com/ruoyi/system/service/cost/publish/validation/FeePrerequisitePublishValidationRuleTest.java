package com.ruoyi.system.service.cost.publish.validation;

import com.ruoyi.system.domain.vo.CostPublishCheckItemVo;
import com.ruoyi.system.service.cost.ICostExpressionService;
import org.junit.jupiter.api.Test;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class FeePrerequisitePublishValidationRuleTest {
    @Test
    void rejectsMissingSelfAndCyclesIncludingFormulaDependencies() {
        ICostExpressionService expressions = mock(ICostExpressionService.class);
        when(expressions.extractFeeReferences("F.ADD.amount")).thenReturn(Set.of("ADD"));
        FeePrerequisitePublishValidationRule validator = new FeePrerequisitePublishValidationRule(expressions);
        PublishValidationContext context = new PublishValidationContext();
        context.setFeesByCode(Map.of("ADD", Map.of("feeCode", "ADD"), "BASE", Map.of("feeCode", "BASE")));
        for (String dependency : List.of("MISSING", "ADD")) {
            context.setRulesByCode(Map.of("R", Map.of("feeCode", "ADD", "pricingJson", "{\"prerequisiteFeeCodes\":[\"" + dependency + "\"]}")));
            assertTrue(blocked(validator, context));
        }
        context.setRulesByCode(Map.of("R", Map.of("feeCode", "ADD", "pricingJson", "{\"prerequisiteFeeCodes\":[\"BASE\"]}")));
        assertFalse(blocked(validator, context));
        Map<String, Map<String, Object>> rules = new LinkedHashMap<>(context.getRulesByCode());
        rules.put("F", Map.of("feeCode", "BASE", "amountFormula", "F.ADD.amount"));
        context.setRulesByCode(rules);
        assertTrue(blocked(validator, context));
    }
    private boolean blocked(FeePrerequisitePublishValidationRule validator, PublishValidationContext context) {
        List<CostPublishCheckItemVo> checks = new ArrayList<>();
        validator.validate(context, checks);
        return checks.stream().anyMatch(item -> "BLOCK".equals(item.getLevel()));
    }
}
