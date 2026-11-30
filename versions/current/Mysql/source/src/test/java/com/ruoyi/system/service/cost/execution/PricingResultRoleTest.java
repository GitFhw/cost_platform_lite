package com.ruoyi.system.service.cost.execution;

import com.ruoyi.system.service.cost.execution.node.*;
import com.ruoyi.system.service.cost.execution.model.PricingResult;
import com.ruoyi.system.service.impl.cost.CostRunServiceImpl;
import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PricingResultRoleTest {
    @Test void finalAmountIsNotMultipliedOrDisplayedAsUnitPrice() {
        CostRunServiceImpl.RuntimeRule rule = new CostRunServiceImpl.RuntimeRule();
        rule.ruleType = "FORMULA";
        PricingResult result = new PricingResult();
        result.quantityValue = new BigDecimal("12");
        result.amountValue = new BigDecimal("97.50");
        PricingContext context = new PricingContext(rule, null, null, java.util.Collections.emptyMap(), java.util.Collections.emptyMap(), java.util.Collections.emptyMap(), result);
        new AmountNode().apply(context, mock(PricingSupport.class));
        assertEquals(new BigDecimal("97.50"), result.amountValue);
        assertNull(result.unitPrice);
    }
    @Test void calculatedPriceAndQuantityAreMultipliedOnce() {
        CostRunServiceImpl.RuntimeRule rule = new CostRunServiceImpl.RuntimeRule();
        rule.ruleType = "FIXED_RATE";
        rule.pricingConfig = new LinkedHashMap<>();
        rule.pricingConfig.put("rateVariableCode", "calculatedPrice");
        PricingResult result = new PricingResult();
        result.quantityValue = new BigDecimal("6");
        PricingContext context = new PricingContext(rule, null, null, java.util.Collections.singletonMap("calculatedPrice", new BigDecimal("8")), java.util.Collections.emptyMap(), java.util.Collections.emptyMap(), result);
        PricingSupport support = mock(PricingSupport.class);
        when(support.toBigDecimal(new BigDecimal("8"))).thenReturn(new BigDecimal("8"));
        when(support.defaultZero(any())).thenAnswer(invocation -> invocation.getArgument(0));
        new UnitPriceNode().apply(context, support);
        new AmountNode().apply(context, support);
        assertEquals(new BigDecimal("48.00"), result.amountValue);
        assertEquals(new BigDecimal("8.000000"), result.unitPrice);
    }
}
