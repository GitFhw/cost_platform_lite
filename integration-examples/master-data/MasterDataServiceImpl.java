package example.integration.masterdata;

import com.costplatform.lite.extension.CostLiteMasterDataClient.Item;
import com.costplatform.lite.extension.CostLiteMasterDataClient.Page;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.stream.Collectors;

/** 示例：查询业务数据并将不同字段名统一为 code、label。 */
@Service
public class MasterDataServiceImpl implements MasterDataService {
    private final CargoRepository cargoRepository;
    private final CountryRepository countryRepository;

    public MasterDataServiceImpl(CargoRepository cargoRepository, CountryRepository countryRepository) {
        this.cargoRepository = cargoRepository;
        this.countryRepository = countryRepository;
    }

    @Override
    public Page getCargoList(String keyword, int pageNum, int pageSize) {
        Result<Cargo> source = cargoRepository.search(keyword, pageNum, pageSize);
        Page page = new Page();
        page.setRows(source.getRows().stream().map(item -> new Item(item.getCargoCode(), item.getCargoName())).collect(Collectors.toList()));
        page.setTotal(source.getTotal());
        page.setHasMore((long) pageNum * pageSize < source.getTotal());
        return page;
    }

    @Override
    public Page getCountryList(String keyword, int pageNum, int pageSize) {
        Result<Country> source = countryRepository.search(keyword, pageNum, pageSize);
        Page page = new Page();
        page.setRows(source.getRows().stream().map(item -> new Item(item.getCountryCode(), item.getCountryName())).collect(Collectors.toList()));
        page.setTotal(source.getTotal());
        page.setHasMore((long) pageNum * pageSize < source.getTotal());
        return page;
    }

    /** 集成项目使用实际的本地服务、Feign 或 HTTP 客户端实现以下查询。 */
    public interface CargoRepository { Result<Cargo> search(String keyword, int pageNum, int pageSize); }
    public interface CountryRepository { Result<Country> search(String keyword, int pageNum, int pageSize); }
    public interface Result<T> { List<T> getRows(); long getTotal(); }
    public interface Cargo { String getCargoCode(); String getCargoName(); }
    public interface Country { String getCountryCode(); String getCountryName(); }
}
