package example.integration.masterdata;

import com.costplatform.lite.extension.CostLiteMasterDataClient;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.stereotype.Component;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;

import java.util.List;

/** 示例：宿主使用自己的 Feign 客户端连接业务系统 Controller。 */
@Component
public class MasterDataFeignAdapter implements CostLiteMasterDataClient {
    private final RemoteMasterDataApi api;
    public MasterDataFeignAdapter(RemoteMasterDataApi api) { this.api = api; }
    @Override public List<Item> listCatalogs() { return api.catalogs(); }
    @Override public Page search(String catalogCode, String keyword, int pageNum, int pageSize) {
        return api.items(catalogCode, keyword, pageNum, pageSize);
    }

    @FeignClient(name = "business-master-service", contextId = "costLiteMasterData")
    public interface RemoteMasterDataApi {
        @GetMapping("/cost-master-data/catalogs")
        List<Item> catalogs();
        @GetMapping("/cost-master-data/{catalogCode}/items")
        Page items(@PathVariable("catalogCode") String catalogCode,
                   @RequestParam("keyword") String keyword,
                   @RequestParam("pageNum") int pageNum,
                   @RequestParam("pageSize") int pageSize);
    }
}
