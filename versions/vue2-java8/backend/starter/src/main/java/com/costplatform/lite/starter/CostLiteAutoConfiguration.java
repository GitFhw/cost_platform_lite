package com.costplatform.lite.starter;

import com.hwfan.lite.config.CostLiteHttpConfig;
import com.hwfan.lite.config.CostLiteProperties;
import com.hwfan.lite.config.CostLiteThreadPoolConfig;
import com.hwfan.lite.config.CostLiteHostCompatibilityConfiguration;
import org.springframework.context.annotation.Configuration;
import org.springframework.boot.autoconfigure.AutoConfigureAfter;
import org.springframework.boot.autoconfigure.condition.ConditionalOnClass;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.Import;

/**
 * 计费核心的嵌入式入口。
 *
 * <p>客户应用只需要依赖此 Starter，计费 Controller、Service、Mapper 和运行时组件
 * 就会注册到客户应用自己的 Spring 容器中，不会启动第二个进程。</p>
 */
@Configuration(proxyBeanMethods = false)
@AutoConfigureAfter({
        CostLiteDedicatedDataSourceConfiguration.class,
        CostLiteHostDataSourceConfiguration.class
})
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
@ConditionalOnClass(CostLiteProperties.class)
@ConditionalOnProperty(prefix = "cost.lite.embedded", name = "enabled", havingValue = "true", matchIfMissing = true)
@EnableConfigurationProperties(CostLiteProperties.class)
@Import({
        CostLiteEmbeddedPersistenceConfiguration.class,
        CostLiteEmbeddedWebConfiguration.class,
        CostLiteHttpConfig.class,
        CostLiteThreadPoolConfig.class,
        CostLiteHostCompatibilityConfiguration.class
})
@ComponentScan(basePackages = {
        "com.hwfan.common.config",
        "com.hwfan.common.core.redis",
        "com.hwfan.common.utils.spring",
        "com.hwfan.lite.controller",
        "com.hwfan.lite.dictionary",
        "com.hwfan.lite.option",
        "com.hwfan.lite.plugin",
        "com.hwfan.lite.service",
        "com.hwfan.lite.web",
        "com.hwfan.system.config.cost",
        "com.hwfan.system.service.cost",
        "com.hwfan.system.service.impl.cost"
})
public class CostLiteAutoConfiguration {
}
