package com.hwfan.system.service.cost.variable;

import com.hwfan.system.domain.cost.CostVariable;

public interface VariableSourceHandlerSupport {
    void validateDictTypeExists(String dictType);

    void validateRemoteVariableConfig(CostVariable variable);

    void validateFormulaVariableConfig(CostVariable variable);
}
