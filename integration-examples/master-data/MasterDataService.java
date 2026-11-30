package example.integration.masterdata;

import com.costplatform.lite.extension.CostLiteMasterDataClient.Page;

/** 业务查询由集成项目实现。 */
public interface MasterDataService {
    Page getCargoList(String keyword, int pageNum, int pageSize);
    Page getCountryList(String keyword, int pageNum, int pageSize);
}
