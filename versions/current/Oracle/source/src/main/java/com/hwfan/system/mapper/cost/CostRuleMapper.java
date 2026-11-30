package com.hwfan.system.mapper.cost;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.hwfan.system.domain.cost.CostRule;
import com.hwfan.system.domain.cost.CostRuleCondition;
import com.hwfan.system.domain.cost.CostRuleTier;
import com.hwfan.system.domain.vo.CostRuleGovernanceCheckVo;

import org.apache.ibatis.annotations.Options;
import org.apache.ibatis.annotations.Select;

import java.util.List;
import java.util.Map;

/**
 * 规则中心 Mapper
 *
 * @author HwFan
 */
public interface CostRuleMapper extends BaseMapper<CostRule> {
    /** 费用锁取得后重新读取，避免 MyBatis 会话缓存返回锁前归属。 */
    @Select("SELECT * FROM cost_rule WHERE rule_id = #{ruleId} FOR UPDATE")
    @Options(useCache = false, flushCache = Options.FlushCachePolicy.TRUE)
    CostRule selectFreshById(Long ruleId);

    /**
     * 查询规则列表
     */
    List<CostRule> selectRuleList(CostRule rule);

    /**
     * 查询规则统计
     */
    Map<String, Object> selectRuleStats(CostRule rule);

    /**
     * 查询规则治理预检查
     */
    CostRuleGovernanceCheckVo selectRuleGovernanceCheck(Long ruleId);

    /**
     * 查询规则条件
     */
    List<CostRuleCondition> selectConditionsByRuleId(Long ruleId);

    /**
     * 查询规则阶梯
     */
    List<CostRuleTier> selectTiersByRuleId(Long ruleId);

    /**
     * 批量删除规则条件
     */
    int deleteConditionsByRuleIds(Long[] ruleIds);

    /**
     * 批量删除规则阶梯
     */
    int deleteTiersByRuleIds(Long[] ruleIds);
}
