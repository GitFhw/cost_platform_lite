package com.hwfan.lite.config;

import com.hwfan.system.service.ISysConfigService;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;

import static org.junit.jupiter.api.Assertions.assertTrue;

class CostLiteHostCompatibilityConfigurationTest {
    @Test
    void suppliesFallbackOnlyWhenHostHasNoConfigService() {
        try (AnnotationConfigApplicationContext context = new AnnotationConfigApplicationContext(
                CostLiteHostCompatibilityConfiguration.class)) {
            assertTrue(LiteSysConfigService.class.isInstance(context.getBean(ISysConfigService.class)));
        }
    }

    @Test
    void preservesHostConfigService() {
        try (AnnotationConfigApplicationContext context = new AnnotationConfigApplicationContext()) {
            context.registerBean("hostConfigService", ISysConfigService.class, LiteSysConfigService::new);
            context.register(CostLiteHostCompatibilityConfiguration.class);
            context.refresh();
            assertTrue(LiteSysConfigService.class.isInstance(context.getBean(ISysConfigService.class)));
            assertTrue(LiteSysConfigService.class.isInstance(context.getBean("hostConfigService")));
        }
    }
}
