package com.hwfan.system.service.cost.variable.runtime;

import com.hwfan.common.exception.ServiceException;
import com.hwfan.common.utils.StringUtils;
import com.hwfan.system.service.impl.cost.CostRunServiceImpl;
import org.springframework.stereotype.Service;

import static com.hwfan.system.service.cost.constant.CostDomainConstants.*;

import java.math.BigDecimal;

@Service
public class RuntimeVariableValueConverterImpl implements RuntimeVariableValueConverter {
    @Override
    public Object convert(Object value, CostRunServiceImpl.RuntimeVariable variable) {
        if (variable == null) {
            return value;
        }
        String dataType = variable.dataType;
        Object defaultValue = variable.defaultValue;
        if (DATA_TYPE_NUMBER.equalsIgnoreCase(dataType)) {
            return toBigDecimal(value == null ? defaultValue : value);
        }
        if (DATA_TYPE_BOOLEAN.equalsIgnoreCase(dataType)) {
            return convertBoolean(value == null ? defaultValue : value);
        }
        if ("JSON".equalsIgnoreCase(dataType)) {
            throw new ServiceException("要素[" + variable.variableCode + "]使用的结构化数据类型已取消，请改为配置具体字段要素");
        }
        if (value == null) {
            return defaultValue;
        }
        return value;
    }

    private BigDecimal toBigDecimal(Object value) {
        if (value == null || StringUtils.isEmpty(String.valueOf(value))) {
            return null;
        }
        if (value instanceof BigDecimal) {
            return (BigDecimal) value;
        }
        try {
            return new BigDecimal(String.valueOf(value).trim());
        } catch (Exception e) {
            return null;
        }
    }

    private Boolean convertBoolean(Object value) {
        if (value == null) {
            return Boolean.FALSE;
        }
        if (value instanceof Boolean) {
            return (Boolean) value;
        }
        String normalized = String.valueOf(value);
        return "true".equalsIgnoreCase(normalized) || "1".equals(normalized);
    }
}
