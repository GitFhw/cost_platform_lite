package example.integration.masterdata;

import com.costplatform.lite.extension.CostLiteMasterDataClient.Item;
import com.costplatform.lite.extension.CostLiteMasterDataClient.Page;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.mock.web.MockServletContext;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

import java.util.Collections;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class MasterDataRegistryTest {
    @Test
    void discoversAnnotatedMethodsAndRoutesToTheirServices() throws Exception {
        AnnotationConfigWebApplicationContext context = new AnnotationConfigWebApplicationContext();
        context.setServletContext(new MockServletContext());
        context.register(TestConfiguration.class);
        context.refresh();
        try {
            MasterDataCatalogController controller = context.getBean(MasterDataCatalogController.class);
            List<Item> catalogs = controller.catalogs();
            assertEquals(2, catalogs.size());
            assertEquals("cargo", catalogs.get(0).getCode());
            assertEquals("货种", catalogs.get(0).getLabel());
            assertEquals("country", catalogs.get(1).getCode());
            assertEquals("国家地区", catalogs.get(1).getLabel());
            Page cargo = controller.items("cargo", "煤", 2, 20);
            assertEquals("C001", cargo.getRows().get(0).getCode());
            assertEquals("煤-2-20", cargo.getRows().get(0).getLabel());
            assertEquals("CN", controller.items("country", "", 1, 20).getRows().get(0).getCode());
            MasterDataLocalAdapter localAdapter = new MasterDataLocalAdapter(context.getBean(MasterDataRegistry.class));
            assertEquals("cargo", localAdapter.listCatalogs().get(0).getCode());
            assertEquals("C001", localAdapter.search("cargo", "煤", 2, 20).getRows().get(0).getCode());
            assertThrows(IllegalArgumentException.class, () -> controller.items("catalogs", "", 1, 20));
            assertThrows(IllegalArgumentException.class, () -> controller.items("cargo", "", 0, 20));
            MockMvc mvc = MockMvcBuilders.webAppContextSetup(context).build();
            mvc.perform(get("/cost-master-data/catalogs"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$[0].code").value("cargo"))
                    .andExpect(jsonPath("$[1].label").value("国家地区"));
            mvc.perform(get("/cost-master-data/cargo/items")
                            .param("keyword", "煤").param("pageNum", "2").param("pageSize", "20"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.rows[0].code").value("C001"))
                    .andExpect(jsonPath("$.rows[0].label").value("煤-2-20"));
        } finally { context.close(); }
    }

    @Configuration
    @EnableWebMvc
    static class TestConfiguration {
        @Bean MasterDataRegistry registry(@Qualifier("requestMappingHandlerMapping") ObjectProvider<RequestMappingHandlerMapping> mappings) {
            return new MasterDataRegistry(mappings);
        }
        @Bean MasterDataController controller(MasterDataService service) {
            return new MasterDataController(service);
        }
        @Bean MasterDataCatalogController catalogController(MasterDataRegistry registry) {
            return new MasterDataCatalogController(registry);
        }
        @Bean MasterDataService service() {
            return new MasterDataService() {
                @Override public Page getCargoList(String keyword, int pageNum, int pageSize) {
                    return page("C001", keyword + "-" + pageNum + "-" + pageSize);
                }
                @Override public Page getCountryList(String keyword, int pageNum, int pageSize) {
                    return page("CN", "中国");
                }
                private Page page(String code, String label) {
                    Page result = new Page();
                    result.setRows(Collections.singletonList(new Item(code, label)));
                    result.setTotal(1L);
                    result.setHasMore(false);
                    return result;
                }
            };
        }
    }
}
