package com.hwfan.system.service.cost.variable.runtime;

import com.hwfan.common.exception.ServiceException;
import com.hwfan.system.service.impl.cost.CostRunServiceImpl;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Collections;
import java.util.LinkedHashMap;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class InputFieldResolutionTest {
    @Test
    void numericElementReadsNestedBusinessInput() {
        RuntimeVariableResolutionService service = new RuntimeVariableResolutionService(
                new RuntimeVariableResolverChain(new InputRuntimeVariableResolver()), null);
        CostRunServiceImpl.RuntimeVariable variable = new CostRunServiceImpl.RuntimeVariable();
        variable.variableCode = "EQUIPMENT_HOURS";
        variable.sourceType = "INPUT";
        variable.dataType = "NUMBER";
        variable.dataPath = "workRecord.equipment.hours";

        Object result = service.resolve(null, variable,
                Collections.singletonMap("workRecord", Collections.singletonMap("equipment",
                        Collections.singletonMap("hours", 8))),
                new LinkedHashMap<>(), Collections.singletonMap(variable.variableCode, variable),
                new java.util.LinkedHashSet<>(), null, new RuntimeVariableValueConverterImpl());

        assertEquals(new BigDecimal("8"), result);
    }

    @Test
    void structuredElementTypeIsRejected() {
        CostRunServiceImpl.RuntimeVariable variable = new CostRunServiceImpl.RuntimeVariable();
        variable.variableCode = "EQUIPMENT";
        variable.dataType = "JSON";

        assertThrows(ServiceException.class, () -> new RuntimeVariableValueConverterImpl()
                .convert(Collections.singletonMap("hours", 8), variable));
    }
}
