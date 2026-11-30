package com.hwfan.system.service.cost.publish.validation;

import com.costplatform.lite.testing.TestCollections;

import com.hwfan.system.domain.vo.CostPublishCheckItemVo;
import com.hwfan.system.service.cost.ICostExpressionService;
import org.junit.jupiter.api.Test;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class FeePrerequisitePublishValidationRuleTest {
    @Test
    void rejectsMissingSelfAndCyclesIncludingFormulaDependencies() {
        ICostExpressionService expressions = mock(ICostExpressionService.class);
        when(expressions.extractFeeReferences("F.ADD.amount")).thenReturn(TestCollections.set("ADD"));
        FeePrerequisitePublishValidationRule validator = new FeePrerequisitePublishValidationRule(expressions);
        PublishValidationContext context = new PublishValidationContext();
        context.setFeesByCode(TestCollections.map("ADD", TestCollections.map("feeCode", "ADD"), "BASE", TestCollections.map("feeCode", "BASE")));
        for (String dependency : TestCollections.list("MISSING", "ADD")) {
            context.setRulesByCode(TestCollections.map("R", TestCollections.map("feeCode", "ADD", "pricingJson", "{\"prerequisiteFeeCodes\":[\"" + dependency + "\"]}")));
            assertTrue(blocked(validator, context));
        }
        context.setRulesByCode(TestCollections.map("R", TestCollections.map("feeCode", "ADD", "pricingJson", "{\"prerequisiteFeeCodes\":[\"BASE\"]}")));
        assertFalse(blocked(validator, context));
        Map<String, Map<String, Object>> rules = new LinkedHashMap<>(context.getRulesByCode());
        rules.put("F", TestCollections.map("feeCode", "BASE", "amountFormula", "F.ADD.amount"));
        context.setRulesByCode(rules);
        assertTrue(blocked(validator, context));
    }
    private boolean blocked(FeePrerequisitePublishValidationRule validator, PublishValidationContext context) {
        List<CostPublishCheckItemVo> checks = new ArrayList<>();
        validator.validate(context, checks);
        return checks.stream().anyMatch(item -> "BLOCK".equals(item.getLevel()));
    }
}
