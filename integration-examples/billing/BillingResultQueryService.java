package example.billing;

import com.costplatform.lite.api.CostLiteBillingGateway;
import org.springframework.stereotype.Service;
import java.util.List;
import java.util.Map;

/** 业务系统的费用查询入口，可由业务页面或业务服务调用。 */
@Service
public class BillingResultQueryService {
    private final CostLiteBillingGateway billing;

    public BillingResultQueryService(CostLiteBillingGateway billing) {
        this.billing = billing;
    }

    public Map<String, Object> task(Long taskId) { return billing.getTask(taskId); }
    public List<Map<String, Object>> fees(Long sceneId, String bizNo) { return billing.findResults(sceneId, bizNo); }
    public Map<String, Object> feeDetail(Long resultId) { return billing.getResult(resultId); }
}
