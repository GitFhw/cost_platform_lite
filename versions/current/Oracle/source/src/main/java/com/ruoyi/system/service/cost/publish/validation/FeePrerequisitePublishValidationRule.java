package com.ruoyi.system.service.cost.publish.validation;

import com.ruoyi.system.domain.vo.CostPublishCheckItemVo;
import com.ruoyi.system.service.cost.ICostExpressionService;
import com.ruoyi.system.service.cost.execution.CostFeePrerequisiteSupport;
import org.springframework.stereotype.Component;

import java.util.*;

/** 前置命中条件与金额公式的费目引用共用同一依赖图，避免发布后无法排序执行。 */
@Component
public class FeePrerequisitePublishValidationRule implements PublishValidationRule {
    private final ICostExpressionService expressionService;

    public FeePrerequisitePublishValidationRule(ICostExpressionService expressionService) {
        this.expressionService = expressionService;
    }

    @Override
    public void validate(PublishValidationContext context, List<CostPublishCheckItemVo> items) {
        List<String> errors = new ArrayList<>();
        Map<String, Set<String>> graph = new LinkedHashMap<>();
        context.getFeesByCode().keySet().forEach(code -> graph.put(code, new LinkedHashSet<>()));
        for (Map<String, Object> rule : context.getRulesByCode().values()) {
            String feeCode = PublishValidationSupport.stringValue(rule.get("feeCode"));
            String label = PublishValidationSupport.assetLabel(rule, "ruleName", "ruleCode");
            Set<String> dependencies = graph.computeIfAbsent(feeCode, ignored -> new LinkedHashSet<>());
            try {
                Map<String, Object> pricing = PublishJsonSupport.parseJsonMap(PublishValidationSupport.stringValue(rule.get("pricingJson")));
                CostFeePrerequisiteSupport.mode(pricing);
                for (String code : CostFeePrerequisiteSupport.feeCodes(pricing)) {
                    Map<String, Object> fee = context.getFeesByCode().get(code);
                    if (code.equals(feeCode)) errors.add(label + "：前置费目不能引用自身");
                    else if (fee == null || (fee.get("status") != null && !"0".equals(String.valueOf(fee.get("status"))))) {
                        errors.add(label + "：前置费目不存在或未启用 " + code);
                    } else dependencies.add(code);
                }
                String expression = PublishValidationSupport.stringValue(rule.get("amountFormula"));
                Map<String, Object> formula = context.getFormulasByCode().get(PublishValidationSupport.stringValue(rule.get("amountFormulaCode")));
                if (formula != null) expression = PublishValidationSupport.stringValue(formula.get("formulaExpr"));
                if (!expression.trim().isEmpty()) {
                    for (String code : expressionService.extractFeeReferences(expression)) {
                        if (!code.equals(feeCode)) dependencies.add(code);
                    }
                }
            } catch (RuntimeException exception) {
                errors.add(label + "：" + exception.getMessage());
            }
        }
        Set<String> visited = new HashSet<>();
        for (String code : graph.keySet()) detectCycle(code, graph, visited, new LinkedHashSet<>(), errors);
        items.add(errors.isEmpty()
                ? PublishValidationSupport.checkItem("PASS", "FEE_PREREQUISITE_OK", "费目前置与执行顺序", "前置费目有效，未发现费目循环依赖。")
                : PublishValidationSupport.checkItem("BLOCK", "FEE_PREREQUISITE_INVALID", "费目前置与执行顺序", String.join("；", errors)));
    }

    private void detectCycle(String code, Map<String, Set<String>> graph, Set<String> visited,
                             LinkedHashSet<String> visiting, List<String> errors) {
        if (visited.contains(code)) return;
        if (!visiting.add(code)) {
            errors.add("费目存在循环依赖：" + String.join(" -> ", visiting) + " -> " + code);
            return;
        }
        for (String dependency : graph.getOrDefault(code, Collections.emptySet())) {
            detectCycle(dependency, graph, visited, visiting, errors);
        }
        visiting.remove(code);
        visited.add(code);
    }
}
