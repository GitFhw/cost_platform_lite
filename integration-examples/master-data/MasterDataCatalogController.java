package example.integration.masterdata;

import com.costplatform.lite.extension.CostLiteMasterDataClient.Item;
import com.costplatform.lite.extension.CostLiteMasterDataClient.Page;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** 固定目录和统一查询入口；新增业务方法时不需要修改此类。 */
@RestController
@RequestMapping("/cost-master-data")
public class MasterDataCatalogController {
    private final MasterDataRegistry registry;

    public MasterDataCatalogController(MasterDataRegistry registry) { this.registry = registry; }

    @GetMapping("/catalogs")
    public List<Item> catalogs() { return registry.catalogs(); }

    @GetMapping("/{catalogCode}/items")
    public Page items(@PathVariable("catalogCode") String catalogCode,
                      @RequestParam(value = "keyword", defaultValue = "") String keyword,
                      @RequestParam(value = "pageNum", defaultValue = "1") int pageNum,
                      @RequestParam(value = "pageSize", defaultValue = "20") int pageSize) {
        return registry.search(catalogCode, keyword, pageNum, pageSize);
    }
}
