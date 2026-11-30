package com.hwfan.system.service.cost.variable;

import com.hwfan.system.domain.cost.CostVariable;

public interface VariableSourceHandler {
    boolean supports(String sourceType);

    void validate(CostVariable variable, VariableSourceHandlerSupport support);

    void normalize(CostVariable variable);
}
