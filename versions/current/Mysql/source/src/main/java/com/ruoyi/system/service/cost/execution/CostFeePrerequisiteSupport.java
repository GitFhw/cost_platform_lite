package com.ruoyi.system.service.cost.execution;

import com.ruoyi.common.exception.ServiceException;
import java.util.*;

/** 前置费目配置保存在规则的 pricingJson 中，运行时只采信本次执行的真实费用结果。 */
public final class CostFeePrerequisiteSupport {
    private CostFeePrerequisiteSupport() { }

    public static List<String> feeCodes(Map<String, Object> config) {
        if (config == null || !config.containsKey("prerequisiteFeeCodes")) return Collections.emptyList();
        Object raw = config.get("prerequisiteFeeCodes");
        if (!(raw instanceof Collection)) throw new ServiceException("前置费目必须是费目编码数组");
        LinkedHashSet<String> codes = new LinkedHashSet<>();
        for (Object value : (Collection<?>) raw) {
            if (!(value instanceof String) || ((String) value).trim().isEmpty()) {
                throw new ServiceException("前置费目编码不能为空");
            }
            codes.add(((String) value).trim());
        }
        mode(config);
        return new ArrayList<>(codes);
    }

    public static String mode(Map<String, Object> config) {
        Object raw = config == null ? null : config.get("prerequisiteMode");
        String value = raw == null ? "ANY" : String.valueOf(raw);
        if (!"ANY".equals(value) && !"ALL".equals(value)) {
            throw new ServiceException("前置费目匹配方式必须为 ANY 或 ALL");
        }
        return value;
    }

    public static boolean matches(Map<String, Object> config, Map<String, Object> calculatedFees) {
        List<String> codes = feeCodes(config);
        if (codes.isEmpty()) return true;
        Map<String, Object> results = calculatedFees == null ? Collections.emptyMap() : calculatedFees;
        // 金额为零也可能是有效基础费；是否命中由本次执行结果是否存在决定。
        return "ALL".equals(mode(config))
                ? codes.stream().allMatch(results::containsKey)
                : codes.stream().anyMatch(results::containsKey);
    }
}
