package example.billing;

import com.costplatform.lite.api.CostLiteBillingGateway;
import org.springframework.stereotype.Service;
import java.util.LinkedHashMap;
import java.util.Map;

/** 复制到业务系统后，替换业务数据查询和场景配置。 */
@Service
public class BillingEntryService {
    private final CostLiteBillingGateway billing;
    private final BusinessRecordRepository records;

    public BillingEntryService(CostLiteBillingGateway billing, BusinessRecordRepository records) {
        this.billing = billing;
        this.records = records;
    }

    public Map<String, Object> submit(Long sceneId, Long versionId, String billMonth, String requestNo, String bizNo) {
        // 用项目真实业务服务读取整条待计费记录；示例不是计费要素列表。
        Map<String, Object> record = new LinkedHashMap<>(records.findRecord(bizNo));
        record.put("bizNo", bizNo);
        return billing.submit(sceneId, versionId, billMonth, requestNo, record);
    }

    /** 示例占位接口：接入时用项目现有 Service、Repository 等替换。 */
    public interface BusinessRecordRepository {
        Map<String, Object> findRecord(String bizNo);
    }
}
