package com.ruoyi.lite.service;

import com.costplatform.lite.api.CostLiteBillingGateway;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.module.SimpleModule;
import com.fasterxml.jackson.core.JsonGenerator;
import com.fasterxml.jackson.databind.JsonSerializer;
import com.fasterxml.jackson.databind.SerializerProvider;
import java.io.IOException;
import com.ruoyi.lite.config.CostLiteProperties;
import com.ruoyi.system.domain.cost.CostResultLedger;
import com.ruoyi.system.domain.cost.bo.CostCalcTaskSubmitBo;
import com.ruoyi.system.domain.cost.bo.CostFeeCalculateBo;
import com.ruoyi.system.service.cost.ICostRunService;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** 将公开的 Java 契约转换为计费核心内部运行请求。 */
@Service
public class CostLiteJavaBillingGateway implements CostLiteBillingGateway {
    private final CostLiteBillingService billing;
    private final ICostRunService run;
    private final CostLiteProperties properties;
    private final ObjectMapper mapper;
    private final ObjectMapper resultMapper;

    public CostLiteJavaBillingGateway(CostLiteBillingService billing, ICostRunService run,
                                      CostLiteProperties properties, ObjectMapper mapper) {
        this.billing = billing;
        this.run = run;
        this.properties = properties;
        SimpleModule numericLongs = new SimpleModule();
        JsonSerializer<Long> longSerializer = new JsonSerializer<Long>() {
            @Override
            public void serialize(Long value, JsonGenerator generator, SerializerProvider provider) throws IOException {
                generator.writeNumber(value);
            }
        };
        numericLongs.addSerializer(Long.class, longSerializer);
        numericLongs.addSerializer(Long.TYPE, longSerializer);
        this.mapper = mapper.copy().registerModule(numericLongs);
        this.resultMapper = mapper.copy().enable(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS);
    }

    @Override
    public Map<String, Object> calculate(Long sceneId, Long versionId, String billMonth, Map<String, Object> record) {
        requireSceneAndRecord(sceneId, record);
        CostFeeCalculateBo request = new CostFeeCalculateBo();
        request.setSceneId(sceneId);
        request.setVersionId(versionId);
        request.setBillMonth(billMonth);
        request.setInputJson(writeRecord(record));
        return plainMap(billing.calculate(request));
    }

    @Override
    public Map<String, Object> submit(Long sceneId, Long versionId, String billMonth, String requestNo,
                                      Map<String, Object> record) {
        requireFormal();
        requireSceneAndRecord(sceneId, record);
        requireText(billMonth, "账期不能为空");
        requireText(requestNo, "幂等请求号不能为空");
        Object bizNo = record.get("bizNo");
        if (!(bizNo instanceof String)) {
            throw new IllegalArgumentException("业务记录必须包含字符串类型的 bizNo");
        }
        requireText((String) bizNo, "业务单号 bizNo 不能为空");
        CostCalcTaskSubmitBo request = new CostCalcTaskSubmitBo();
        request.setSceneId(sceneId);
        request.setVersionId(versionId);
        request.setBillMonth(billMonth);
        request.setRequestNo(requestNo);
        request.setTaskType("FORMAL_SINGLE");
        request.setInputJson(writeRecord(record));
        return plainMap(run.submitTask(request));
    }

    @Override
    public Map<String, Object> getTask(Long taskId) {
        requireFormal();
        if (taskId == null) throw new IllegalArgumentException("任务 ID 不能为空");
        return plainMap(run.selectTaskDetail(taskId, 1, 20));
    }

    @Override
    public List<Map<String, Object>> findResults(Long sceneId, String bizNo) {
        requireFormal();
        if (sceneId == null) throw new IllegalArgumentException("场景 ID 不能为空");
        requireText(bizNo, "业务单号不能为空");
        CostResultLedger query = new CostResultLedger();
        query.setSceneId(sceneId);
        query.setBizNo(bizNo);
        List<Map<String, Object>> results = new ArrayList<>();
        for (CostResultLedger row : run.selectResultList(query)) results.add(plainMap(row));
        return results;
    }

    @Override
    public Map<String, Object> getResult(Long resultId) {
        requireFormal();
        if (resultId == null) throw new IllegalArgumentException("费用结果 ID 不能为空");
        return plainMap(run.selectResultDetail(resultId));
    }

    private void requireFormal() {
        if (!properties.isFormalEnabled()) throw new IllegalStateException("正式核算能力未启用：请初始化正式表并设置 cost.lite.formal-enabled=true");
    }

    private void requireSceneAndRecord(Long sceneId, Map<String, Object> record) {
        if (sceneId == null || record == null || record.isEmpty()) throw new IllegalArgumentException("场景 ID 和业务记录不能为空");
    }

    private void requireText(String value, String message) {
        if (value == null || value.trim().isEmpty()) throw new IllegalArgumentException(message);
    }

    private String writeRecord(Map<String, Object> record) {
        try {
            return mapper.writeValueAsString(record);
        } catch (JsonProcessingException ex) {
            throw new IllegalArgumentException("业务记录不能转换为 JSON", ex);
        }
    }

    private Map<String, Object> plainMap(Object value) {
        return resultMapper.convertValue(value, new TypeReference<Map<String, Object>>() {});
    }
}
