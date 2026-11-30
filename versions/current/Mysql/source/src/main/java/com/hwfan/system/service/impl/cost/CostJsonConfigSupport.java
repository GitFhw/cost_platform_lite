package com.hwfan.system.service.impl.cost;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hwfan.common.exception.ServiceException;
import com.hwfan.common.utils.StringUtils;

/** JSON database columns accept SQL NULL, never an empty document or trailing JSON content. */
final class CostJsonConfigSupport {
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private CostJsonConfigSupport() { }

    static String normalizeOptional(String value, String label) {
        String normalized = StringUtils.trimToNull(value);
        if (normalized == null) {
            return null;
        }
        try {
            MAPPER.reader().with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS).readTree(normalized);
            return normalized;
        } catch (Exception ex) {
            throw new ServiceException(label + "格式不合法，请输入有效JSON");
        }
    }
}
