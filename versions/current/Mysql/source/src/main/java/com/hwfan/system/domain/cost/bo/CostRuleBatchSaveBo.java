package com.hwfan.system.domain.cost.bo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.util.ArrayList;
import java.util.List;

/** Atomic workbench edits. Missing rules are retained; deletion must be explicit. */
@Data
public class CostRuleBatchSaveBo {
    @NotNull(message = "所属场景不能为空")
    private Long sceneId;
    @NotNull(message = "所属费用不能为空")
    private Long feeId;
    @Valid
    @NotNull(message = "规则列表不能为空")
    @Size(max = 500, message = "单次最多保存500条规则")
    private List<@NotNull CostRuleSaveBo> rules = new ArrayList<>();
    @Size(max = 500, message = "单次最多删除500条规则")
    private List<@NotNull Long> deleteRuleIds = new ArrayList<>();
    /** Read with GET /cost/rule/batch and send back to reject concurrent edits. */
    private String expectedFingerprint;
}
