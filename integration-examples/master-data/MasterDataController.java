package example.integration.masterdata;

import com.costplatform.lite.extension.CostLiteMasterDataClient.Page;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 业务系统提供：只需在这里添加带注解的主数据接口。 */
@RestController
@RequestMapping("/cost-master-data")
public class MasterDataController {
    private final MasterDataService masterDataService;

    public MasterDataController(MasterDataService masterDataService) {
        this.masterDataService = masterDataService;
    }

    @MasterDataOption(code = "cargo", name = "货种")
    @GetMapping("/cargo")
    public Page getCargoList(@RequestParam(value = "keyword", defaultValue = "") String keyword,
                             @RequestParam(value = "pageNum", defaultValue = "1") int pageNum,
                             @RequestParam(value = "pageSize", defaultValue = "20") int pageSize) {
        return masterDataService.getCargoList(keyword, pageNum, pageSize);
    }

    @MasterDataOption(code = "country", name = "国家地区")
    @GetMapping("/country")
    public Page getCountryList(@RequestParam(value = "keyword", defaultValue = "") String keyword,
                               @RequestParam(value = "pageNum", defaultValue = "1") int pageNum,
                               @RequestParam(value = "pageSize", defaultValue = "20") int pageSize) {
        return masterDataService.getCountryList(keyword, pageNum, pageSize);
    }
}
