# Java 8 / Oracle 计费后端

目标：Java 8、Spring Boot 2.5.6、Spring Cloud 2020.0.4、Spring Cloud Alibaba 2021.1、Nacos Client 2.0.3、Oracle。此目录预留给适配后的计费核心、Starter、SQL 和验证工程，目前尚无可运行实现。

后续以现有 Oracle 计费源码为功能基线，验证宿主依赖和数据源配置，提供稳定的 Java 计费及费用查询入口。主数据和业务字典由宿主适配；不要把客户专用业务代码放入通用核心。当前 Oracle 核心采用 Spring Boot 2.7.18，并且其 `-proc:full` 编译配置无法直接由本机 JDK 8 构建，需要在此版本改造和验证。
