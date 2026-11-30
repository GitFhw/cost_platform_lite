package com.hwfan.lite.option;

import com.costplatform.lite.extension.CostLiteBusinessDictionaryClient;
import com.costplatform.lite.extension.CostLiteOptionPage;
import com.costplatform.lite.extension.CostLiteOptionQuery;
import com.hwfan.common.exception.ServiceException;
import com.hwfan.lite.config.CostLiteProperties;
import com.hwfan.lite.controller.CostLiteOptionCatalogController;
import com.hwfan.lite.controller.CostLiteVariableOptionController;
import com.hwfan.system.domain.cost.CostVariable;
import com.hwfan.system.mapper.CostDictDataMapper;
import com.hwfan.system.service.cost.ICostVariableService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import java.util.Arrays;
import java.util.Collections;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class CostLiteBusinessDictionaryOptionProviderTest {
    @Test void dictionaryTypeFlowsFromVariableToCompleteMatrixOptions() {
        CostLiteBusinessDictionaryClient client = mock(CostLiteBusinessDictionaryClient.class);
        ObjectProvider<CostLiteBusinessDictionaryClient> beans = mock(ObjectProvider.class);
        when(beans.getIfAvailable()).thenReturn(client);
        CostLiteBusinessDictionaryClient.Item disabled = new CostLiteBusinessDictionaryClient.Item("UNMOOR", "解缆");
        disabled.setDisabled(true);
        when(client.findByType("audit_node")).thenReturn(Arrays.asList(
                new CostLiteBusinessDictionaryClient.Item("MOOR", "系缆"), disabled));
        CostLiteBusinessDictionaryOptionProvider provider = new CostLiteBusinessDictionaryOptionProvider(beans);
        CostVariable variable = new CostVariable();
        variable.setVariableId(7L); variable.setVariableCode("CABLE_TYPE");
        variable.setOptionSourceType("BUSINESS_DICT"); variable.setOptionSourceCode("audit_node");
        ICostVariableService variables = mock(ICostVariableService.class);
        when(variables.selectVariableById(7L)).thenReturn(variable);
        CostLiteProperties properties = new CostLiteProperties();
        CostLiteVariableOptionController controller = new CostLiteVariableOptionController(properties, variables,
                mock(CostDictDataMapper.class), Collections.singletonList(provider));
        CostLiteOptionPage page = (CostLiteOptionPage) controller.options(7L, "", 1, 101).get("data");
        assertEquals(2, page.getTotal());
        assertTrue(page.isHasOptionSnapshot());
        assertEquals("MOOR", page.getRows().get(0).getValue());
        assertEquals("系缆", page.getRows().get(0).getLabel());
        assertTrue(page.getRows().get(1).isDisabled());
        CostLiteOptionCatalogController catalog = new CostLiteOptionCatalogController(properties, Collections.singletonList(provider));
        assertEquals(200, catalog.preview("audit_node", "BUSINESS_DICT", "", 1, 20).get("code"));
        verify(client, times(2)).findByType("audit_node");
    }

    @Test void partialOrEmptyDictionaryIsNotPresentedAsCompleteSnapshot() {
        CostLiteBusinessDictionaryClient client = mock(CostLiteBusinessDictionaryClient.class);
        ObjectProvider<CostLiteBusinessDictionaryClient> beans = mock(ObjectProvider.class);
        when(beans.getIfAvailable()).thenReturn(client);
        when(client.findByType("types")).thenReturn(Arrays.asList(
                new CostLiteBusinessDictionaryClient.Item("1", "一"), new CostLiteBusinessDictionaryClient.Item("2", "二")));
        CostLiteBusinessDictionaryOptionProvider provider = new CostLiteBusinessDictionaryOptionProvider(beans);
        CostLiteOptionQuery query = new CostLiteOptionQuery(); query.setOptionSourceCode("types"); query.setPageSize(1);
        CostLiteOptionPage page = provider.query(query);
        assertTrue(page.isHasMore()); assertFalse(page.isHasOptionSnapshot());
        query.setPageNum(2); assertFalse(provider.query(query).isHasOptionSnapshot());
        when(client.findByType("types")).thenReturn(Collections.emptyList());
        query.setPageNum(1); assertFalse(provider.query(query).isHasOptionSnapshot());
        when(client.findByType("types")).thenReturn(null);
        assertThrows(ServiceException.class, () -> provider.query(query));
    }
}
