# Vue 2 / Java 8 / Oracle 版本

这是独立维护的通用技术版本目录，适用于相同技术栈的业务系统。专煤是首个接入项目，业务专有逻辑留在业务项目。

| 部分 | 目标版本 |
| --- | --- |
| Vue | 2.6.14 |
| Element UI | 2.15.7 |
| Vue CLI | @vue/cli-service ^5.0.4 |
| Java | 8 |
| Spring Boot | 2.5.6 |
| Spring Cloud | 2020.0.4 |
| Spring Cloud Alibaba | 2021.1 |
| Nacos Client | 2.0.3 |
| 数据库 | Oracle |

- [frontend](frontend/README.md)：Vue 2 工作台源码和构建入口。
- [backend](backend/README.md)：Java 8 + Spring Boot 2.5.6 + Oracle 计费源码和 Starter。

前后端源码和 Java 调用入口已适配，并完成本地构建、模拟数据源集成测试及工作台基础交互验证。真实 Oracle、Nacos、权限和业务数据链路仍需在目标环境联调；请使用本目录构建的制品。

以现有计费规则、版本管理、试算、正式核算和费用结果行为为基线，继续验证页面、规则引擎、数据库、事务、宿主依赖和业务适配；业务主数据、业务字典及待计费记录由接入项目提供。集成时应核对目标项目现有改动及其工程规范。
