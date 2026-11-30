package com.hwfan.lite.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.module.SimpleModule;
import com.fasterxml.jackson.databind.ser.std.ToStringSerializer;
import com.hwfan.lite.config.CostLiteProperties;
import com.hwfan.system.domain.cost.CostResultLedger;
import com.hwfan.system.domain.cost.bo.CostCalcTaskSubmitBo;
import com.hwfan.system.domain.cost.bo.CostFeeCalculateBo;
import com.hwfan.system.service.cost.ICostRunService;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import java.math.BigDecimal;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class CostLiteJavaBillingGatewayTest {
    @Test
    void sendsNestedBusinessRecordToFormalTaskAndQueriesItsFees() throws Exception {
        ICostRunService run = mock(ICostRunService.class);
        CostLiteBillingService billing = mock(CostLiteBillingService.class);
        CostLiteProperties properties = new CostLiteProperties();
        properties.setFormalEnabled(true);
        ObjectMapper mapper = new ObjectMapper();
        SimpleModule webLongs = new SimpleModule();
        webLongs.addSerializer(Long.class, ToStringSerializer.instance);
        mapper.registerModule(webLongs);
        CostLiteJavaBillingGateway gateway = new CostLiteJavaBillingGateway(billing, run, properties, mapper);
        Map<String, Object> record = new LinkedHashMap<>();
        record.put("bizNo", "B001");
        record.put("weight", 100L);
        record.put("workRecord", Collections.singletonMap("equipment", Collections.singletonMap("hours", 8)));
        when(run.submitTask(any())).thenReturn(Collections.singletonMap("taskId", 9L));
        gateway.submit(1L, 2L, "2026-11", "request-001", record);
        ArgumentCaptor<CostCalcTaskSubmitBo> submission = ArgumentCaptor.forClass(CostCalcTaskSubmitBo.class);
        verify(run).submitTask(submission.capture());
        assertEquals("FORMAL_SINGLE", submission.getValue().getTaskType());
        assertEquals("request-001", submission.getValue().getRequestNo());
        assertEquals(8, mapper.readTree(submission.getValue().getInputJson()).path("workRecord").path("equipment").path("hours").asInt());
        assertTrue(mapper.readTree(submission.getValue().getInputJson()).path("weight").isIntegralNumber());

        CostResultLedger row = new CostResultLedger();
        row.setAmountValue(new BigDecimal("123456789012345.67"));
        when(run.selectResultList(any())).thenReturn(Collections.singletonList(row));
        assertEquals(new BigDecimal("123456789012345.67"), gateway.findResults(1L, "B001").get(0).get("amountValue"));
        ArgumentCaptor<CostResultLedger> query = ArgumentCaptor.forClass(CostResultLedger.class);
        verify(run).selectResultList(query.capture());
        assertEquals(1L, query.getValue().getSceneId());
        assertEquals("B001", query.getValue().getBizNo());
    }

    @Test
    void synchronousCalculationDoesNotSubmitFormalTaskAndFormalRequiresConfiguration() {
        ICostRunService run = mock(ICostRunService.class);
        CostLiteBillingService billing = mock(CostLiteBillingService.class);
        CostLiteJavaBillingGateway gateway = new CostLiteJavaBillingGateway(billing, run, new CostLiteProperties(), new ObjectMapper());
        when(billing.calculate(any(CostFeeCalculateBo.class))).thenReturn(Collections.singletonMap("amount", new BigDecimal("0.10")));
        assertEquals(new BigDecimal("0.10"), gateway.calculate(1L, null, null, Collections.singletonMap("hours", 8)).get("amount"));
        assertThrows(IllegalStateException.class, () -> gateway.findResults(1L, "B001"));
        assertThrows(IllegalStateException.class, () -> gateway.submit(1L, null, "2026-11", "req", Collections.singletonMap("bizNo", "B001")));
        verify(run, never()).submitTask(any());
    }
}
