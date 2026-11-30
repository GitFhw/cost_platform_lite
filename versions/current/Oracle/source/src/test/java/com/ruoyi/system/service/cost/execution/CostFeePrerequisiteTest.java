package com.ruoyi.system.service.cost.execution;

import com.ruoyi.common.exception.ServiceException;
import com.ruoyi.system.service.cost.ICostExpressionService;
import com.ruoyi.system.service.cost.execution.match.RuleMatchExecutor;
import com.ruoyi.system.service.cost.execution.node.PricingSupport;
import com.ruoyi.system.service.impl.cost.CostRunServiceImpl;
import com.ruoyi.system.service.impl.cost.CostRunServiceImpl.*;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class CostFeePrerequisiteTest {
    @Test
    void anyAllRequireActualResultsAndZeroIsAValidHit() {
        Map<String, Object> any = Map.of("prerequisiteFeeCodes", List.of("A", "B"));
        Map<String, Object> all = Map.of("prerequisiteFeeCodes", List.of("A", "B"), "prerequisiteMode", "ALL");
        assertFalse(CostFeePrerequisiteSupport.matches(any, Map.of("hasBaseFee", "Y")));
        assertTrue(CostFeePrerequisiteSupport.matches(any, Map.of("A", 0)));
        assertFalse(CostFeePrerequisiteSupport.matches(all, Map.of("A", 0)));
        assertTrue(CostFeePrerequisiteSupport.matches(all, Map.of("A", 0, "B", 0)));
        assertThrows(ServiceException.class, () -> CostFeePrerequisiteSupport.feeCodes(Map.of("prerequisiteFeeCodes", "A")));
    }

    @Test
    void matchingRejectsCallerFlagAndAcceptsOnlyExecutionContext() {
        RuntimeRule rule = new RuntimeRule();
        rule.ruleCode = "ADD";
        rule.pricingConfig = Map.of("prerequisiteFeeCodes", List.of("BASE"));
        PricingSupport support = mock(PricingSupport.class);
        when(support.mergeContext(anyMap(), anyMap(), anyMap())).thenReturn(Map.of());
        RuleMatchExecutor matcher = new RuleMatchExecutor();
        assertNull(matcher.matchRule(List.of(rule), Map.of(), Map.of("hasBaseFee", "Y"), Map.of(), true, support, Map.of()).rule);
        assertSame(rule, matcher.matchRule(List.of(rule), Map.of(), Map.of(), Map.of(), true, support, Map.of("BASE", 0)).rule);
    }

    @Test
    void dependenciesRunFirstOnceForSingleAndAllFeeScopes() {
        RuntimeSnapshot snapshot = snapshot();
        CostRunServiceImpl service = service();
        List<RuntimeFee> single = ReflectionTestUtils.invokeMethod(service, "resolveFeeExecutionChains", snapshot, List.of(snapshot.feesByCode.get("ADD")));
        List<RuntimeFee> all = ReflectionTestUtils.invokeMethod(service, "resolveFeeExecutionChains", snapshot, snapshot.fees);
        assertEquals(List.of("BASE", "ADD"), single.stream().map(f -> f.feeCode).toList());
        assertEquals(List.of("BASE", "ADD"), all.stream().map(f -> f.feeCode).toList());
        RuntimeRule backReference = new RuntimeRule();
        backReference.pricingConfig = Map.of("prerequisiteFeeCodes", List.of("ADD"));
        snapshot.rulesByFeeCode.put("BASE", List.of(backReference));
        assertThrows(ServiceException.class, () -> ReflectionTestUtils.invokeMethod(service, "resolveFeeExecutionChains", snapshot, snapshot.fees));
        snapshot.feesByCode.remove("BASE");
        assertThrows(ServiceException.class, () -> ReflectionTestUtils.invokeMethod(service, "resolveFeeExecutionChains", snapshot, snapshot.fees));
    }

    private CostRunServiceImpl service() {
        CostRunServiceImpl service = new CostRunServiceImpl();
        ICostExpressionService expressions = mock(ICostExpressionService.class);
        when(expressions.extractFeeReferences(any())).thenReturn(Set.of());
        ReflectionTestUtils.setField(service, "expressionService", expressions);
        return service;
    }

    private RuntimeSnapshot snapshot() {
        RuntimeSnapshot snapshot = new RuntimeSnapshot();
        for (String code : List.of("ADD", "BASE")) {
            RuntimeFee fee = new RuntimeFee(); fee.feeCode = code;
            snapshot.fees.add(fee); snapshot.feesByCode.put(code, fee);
        }
        RuntimeRule rule = new RuntimeRule();
        rule.pricingConfig = Map.of("prerequisiteFeeCodes", List.of("BASE"));
        snapshot.rulesByFeeCode.put("ADD", List.of(rule));
        return snapshot;
    }
}
