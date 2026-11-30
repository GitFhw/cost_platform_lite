package com.hwfan.system.service.cost.publish.validation;

import com.hwfan.system.domain.vo.CostPublishCheckItemVo;

import java.util.List;

public interface PublishValidationRule {
    void validate(PublishValidationContext context, List<CostPublishCheckItemVo> items);
}
