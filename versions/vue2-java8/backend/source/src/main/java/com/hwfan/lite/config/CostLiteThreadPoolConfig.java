package com.hwfan.lite.config;

import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledThreadPoolExecutor;
import java.util.concurrent.ThreadPoolExecutor;

/**
 * 轻量宿主所需的最小线程池。
 *
 * <p>Bean 名称使用 costLite 前缀，避免与客户应用自己的线程池发生名称冲突。</p>
 */
@Configuration
public class CostLiteThreadPoolConfig {
    @Bean(name = "costLiteThreadPoolTaskExecutor")
    @ConditionalOnMissingBean(name = "costLiteThreadPoolTaskExecutor")
    public CostLiteTaskExecutor costLiteThreadPoolTaskExecutor() {
        return new CostLiteTaskExecutor();
    }

    @Bean(name = "costLiteScheduledExecutorService", destroyMethod = "shutdown")
    @ConditionalOnMissingBean(name = "costLiteScheduledExecutorService")
    public ScheduledExecutorService costLiteScheduledExecutorService() {
        return new ScheduledThreadPoolExecutor(
                2,
                runnable -> {
                    Thread thread = new Thread(runnable, "cost-lite-schedule");
                    thread.setDaemon(true);
                    return thread;
                },
                new ThreadPoolExecutor.CallerRunsPolicy());
    }
}
