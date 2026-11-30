package com.hwfan.lite;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.data.redis.autoconfigure.DataRedisAutoConfiguration;
import org.springframework.boot.data.redis.autoconfigure.DataRedisRepositoriesAutoConfiguration;
import org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import com.hwfan.lite.config.CostLiteProperties;

/**
 * 轻量计费平台独立启动入口。
 *
 * <p>这里只扫描母体计费服务和必要的基础 Mapper，不扫描完整若依后台，
 * 让交付给业务系统的 JAR 保持边界清晰。</p>
 */
@SpringBootApplication(
        scanBasePackages = {
                "com.hwfan.lite",
                "com.hwfan.common.core.redis",
                "com.hwfan.system.config.cost",
                "com.hwfan.system.service.cost",
                "com.hwfan.system.service.impl.cost"
        },
        exclude = {
                DataRedisAutoConfiguration.class,
                DataRedisRepositoriesAutoConfiguration.class,
                UserDetailsServiceAutoConfiguration.class
        }
)
@EnableConfigurationProperties(CostLiteProperties.class)
public class CostLiteApplication {
    public static void main(String[] args) {
        SpringApplication.run(CostLiteApplication.class, args);
    }
}
