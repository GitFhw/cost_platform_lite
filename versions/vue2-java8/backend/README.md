# Java 8 / Oracle 计费后端

本版本面向 Java 8、Spring Boot 2.5.6、MyBatis Plus 3.4.3 和 Oracle，与现有 MySQL / Oracle 版本分目录维护。Spring Cloud、Nacos 和具体数据源由集成项目提供。

- `source`：计费核心源码，包名使用 `com.hwfan`。
- `isolated`：嵌入式核心，将内部实现隔离至 `com.costplatform.lite.internal.hwfan`。
- `starter`：宿主项目引入的 Spring Boot Starter，以及稳定的计费和扩展接口。
- `server`：独立运行入口；嵌入宿主时不需要启动此服务。
- `sql`：Oracle 初始化脚本，只适用于新库，执行前核对同名对象。
- `example`：独立服务配置示例。

专煤已通过 JDK 8 构建和模拟数据源集成测试；真实 Oracle、Nacos 和业务数据链路仍需在目标环境验证。主数据、业务字典和业务记录组织逻辑由宿主实现，不打进通用核心。首次使用需要先构建并将 core、isolated 和 starter 安装或发布到 Maven 仓库。