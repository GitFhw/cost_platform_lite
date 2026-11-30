package com.costplatform.lite.api;

import java.util.List;
import java.util.Map;

/** 同进程集成的 Java 入口。业务记录的字段按要素配置的取值路径读取。 */
public interface CostLiteBillingGateway {
    /** 同步计算，不生成正式费用台账。 */
    Map<String, Object> calculate(Long sceneId, Long versionId, String billMonth, Map<String, Object> record);

    /** 提交单笔正式核算，异步生成费用台账。requestNo 应由业务系统稳定生成，用于幂等。 */
    Map<String, Object> submit(Long sceneId, Long versionId, String billMonth, String requestNo,
                               Map<String, Object> record);

    /** 查看正式任务状态。 */
    Map<String, Object> getTask(Long taskId);

    /** 按场景和业务单号查询正式费用台账；返回该业务单号的全部匹配费用。 */
    List<Map<String, Object>> findResults(Long sceneId, String bizNo);

    /** 查看单条正式费用及追溯信息。 */
    Map<String, Object> getResult(Long resultId);
}
