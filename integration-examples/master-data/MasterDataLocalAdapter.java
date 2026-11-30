package example.integration.masterdata;

import com.costplatform.lite.extension.CostLiteMasterDataClient;
import org.springframework.stereotype.Component;

import java.util.List;

/** 同进程集成示例：以 Java 方法调用主数据目录和查询，不发起 HTTP 请求。 */
@Component
public class MasterDataLocalAdapter implements CostLiteMasterDataClient {
    private final MasterDataRegistry registry;

    public MasterDataLocalAdapter(MasterDataRegistry registry) {
        this.registry = registry;
    }

    @Override
    public List<Item> listCatalogs() {
        return registry.catalogs();
    }

    @Override
    public Page search(String catalogCode, String keyword, int pageNum, int pageSize) {
        return registry.search(catalogCode, keyword, pageNum, pageSize);
    }
}
