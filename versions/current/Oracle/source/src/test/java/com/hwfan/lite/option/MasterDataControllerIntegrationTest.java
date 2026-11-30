package com.hwfan.lite.option;

import com.costplatform.lite.extension.CostLiteMasterDataClient;
import com.costplatform.lite.extension.CostLiteOptionPage;
import com.hwfan.lite.config.CostLiteProperties;
import com.hwfan.lite.controller.CostLiteOptionCatalogController;
import com.hwfan.lite.controller.CostLiteVariableOptionController;
import com.hwfan.system.domain.cost.CostVariable;
import com.hwfan.system.mapper.CostDictDataMapper;
import com.hwfan.system.service.cost.ICostVariableService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;

import java.util.Collections;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class MasterDataControllerIntegrationTest {
    @Test
    void projectCatalogAndSourceCodeReachMatrixOptions() {
        CostLiteMasterDataClient client = mock(CostLiteMasterDataClient.class);
        ObjectProvider<CostLiteMasterDataClient> beans = mock(ObjectProvider.class);
        when(beans.getIfAvailable()).thenReturn(client);
        when(client.listCatalogs()).thenReturn(Collections.singletonList(new CostLiteMasterDataClient.Item("cargo", "货种")));
        CostLiteMasterDataClient.Page page = new CostLiteMasterDataClient.Page();
        page.setRows(Collections.singletonList(new CostLiteMasterDataClient.Item("SOURCE-01", "动力煤")));
        page.setTotal(1L);
        page.setHasMore(false);
        when(client.search("cargo", "煤", 1, 20)).thenReturn(page);
        CostLiteMasterDataOptionProvider provider = new CostLiteMasterDataOptionProvider(beans);
        CostLiteProperties properties = new CostLiteProperties();
        CostLiteOptionCatalogController catalog = new CostLiteOptionCatalogController(properties, Collections.singletonList(provider));
        List<?> catalogs = (List<?>) catalog.list("BUSINESS_MASTER").get("data");
        assertEquals("cargo", ((Map<?, ?>) catalogs.get(0)).get("code"));
        assertEquals("货种", ((Map<?, ?>) catalogs.get(0)).get("name"));
        CostVariable variable = new CostVariable();
        variable.setVariableId(7L);
        variable.setVariableCode("CARGO");
        variable.setOptionSourceType("BUSINESS_MASTER");
        variable.setOptionSourceCode("cargo");
        ICostVariableService variables = mock(ICostVariableService.class);
        when(variables.selectVariableById(7L)).thenReturn(variable);
        CostLiteVariableOptionController options = new CostLiteVariableOptionController(properties, variables,
                mock(CostDictDataMapper.class), Collections.singletonList(provider));
        CostLiteOptionPage result = (CostLiteOptionPage) options.options(7L, "煤", 1, 20).get("data");
        assertEquals("SOURCE-01", result.getRows().get(0).getValue());
        assertEquals("动力煤", result.getRows().get(0).getLabel());
        verify(client).search("cargo", "煤", 1, 20);
    }
}
