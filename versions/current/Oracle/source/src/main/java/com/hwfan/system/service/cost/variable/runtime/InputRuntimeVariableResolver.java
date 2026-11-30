package com.hwfan.system.service.cost.variable.runtime;

import com.hwfan.common.utils.StringUtils;
import com.hwfan.system.service.impl.cost.CostRunServiceImpl;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import static com.hwfan.system.service.cost.constant.CostDomainConstants.*;

@Component
@Order(30)
public class InputRuntimeVariableResolver implements RuntimeVariableResolver {
    @Override
    public boolean supports(RuntimeVariableResolveContext context) {
        CostRunServiceImpl.RuntimeVariable variable = context.getVariable();
        return variable != null && StringUtils.equalsIgnoreCase(SOURCE_TYPE_INPUT, variable.sourceType);
    }

    @Override
    public Object resolve(RuntimeVariableResolveContext context,
                          RuntimeVariableResolveSupport support,
                          RuntimeVariableResolverChain chain) {
        return support.resolveInputVariableValue(context.getBaseContext(), context.getVariable());
    }
}
