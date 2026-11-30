package com.hwfan.system.domain.vo;

import com.hwfan.system.domain.cost.bo.CostRuleSaveBo;
import lombok.Data;

import java.util.List;

/** Full fee rule graph plus a concurrency token for the workbench. */
@Data
public class CostRuleBatchVo {
    private Long sceneId;
    private Long feeId;
    private List<CostRuleSaveBo> rules;
    private String fingerprint;
}
