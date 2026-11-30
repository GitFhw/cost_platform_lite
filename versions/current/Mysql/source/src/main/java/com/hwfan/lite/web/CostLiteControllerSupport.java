package com.hwfan.lite.web;

import com.hwfan.common.core.controller.BaseController;
import com.hwfan.common.utils.StringUtils;
import com.hwfan.lite.config.CostLiteProperties;

/**
 * 轻量控制器公共能力。
 */
public abstract class CostLiteControllerSupport extends BaseController {
    protected final CostLiteProperties properties;

    protected CostLiteControllerSupport(CostLiteProperties properties) {
        this.properties = properties;
    }

    protected String operator() {
        try {
            return StringUtils.defaultIfEmpty(getUsername(), configuredOperator());
        } catch (Exception ignored) {
            return configuredOperator();
        }
    }

    private String configuredOperator() {
        return StringUtils.defaultIfEmpty(properties.getOperator(), "lite-admin");
    }
}
