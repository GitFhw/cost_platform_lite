package com.hwfan.lite.controller;

import com.costplatform.lite.testing.TestCollections;

import com.costplatform.lite.extension.CostLiteOption;
import com.costplatform.lite.extension.CostLiteOptionPage;
import com.hwfan.common.core.domain.AjaxResult;
import com.hwfan.common.core.domain.entity.CostDictData;
import com.hwfan.lite.config.CostLiteProperties;
import com.hwfan.system.domain.cost.CostVariable;
import com.hwfan.system.mapper.CostDictDataMapper;
import com.hwfan.system.service.cost.ICostVariableService;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class CostLiteDictionaryControllerTest {
    @Test
    void dictionaryEndpointReturnsDisabledItemsForHistoricalEcho() {
        CostDictDataMapper mapper = mock(CostDictDataMapper.class);
        when(mapper.selectAllDictDataByType("cost_trade_type")).thenReturn(TestCollections.list(
                dictRow(10L, 10L, "外贸", "OUT", "0"),
                dictRow(11L, 20L, "历史内贸", "IN", "1")));

        CostLiteDictionaryController controller = new CostLiteDictionaryController(
                new CostLiteProperties(), mapper);
        AjaxResult result = controller.options("cost_trade_type");

        assertTrue(result.isSuccess());
        Map<?, ?> dictionary = (Map<?, ?>) result.get(AjaxResult.DATA_TAG);
        List<?> options = (List<?>) dictionary.get("cost_trade_type");
        assertEquals(2, options.size());
        assertFalse(((Map<?, ?>) options.get(0)).containsKey("disabled"));
        assertEquals(Boolean.TRUE, ((Map<?, ?>) options.get(1)).get("disabled"));
        verify(mapper).selectAllDictDataByType("cost_trade_type");
        verify(mapper, never()).selectDictDataByType("cost_trade_type");
    }

    @Test
    void platformVariableOptionsKeepDisabledItemsVisibleButNotSelectable() {
        CostDictDataMapper mapper = mock(CostDictDataMapper.class);
        when(mapper.selectAllDictDataByType("cost_trade_type")).thenReturn(TestCollections.list(
                dictRow(10L, 10L, "外贸", "OUT", "0"),
                dictRow(11L, 20L, "历史内贸", "IN", "1")));
        ICostVariableService variableService = mock(ICostVariableService.class);
        CostVariable variable = new CostVariable();
        variable.setVariableId(7L);
        variable.setVariableCode("tradeType");
        variable.setVariableType("DICT");
        variable.setSourceType("DICT");
        variable.setDictType("cost_trade_type");
        when(variableService.selectVariableById(7L)).thenReturn(variable);

        CostLiteVariableOptionController controller = new CostLiteVariableOptionController(
                new CostLiteProperties(), variableService, mapper, TestCollections.list());
        AjaxResult result = controller.options(7L, "", 1, 50);

        assertTrue(result.isSuccess());
        CostLiteOptionPage page = (CostLiteOptionPage) result.get(AjaxResult.DATA_TAG);
        assertEquals(2, page.getTotal());
        List<CostLiteOption> options = page.getRows();
        assertFalse(options.get(0).isDisabled());
        assertTrue(options.get(1).isDisabled());
        verify(mapper).selectAllDictDataByType("cost_trade_type");
        verify(mapper, never()).selectDictDataByType("cost_trade_type");
    }

    @Test
    void dictionaryMappingQueriesHostTypeAndReturnsStableCostCode() {
        CostDictDataMapper mapper = mock(CostDictDataMapper.class);
        when(mapper.selectAllDictDataByType("host_trade_type")).thenReturn(TestCollections.list(
                dictRow(10L, 10L, "外贸", "Y", "0")));
        CostLiteProperties properties = new CostLiteProperties();
        properties.getDictionary().setTypeMappings(TestCollections.map("cost_trade_type", "host_trade_type"));
        properties.getDictionary().setValueMappings(TestCollections.map(
                "cost_trade_type", TestCollections.map("OUT", "Y")));

        AjaxResult result = new CostLiteDictionaryController(properties, mapper)
                .options("cost_trade_type");

        Map<?, ?> dictionary = (Map<?, ?>) result.get(AjaxResult.DATA_TAG);
        List<?> options = (List<?>) dictionary.get("cost_trade_type");
        assertEquals("OUT", ((Map<?, ?>) options.get(0)).get("value"));
        verify(mapper).selectAllDictDataByType("host_trade_type");
    }

    private static CostDictData dictRow(Long code, Long sort, String label, String value, String status) {
        CostDictData row = new CostDictData();
        row.setDictCode(code);
        row.setDictSort(sort);
        row.setDictLabel(label);
        row.setDictValue(value);
        row.setDictType("cost_trade_type");
        row.setStatus(status);
        return row;
    }
}
