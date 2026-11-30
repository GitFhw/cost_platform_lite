# 轻量计费平台

仓库按技术版本维护前后端源码；具体业务系统的查询、主数据和字典接入由业务系统实现。

| 目录 | 用途 | 当前状态 |
| --- | --- | --- |
| [versions/current](versions/current/README.md) | 现有 Vue 3 工作台，以及 MySQL、Oracle 后端 | 保留现有源码和本地启动方式；各后端依赖版本不同，详见目录说明。 |
| [versions/vue2-java8](versions/vue2-java8/README.md) | Vue 2 + Element UI、Java 8 + Spring Boot 2.5.6 + Oracle 版本 | 已移植并完成本地构建及模拟集成测试；真实环境联调待完成。 |
| [integration-examples](integration-examples/) | 业务主数据、字典、计费与费用查询的接入示例 | 模板按各业务系统实际数据和权限调整，不是平台独立服务。 |
| [tools](tools/README.md) | 本地验收、数据处理及 SQL 生成工具 | 操作对象与路径以工具说明为准。 |

## 现有版本本地开发

从仓库根目录启动前端开发服务：

```powershell
cd versions/current/Front
npm run dev
```

MySQL 和 Oracle 的源码、构建及初始化脚本分别在 `versions/current/Mysql` 和 `versions/current/Oracle`。旧版说明中的相对路径以 `versions/current` 为工作目录。正式数据库初始化前须核对目标库，初始化脚本只适用于空库。

## 集成边界

业务系统组织完整业务记录，通过计费 JAR 的 Java 接口提交；正式核算是异步任务，费用从正式台账查询。计费入口和查询入口的业务侧模板见 [计费接入说明](integration-examples/billing/README.md)，主数据和业务字典见 [接入说明](integration-examples/master-data/README.md)。前端页面访问及其业务权限由集成项目按自己的规范处理。

`vue2-java8` 是通用技术版本目录，专煤项目是其首个接入宿主；具体项目代码和客户配置不放入通用版本。版本适配、发布与目标项目集成需要分别验证。
