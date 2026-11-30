package com.hwfan.lite.config;

import org.springframework.beans.factory.DisposableBean;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import java.util.concurrent.ThreadPoolExecutor;

/** 计费任务线程池，避免向宿主暴露同类型的 Spring 线程池 Bean。 */
public class CostLiteTaskExecutor implements DisposableBean {
    private final ThreadPoolTaskExecutor delegate;

    public CostLiteTaskExecutor() {
        delegate = new ThreadPoolTaskExecutor();
        delegate.setCorePoolSize(8);
        delegate.setMaxPoolSize(32);
        delegate.setQueueCapacity(500);
        delegate.setKeepAliveSeconds(60);
        delegate.setThreadNamePrefix("cost-lite-run-");
        delegate.setWaitForTasksToCompleteOnShutdown(true);
        delegate.setAwaitTerminationSeconds(30);
        delegate.setAllowCoreThreadTimeOut(true);
        delegate.setRejectedExecutionHandler(new ThreadPoolExecutor.CallerRunsPolicy());
        delegate.initialize();
    }

    public void execute(Runnable task) {
        delegate.execute(task);
    }

    public ThreadPoolExecutor getThreadPoolExecutor() {
        return delegate.getThreadPoolExecutor();
    }

    public int getCorePoolSize() {
        return delegate.getCorePoolSize();
    }

    @Override
    public void destroy() {
        delegate.destroy();
    }
}
