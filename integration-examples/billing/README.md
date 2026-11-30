# 业务系统 Java 计费与费用查询模板

## 文件归属

- 计费核心 JAR：`com.costplatform.lite.api.CostLiteBillingGateway` 及其实现、计算引擎、正式任务和结果台账。由平台提供，业务系统通过 Starter 注册并注入，不复制内部实现。
- 业务系统源码：本目录的 `BillingEntryService` 和 `BillingResultQueryService` 是需复制并按业务修改的示例，不会打进计费核心 JAR。用现有业务服务替换 `BusinessRecordRepository` 占位接口；由业务系统确定场景、账期、调用时机、访问权限及异常处理。
- 主数据与业务字典：另见 `../master-data/README.md`。它们是矩阵配置的选项来源，不是待计费业务记录。

## 调用流程

1. 业务系统读取一条完整待计费业务记录，转成 Map；保留业务对象层级。例如 `workRecord.equipment.hours` 对应嵌套 Map。根级增加稳定业务单号 `bizNo`，以便查询费用。
2. 使用 `CostLiteBillingGateway.submit(sceneId, versionId, billMonth, requestNo, record)` 通过 Java 提交正式任务，启用正式能力并初始化正式表。`versionId` 可为空，由引擎选取当前发布版本。账期格式为 `yyyy-MM`，`requestNo` 对同一场景、版本、账期内的同一次请求保持稳定，重试使用相同值；业务上确需重新核算时使用新的请求号。幂等范围及版本行为以引擎为准。
3. 返回的是任务信息，任务在事务提交后异步执行，并非费用已生成。业务系统记录返回的 `task.taskId`；通过 `getTask(taskId)` 查看状态及失败信息，成功后调用 `findResults(sceneId, bizNo)` 查询正式费用，`getResult(resultId)` 查看单条明细和追溯。
4. `calculate(sceneId, versionId, billMonth, record)` 是同步计算，不产生正式费用台账，不能代替正式任务；是否留存同步调用日志取决于平台配置。

接口返回仅包含 Map、List 和基础数据类型，不暴露 `com.hwfan` 内部类。金额为 BigDecimal。列表按场景和业务单号查询，可能包含同一业务单号多次正式核算的结果；调用方需要结合任务、账期、状态区分。该入口目前只提供单笔提交，并未声明批量提交和数据库分页。

本目录不强制添加 Controller：业务系统内部调用可直接注入服务；如果业务前端需要访问，集成项目再按自身权限和接口规范编写 Controller。计费使用自己的事务管理器，不能假定与宿主业务事务原子提交；集成时需根据具体数据源及事务配置安排调用时机和失败补偿。
