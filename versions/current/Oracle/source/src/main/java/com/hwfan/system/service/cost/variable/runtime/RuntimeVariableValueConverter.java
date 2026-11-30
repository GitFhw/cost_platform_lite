package com.hwfan.system.service.cost.variable.runtime;

import com.hwfan.system.service.impl.cost.CostRunServiceImpl;

@FunctionalInterface
public interface RuntimeVariableValueConverter {
    Object convert(Object value, CostRunServiceImpl.RuntimeVariable variable);
}
