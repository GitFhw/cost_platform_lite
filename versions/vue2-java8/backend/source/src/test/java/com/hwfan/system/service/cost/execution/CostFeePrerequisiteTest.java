package com.hwfan.system.service.cost.execution;

import com.costplatform.lite.testing.TestCollections;

import com.hwfan.common.exception.ServiceException;
import com.hwfan.system.service.cost.ICostExpressionService;
import com.hwfan.system.service.cost.execution.match.RuleMatchExecutor;
import com.hwfan.system.service.cost.execution.node.PricingSupport;
import com.hwfan.system.service.impl.cost.CostRunServiceImpl;
import com.hwfan.system.service.impl.cost.CostRunServiceImpl.*;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class CostFeePrerequisiteTest {
    @Test
    void anyAllRequireActualResultsAndZeroIsAValidHit() {
        Map<String, Object> any = TestCollections.map("prerequisiteFeeCodes", TestCollections.list("A", "B"));
        Map<String, Object> all = TestCollections.map("prerequisiteFeeCodes", TestCollections.list("A", "B"), "prerequisiteMode", "ALL");
        assertFalse(CostFeePrerequisiteSupport.matches(any, TestCollections.map("hasBaseFee", "Y")));
        assertTrue(CostFeePrerequisiteSupport.matches(any, TestCollections.map("A", 0)));
        assertFalse(CostFeePrerequisiteSupport.matches(all, TestCollections.map("A", 0)));
        assertTrue(CostFeePrerequisiteSupport.matches(all, TestCollections.map("A", 0, "B", 0)));
        assertThrows(ServiceException.class, () -> CostFeePrerequisiteSupport.feeCodes(TestCollections.map("prerequisiteFeeCodes", "A")));
    }

    @Test
    void matchingRejectsCallerFlagAndAcceptsOnlyExecutionContext() {
        RuntimeRule rule = new RuntimeRule();
        rule.ruleCode = "ADD";
        rule.pricingConfig = TestCollections.map("prerequisiteFeeCodes", TestCollections.list("BASE"));
        PricingSupport support = mock(PricingSupport.class);
        when(support.mergeContext(anyMap(), anyMap(), anyMap())).thenReturn(TestCollections.map());
        RuleMatchExecutor matcher = new RuleMatchExecutor();
        assertNull(matcher.matchRule(TestCollections.list(rule), TestCollections.map(), TestCollections.map("hasBaseFee", "Y"), TestCollections.map(), true, support, TestCollections.map()).rule);
        assertSame(rule, matcher.matchRule(TestCollections.list(rule), TestCollections.map(), TestCollections.map(), TestCollections.map(), true, support, TestCollections.map("BASE", 0)).rule);
    }

    @Test
    void dependenciesRunFirstOnceForSingleAndAllFeeScopes() {
        RuntimeSnapshot snapshot = snapshot();
        CostRunServiceImpl service = service();
        List<RuntimeFee> single = ReflectionTestUtils.invokeMethod(service, "resolveFeeExecutionChains", snapshot, TestCollections.list(snapshot.feesByCode.get("ADD")));
        List<RuntimeFee> all = ReflectionTestUtils.invokeMethod(service, "resolveFeeExecutionChains", snapshot, snapshot.fees);
        assertEquals(TestCollections.list("BASE", "ADD"), single.stream().map(f -> f.feeCode).collect(java.util.stream.Collectors.toList()));
        assertEquals(TestCollections.list("BASE", "ADD"), all.stream().map(f -> f.feeCode).collect(java.util.stream.Collectors.toList()));
        RuntimeRule backReference = new RuntimeRule();
        backReference.pricingConfig = TestCollections.map("prerequisiteFeeCodes", TestCollections.list("ADD"));
        snapshot.rulesByFeeCode.put("BASE", TestCollections.list(backReference));
        assertThrows(ServiceException.class, () -> ReflectionTestUtils.invokeMethod(service, "resolveFeeExecutionChains", snapshot, snapshot.fees));
        snapshot.feesByCode.remove("BASE");
        assertThrows(ServiceException.class, () -> ReflectionTestUtils.invokeMethod(service, "resolveFeeExecutionChains", snapshot, snapshot.fees));
    }

    private CostRunServiceImpl service() {
        CostRunServiceImpl service = new CostRunServiceImpl();
        ICostExpressionService expressions = mock(ICostExpressionService.class);
        when(expressions.extractFeeReferences(any())).thenReturn(TestCollections.set());
        ReflectionTestUtils.setField(service, "expressionService", expressions);
        return service;
    }

    private RuntimeSnapshot snapshot() {
        RuntimeSnapshot snapshot = new RuntimeSnapshot();
        for (String code : TestCollections.list("ADD", "BASE")) {
            RuntimeFee fee = new RuntimeFee(); fee.feeCode = code;
            snapshot.fees.add(fee); snapshot.feesByCode.put(code, fee);
        }
        RuntimeRule rule = new RuntimeRule();
        rule.pricingConfig = TestCollections.map("prerequisiteFeeCodes", TestCollections.list("BASE"));
        snapshot.rulesByFeeCode.put("ADD", TestCollections.list(rule));
        return snapshot;
    }
}
