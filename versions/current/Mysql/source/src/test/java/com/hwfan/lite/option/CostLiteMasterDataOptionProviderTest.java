package com.hwfan.lite.option;

import com.costplatform.lite.extension.CostLiteMasterDataClient;
import com.costplatform.lite.extension.CostLiteOption;
import com.costplatform.lite.extension.CostLiteOptionPage;
import com.costplatform.lite.extension.CostLiteOptionQuery;
import com.hwfan.common.exception.ServiceException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class CostLiteMasterDataOptionProviderTest {
    @Test
    void exposesCatalogsAndPassesPagingToProjectClient() {
        CostLiteMasterDataClient client = mock(CostLiteMasterDataClient.class);
        ObjectProvider<CostLiteMasterDataClient> beans = mock(ObjectProvider.class);
        when(beans.getIfAvailable()).thenReturn(client);
        when(client.listCatalogs()).thenReturn(Arrays.asList(
                new CostLiteMasterDataClient.Item("cargo", "货种"),
                new CostLiteMasterDataClient.Item("country", "国家地区")));
        CostLiteMasterDataClient.Page sourcePage = new CostLiteMasterDataClient.Page();
        sourcePage.setRows(Collections.singletonList(new CostLiteMasterDataClient.Item("C001", "动力煤")));
        sourcePage.setTotal(31L);
        sourcePage.setHasMore(true);
        when(client.search("cargo", "煤", 2, 20)).thenReturn(sourcePage);
        CostLiteMasterDataOptionProvider provider = new CostLiteMasterDataOptionProvider(beans);
        assertTrue(provider.supports("BUSINESS_MASTER", "cargo"));
        assertFalse(provider.supports("BUSINESS_DICT", "cargo"));
        List<CostLiteOption> catalogs = provider.listCatalogs("BUSINESS_MASTER");
        assertEquals(2, catalogs.size());
        assertEquals("货种", catalogs.get(0).getLabel());
        CostLiteOptionQuery query = new CostLiteOptionQuery();
        query.setOptionSourceCode("cargo");
        query.setKeyword("煤");
        query.setPageNum(2);
        query.setPageSize(20);
        CostLiteOptionPage result = provider.query(query);
        assertEquals("C001", result.getRows().get(0).getValue());
        assertEquals("动力煤", result.getRows().get(0).getLabel());
        assertEquals(31, result.getTotal());
        assertTrue(result.isHasMore());
        verify(client).search("cargo", "煤", 2, 20);
    }

    @Test
    void noIntegrationDoesNotExposeCatalogs() {
        ObjectProvider<CostLiteMasterDataClient> beans = mock(ObjectProvider.class);
        CostLiteMasterDataOptionProvider provider = new CostLiteMasterDataOptionProvider(beans);
        assertFalse(provider.supports("BUSINESS_MASTER", "cargo"));
        assertTrue(provider.listCatalogs("BUSINESS_MASTER").isEmpty());
    }

    @Test
    void rejectsIncompleteContractData() {
        CostLiteMasterDataClient client = mock(CostLiteMasterDataClient.class);
        ObjectProvider<CostLiteMasterDataClient> beans = mock(ObjectProvider.class);
        when(beans.getIfAvailable()).thenReturn(client);
        CostLiteMasterDataClient.Page page = new CostLiteMasterDataClient.Page();
        page.setRows(Collections.singletonList(new CostLiteMasterDataClient.Item("", "货种")));
        page.setTotal(1L);
        page.setHasMore(false);
        when(client.search("cargo", null, 1, 50)).thenReturn(page);
        CostLiteOptionQuery query = new CostLiteOptionQuery();
        query.setOptionSourceCode("cargo");
        assertThrows(ServiceException.class, () -> new CostLiteMasterDataOptionProvider(beans).query(query));
    }
}
