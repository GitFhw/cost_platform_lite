# MySQL 轻量计费完整集成教程

接口字段、场景级调用、指定费目调用和 Java/cURL 示例见：[Mysql/API.md](API.md)。

本分支当前交付基线是同进程嵌入，请先阅读：[EMBEDDED.md](EMBEDDED.md)。Java 17 + Spring Boot 4.1 Servlet 项目只添加 `com.costplatform.lite:cost-lite-starter-mysql`，计费入口和核心会自动注册到业务应用，不需要单独启动 Lite 服务。

> 当前 AG-PRODUCT 集成只使用 `source` 和 `starter` 两个制品。`server/`、`isolated/`、`backend-integration/` 及本文件中对应的旧 HTTP/独立服务章节仅作为历史兼容资料，不参与默认聚合构建，也不得与当前嵌入 Starter 同时引入。

## 1. 适用范围

本目录当前适用于以下两类数据库落位和一种运行方式：

1. 独立 MySQL 库：轻量计费使用单独数据库，推荐用于标准交付。
2. 业务 MySQL 库：把 `cost_*` 表初始化到业务库，适用于基础设施受限的项目。

运行方式固定为嵌入模式：`cost-lite-starter-mysql` 自动带入 `cost-lite-core-mysql`，在业务 JVM 内注册
`/cost/**`；同一业务系统只能选择专用计费库或宿主业务库其中一种数据源落位。旧独立服务和 HTTP
客户端资料不属于当前交付，不与嵌入 Starter 混用。

### 1.1 配置归属和组件职责

数据库账号密码不打进 Jar，也不写入 Git。当前交付默认使用独立核算库，业务应用必须提供 `COST_LITE_DB_URL`、`COST_LITE_DB_USERNAME` 和 `COST_LITE_DB_PASSWORD`，并使用 `cost.lite.datasource.mode=dedicated`；同库版必须明确使用 `mode=host` 并配置宿主 Bean。Starter 未配置模式时安全默认使用 `dedicated`，不再根据 URL 是否为空猜测模式；空的配置中心字段会回退到对应 `COST_LITE_*` 环境变量。分离版业务库不执行核算表 DDL，同库版才在业务库执行对应 SQL。旧独立服务和 HTTP Starter 的配置不属于当前嵌入集成。

嵌入后首次验证必须先访问 `/cost/lite/health`。若 `database=DOWN`，先检查实际生效的 `cost.lite.datasource.url`、账号、密码和 `cost-lite-starter-mysql` 版本；不要只看业务接口的 MyBatis 异常。业务项目使用本地 Maven 仓库时，必须重新安装 Starter，使它传递的 Core 与当前版本一致。

因此两种部署的配置边界如下：

| 组件 | 配置内容 | 是否连接数据库 |
| --- | --- | --- |
| `cost-lite-starter-mysql` 嵌入入口 | `cost.lite.datasource.*`、宿主路径和权限配置 | 是，专用库或复用宿主数据源 |
| MySQL 独立服务 Jar | JDBC URL、数据库账号密码、运行端口、管理 Token | 是，连接专用库或业务库 |
| 旧版 HTTP Starter | MySQL Jar 地址、代理路径、超时、令牌 | 否 |
| `Front/` 工作台 | `/cost` 或 `/cost` 路由模式 | 否 |

当前正式接入形态是“业务项目 + `cost-lite-starter-mysql` + 选定的数据源落位”。`cost-lite-starter-mysql` 是入口，`cost-lite-core-mysql` 是随 Maven 传递引入的核心；两者均不需要单独启动。仓库内的 `source/` 仅供维护核心，客户迁移不需要复制源码。

## 2. 环境要求

- 嵌入式 `cost-lite-starter-mysql`：Java 17、Spring Boot 4.1 Servlet 应用。
- 数据库：MySQL 8.0+，字符集 `utf8mb4`。
- 宿主前端：Vue 3、Element Plus。前端接入见 `../Front/README.md`。

## 3. 初始化数据库

### 3.1 独立库

```sql
create database if not exists cost_platform_lite
  default character set utf8mb4
  collate utf8mb4_general_ci;
```

```bash
mysql -h 127.0.0.1 -P 3306 -u root -p cost_platform_lite < Mysql/sql/cost-lite-schema.sql
```

### 3.2 复用业务库

仅同库版先备份业务库并确认不存在同名 `cost_*` 表，然后把脚本执行到业务库；分离版不要在业务库执行此脚本：

```bash
mysql -h 127.0.0.1 -P 3306 -u app_user -p business_db < Mysql/sql/cost-lite-schema.sql
```

脚本使用母体平台表名，不创建轻量版平行实体。已有同名表时应先比对字段，不要直接覆盖。

默认脚本只包含当前工作台和试算链路需要的 14 张 `cost_*` 表：场景、费目、要素、条件、规则、公式、发布、试算记录和审计；另包含页面实际需要的 `sys_dict_type`、`sys_dict_data` 两张字典表。它不包含正式任务、正式结果、账期控制、开放应用等可选能力表，也不包含 RuoYi 的其他 `sys_*` 表、宿主基础设施表、客户业务表或无关账单表。前端下拉直接读取当前轻量库字典，修改字典表后刷新页面即可。

如果确实要启用业务后端正式核算、正式结果追溯、重算/告警或 OpenApp 跨系统令牌，再额外执行 [cost-lite-formal-schema.sql](sql/cost-lite-formal-schema.sql)，并按需设置 `cost.lite.formal-enabled=true` 或 `cost.lite.open-api-enabled=true`。当前工作台试算不需要这份可选脚本。

### 3.3 初始化检查

```sql
select count(*) as cost_table_count
from information_schema.tables
where table_schema = database()
  and table_name like 'cost\_%';
```

默认应包含场景、费目、要素、条件组、规则、公式、发布、试算记录和审计相关表；不应因为默认脚本而出现 `cost_calc_task`、`cost_result_ledger`、`cost_result_trace`、`cost_open_app` 等可选表。启用正式能力后，再检查可选脚本中的对应表。

## 4. 历史兼容资料：启动独立计费服务 Jar（不属于当前交付）

运行制品位于：

```text
Mysql/runtime/cost-lite-server-1.0.0.jar
```

### 4.1 PowerShell

```powershell
$env:COST_LITE_DB_HOST = "127.0.0.1"
$env:COST_LITE_DB_PORT = "3306"
$env:COST_LITE_DB_NAME = "cost_platform_lite"
$env:COST_LITE_DB_USERNAME = "root"
$env:COST_LITE_DB_PASSWORD = "请替换为真实密码"
$env:COST_LITE_SERVER_PORT = "18080"
$env:COST_LITE_LOG_PATH = "D:\\apps\\cost-lite\\logs"

.\Mysql\bin\start-cost-lite.ps1
```

也可以显式指定 Jar：

```powershell
.\Mysql\bin\start-cost-lite.ps1 -JarPath "D:\\apps\\cost-lite-server-1.0.0.jar"
```

### 4.2 Linux

```bash
export COST_LITE_DB_HOST=127.0.0.1
export COST_LITE_DB_PORT=3306
export COST_LITE_DB_NAME=cost_platform_lite
export COST_LITE_DB_USERNAME=root
export COST_LITE_DB_PASSWORD='请替换为真实密码'
export COST_LITE_SERVER_PORT=18080
export COST_LITE_LOG_PATH=/opt/cost-lite/logs

bash Mysql/bin/start-cost-lite.sh
```

生产环境应由 systemd、容器平台或现有进程管理器托管，不要把密码写入脚本或 Git。

### 4.3 使用 Jar 外部 `application.yml`

数据库配置建议放在运行 Jar 外部，由部署环境注入；不要修改 Jar 内部配置。仓库提供的 `Mysql/config/application-mysql.yml` 可以直接作为模板：

```yaml
spring:
  datasource:
    url: jdbc:mysql://数据库地址:3306/目标数据库?useUnicode=true&characterEncoding=utf8&serverTimezone=Asia/Shanghai&useSSL=false&allowPublicKeyRetrieval=true
    username: 计费数据库账号
    password: ${COST_LITE_DB_PASSWORD}
```

启动时指定 MySQL profile 和外部配置目录：

```powershell
$env:COST_LITE_DB_PASSWORD = "请替换为真实密码"
java -jar .\Mysql\runtime\cost-lite-server-1.0.0.jar `
  --spring.profiles.active=mysql `
  --spring.config.additional-location="optional:file:./Mysql/config/"
```

这里的“外部配置”是运行 Jar 所在部署单元的配置，不是把数据库账号交给前端。若 Jar 独立部署，它读取 Jar 进程的环境变量或配置文件；业务项目 Starter 只读取自己的 `base-url` 和令牌。

### 4.4 在本仓库重新构建 MySQL 制品

只有修改计费核心、公式引擎或 MySQL 兼容逻辑时才执行本节。客户业务项目不要复制 `Mysql/source/`，仍然直接使用 `Mysql/runtime/` 中的已验证 Jar。

```bash
mvn -f Mysql/pom.xml clean install -DskipTests
```

该命令只生成当前交付的 `cost-lite-core-mysql` 和 `cost-lite-starter-mysql` 两个制品。旧目录中的
`cost-lite-server`、隔离 Jar 和 HTTP 客户端不参与默认聚合构建；`target/` 和其中的 `.class` 只属于本机构建目录，不提交 Git。

## 5. 历史独立服务验证（不属于当前交付）

```bash
curl http://127.0.0.1:18080/cost/lite/health
```

成功响应应同时满足：

```json
{
  "code": 200,
  "data": {
    "service": "UP",
    "database": "UP",
    "databaseProduct": "MySQL",
    "databaseName": "cost_platform_lite"
  }
}
```

## 6. 嵌入模式快速接入

业务项目只需要声明一个依赖：

```xml
<dependency>
    <groupId>com.costplatform.lite</groupId>
    <artifactId>cost-lite-starter-mysql</artifactId>
    <version>${cost-lite.version}</version>
</dependency>
```

然后配置 `cost.lite.datasource.url`、`username` 和 `password`。Starter 会自动注册计费 Controller、Service、Mapper 和事务，业务项目自身的 `spring.datasource` 保持不变。完整配置、验证命令和兼容边界见 [EMBEDDED.md](EMBEDDED.md)。

## 7. 历史兼容资料：非 Boot Client 和 HTTP 宿主 Starter（不属于当前交付）

传统 SSM、非 Spring Boot 或其他 Java 8 服务只需要引用无 Spring 的 Client：

```xml
<dependency>
    <groupId>com.costplatform</groupId>
    <artifactId>cost-lite-client</artifactId>
    <version>${cost-lite.version}</version>
</dependency>
```

Client 只使用 JDK `HttpURLConnection` 和 Jackson，不要求宿主使用 Spring 或若依。直连独立 Jar 时，业务服务可以这样调用场景级同步计费：

```java
CostLiteClientProperties properties = new CostLiteClientProperties();
properties.setBaseUrl(System.getenv("COST_LITE_BASE_URL"));
properties.setAdminToken(System.getenv("COST_LITE_ADMIN_TOKEN"));
CostLiteClient client = new DefaultCostLiteClient(properties);

Map<String, Object> body = new LinkedHashMap<>();
body.put("sceneId", 4L);
body.put("versionId", 1L);
body.put("billMonth", "2026-09");
body.put("inputJson", objectMapper.writeValueAsString(orderInput));
body.put("includeExplain", false);

CostLiteResponse response = client.post(
    "/cost/run/fee/calculate", body, CostLiteAuth.MANAGEMENT);
JsonNode result = response.getDataNode();
```

如果请求经过宿主 HTTP 代理，把路径改为 `/cost/calculate`，认证范围使用 `CostLiteAuth.NONE`；代理服务端会从自己的外部配置注入上游管理令牌。请求体、场景级/指定费目路径和批量试算完整说明见 [API.md](API.md)。

Spring Boot 2.7 宿主如果需要自动注册稳定的 `/cost/**` 代理入口，再安装下面的 HTTP 宿主 Starter：

在仓库根目录执行：

```bash
mvn -f Mysql/backend-integration/pom.xml clean install
```

Starter 和 Client 均以 Java 8 编译。Client 不依赖 Spring；HTTP Starter 只适用于 Spring Boot 2.7 Servlet 宿主。当前同进程 Starter 使用 Boot 2.7 的 `javax.*` 兼容线，不与 Boot 3 的 `jakarta.*` 依赖混用。

## 8. 修改宿主 POM

```xml
<properties>
    <cost-lite.version>1.0.0</cost-lite.version>
</properties>

<dependencies>
    <dependency>
        <groupId>com.costplatform</groupId>
        <artifactId>cost-lite-spring-boot-starter</artifactId>
        <version>${cost-lite.version}</version>
    </dependency>
</dependencies>
```

正式环境建议把两个制品发布到企业 Maven 仓库，业务项目只保留普通 Maven 依赖。

这里的 Starter 是宿主侧 HTTP 代理适配器，不是数据库运行 Jar。它不承载计费公式、规则匹配和结果落库逻辑；这些逻辑都在 `Mysql/runtime/cost-lite-server-1.0.0.jar` 中执行。

## 9. 配置宿主后端

把 `Mysql/config/host-application.yml` 中的内容合并到宿主配置：

```yaml
cost:
  lite:
    integration:
      enabled: true
      base-url: ${COST_LITE_BASE_URL:http://127.0.0.1:18080}
      admin-token: ${COST_LITE_ADMIN_TOKEN:}
      open-token: ${COST_LITE_OPEN_TOKEN:}
      web-path: /cost
      proxy-enabled: true
      connect-timeout: 5000
      read-timeout: 30000
      max-retries: 0
      response-mode: status
```

启动宿主后验证代理：

```bash
curl http://127.0.0.1:8080/cost/health
```

如果宿主经过网关统一增加服务前缀，例如 `/business`，浏览器访问路径通常是 `/business/cost/health`，但业务服务内部的 `web-path` 仍保持 `/cost`。

## 10. 权限接入

Starter 只注册代理 Controller，不接管宿主鉴权。应由宿主安全框架保护 `/cost/**`：

- 维护类接口只授予计费实施管理员。
- 试算日志接口可单独授予只读角色；正式核算与查询页面复用宿主登录态，正式接口继续由服务端权限控制。
- `/cost/health` 可按项目要求放行或限制在内网。
- 生产环境启用运行 Jar 管理 Token，并通过环境变量传给宿主。

## 11. 字典差异处理

计费数据库始终保存稳定业务编码。工作台的“选项来源”与变量的“运行时取值来源”分开：运行时建议由业务系统传入 `INPUT` 编码，维护页再根据要素配置加载中文名称和可选值。

`PLATFORM_DICT` 继续通过 `/cost/dictionary/options` 读取轻量库的 `sys_dict_data`，平台字典类型必须使用 `cost_` 前缀。`BUSINESS_DICT` 和 `BUSINESS_MASTER` 通过 `/cost/variable/options` 查询宿主适配器，前者适合业务小字典，后者适合国家地区、货名、港口等需要关键字分页的主数据；两者都不会把业务表复制到轻量库。

```yaml
cost:
  lite:
    dictionary:
      provider: SYSTEM
      validation-enabled: true
      allow-unconfigured-types: true
```

其中 `SYSTEM` 指当前 Jar 连接的轻量库字典表，不是读取宿主数据库。宿主如果要提供业务选项，实现 `com.costplatform.lite.extension.CostLiteOptionProvider` Bean：`supports` 按 `optionSourceType + optionSourceCode` 路由，`query` 返回 `CostLiteOptionPage`。返回的 `value` 是规则保存的业务编码，`label` 只用于页面显示，`optionConfigJson` 只放字段映射或路由配置，不放业务数据明细。`CostLiteOptionPage` 会返回 `hasPageMetadata` 和 `hasOptionSnapshot`：当本次查询已经返回完整且有界的选项快照时，构造器中的 `hasMore` 必须为 `false`，工作台才会将业务字典生成动态矩阵列；高基数或仍有下一页的选项会安全地留在高级规则中。

费目还需要单独执行“设置要素”。规则编辑器只展示当前费目已配置的要素，条件值选择器再依据该要素的选项来源显示平台字典、业务字典或业务主数据；规则后端会再次校验费目—要素关系，避免从整个场景变量池任意引用。

## 12. 接入前端

按 `../Front/README.md` 把工作台加入宿主前端，并配置一个菜单：

```text
菜单名称：轻量计费
页面路由：/cost/lite
组件路径：项目内的 Cost Lite 页面包装组件
```

### 12.1 使用宿主 Starter 代理

这是推荐的企业项目接入方式。前端只调用稳定的 `/cost/**` 协议：

```ts
const costLiteApi = createCostLiteApi(
  (config) => request(config),
  { basePath: "/cost", routeMode: "proxy" },
);
```

### 12.2 历史独立 Jar 直连（不属于当前交付）

如果业务系统不引入 Starter，而是通过同源反向代理或网关把独立 Jar 暴露为 `/cost`，只需切换一处配置：

```ts
const costLiteApi = createCostLiteApi(
  (config) => request(config),
  { basePath: "/cost", routeMode: "runtime" },
);
```

工作台的场景、费目、要素、规则、版本、试算和试算日志代码无需修改；适配器会自动把稳定调用转换为 Jar 的 `/cost/scene/**`、`/cost/run/**` 等母体兼容路径。若网关前缀是 `/business/cost`，只改 `basePath`，不逐个修改接口。

## 12. 首个场景联调顺序

工作台保持单一模式，建议按以下顺序配置：

1. 新增场景，填写场景编码、名称、业务域和对象维度。
2. 新增费目，维护费目编码、名称、分类和单位。
3. 新增要素，至少配置一个 `INPUT` 来源的数量要素。
4. 在费目下新增规则，选择固定费率、固定金额、阶梯或公式方式。
5. 执行发布前检查，创建版本并设为生效。
6. 生成输入模板，替换一条真实业务数据并执行试算。
7. 检查试算结果预览和试算日志；点击“接口示例”核对场景级、指定费目的后端调用参数。

## 13. 试算与同步计费的区别

工作台的试算用于验证配置，不创建正式任务，也不写入正式结果台账。它使用与业务调用相同的真实业务数据格式，结果和成功/失败状态写入 `cost_simulation_record`，便于配置人员定位要素、规则和公式问题。

同步计费是业务系统后端的生产接口：请求到达后立即执行核心并返回金额，同时写入计费调用日志；它不是异步正式任务，也不应从浏览器直接调用。业务系统需要把返回的 `billingLogId` 与自己的业务单号关联保存。

工作台试算接口：

```bash
curl -X POST http://127.0.0.1:8080/cost/simulations \
  -H "Content-Type: application/json" \
  -d '{
    "sceneId": 4,
    "versionId": 1,
    "feeId": 1,
    "billMonth": "2026-09",
    "inputJson": "{\"bizNo\":\"ORDER-001\",\"objectCode\":\"ORDER-001\",\"quantity\":8}",
    "includeExplain": true
  }'
```

不传 `feeId`、`feeIds` 或 `feeCode` 时按场景全部费目试算；传入其中一种时按指定费目试算。存在费目依赖时，结果会同时保留依赖执行范围，响应中的 `targetFeeCodes` 是最终需要关注的费目。

### 13.1 批量试算

批量试算用于一次验证多条真实业务数据，走受保护的管理/集成链路，不需要创建 `openApp`：

| 调用方式 | 路径 |
| --- | --- |
| Starter 代理 | `POST /cost/simulations/batch` |
| 独立 Jar | `POST /cost/run/simulation/batch-execute` |

`inputJson` 传对象数组字符串，每个对象建议带唯一 `bizNo`。服务端逐条执行，整批只写入一条 `cost_simulation_record`，包含批次统计、总金额和每条记录的单条详情节点；金额读取批次 `amountTotal`，费目明细读取 `records[*].result.feeResults`。不会创建正式任务、正式结果台账或结果追溯。升级已有库时，执行 `sql/migration-cost-simulation-batch-log.sql` 增加“部分失败”状态。

```json
{
  "sceneId": 4,
  "versionId": 1,
  "feeId": 1,
  "billMonth": "2026-09",
  "inputJson": "[{\"bizNo\":\"ORDER-001\",\"objectCode\":\"ORDER-001\",\"quantity\":8},{\"bizNo\":\"ORDER-002\",\"objectCode\":\"ORDER-002\",\"quantity\":3}]",
  "includeExplain": true
}
```

## 14. 同步计费示例

先通过工作台或接口取得真实 `sceneId`、`versionId` 和 `feeId`：

```bash
curl -X POST http://127.0.0.1:8080/cost/calculate \
  -H "Content-Type: application/json" \
  -d '{
    "sceneId": 4,
    "versionId": 1,
    "feeId": 1,
    "billMonth": "2026-09",
    "inputJson": "{\"bizNo\":\"ORDER-001\",\"objectCode\":\"ORDER-001\",\"quantity\":8}",
    "includeExplain": true
}'
```

Starter 通过宿主权限保护 `/cost/calculate`，上游管理令牌由 Starter 的 `admin-token` 配置注入；独立 Jar 对应路径是 `POST /cost/run/fee/calculate`，直接使用 `X-Cost-Lite-Token`。成功返回中包含费用金额和 `billingLogId`。格式错误等失败请求也会返回 `billingLogId`，用于查询失败日志。

## 15. 场景级业务系统调用方案

业务项目内嵌集成时，业务后端引入 Starter 并调用稳定的 `/cost/**` 路径；Starter 连接独立 Jar 时使用配置中的 `base-url` 和 `admin-token`，业务代码不接触数据库账号，也不需要创建 `openApp`。独立 Jar 部署则直接调用 `/cost/**` 管理路径：

| 能力 | Starter 代理 | 独立 Jar |
| --- | --- | --- |
| 查询场景 | `GET /cost/scenes` | `GET /cost/scene/list` |
| 查询场景版本 | `GET /cost/scenes/{sceneId}/versions` | `GET /cost/run/version-options/{sceneId}` |
| 查询场景费目 | `GET /cost/fees?sceneId={sceneId}` | `GET /cost/fee/list?sceneId={sceneId}` |
| 场景级同步计费 | `POST /cost/calculate` | `POST /cost/run/fee/calculate` |
| 指定费目同步计费 | 同上，请求体传 `feeId` | 同上，请求体传 `feeId` |
| 批量试算 | `POST /cost/simulations/batch` | `POST /cost/run/simulation/batch-execute` |

业务系统启动或缓存刷新时解析一次“场景 -> 生效版本 -> 费目”，交易请求只传稳定的 `sceneId`、`versionId`、`feeId` 和输入数据；不要在每笔交易中读取 `cost_*` 配置表。生产同步计费固定使用生效版本，配置变更由发布流程控制。

如确实需要把计费服务作为跨系统开放 API，再启用 `openApp` 和短期令牌模式；它是可选兼容能力，不是本项目内嵌 Starter 集成的前置条件，完整路径见 `API.md` 第 2 至 5 节。

## 16. 指定费目的计算方案

场景级调用建议由业务系统在启动或缓存刷新时完成一次“场景 -> 生效版本 -> 费目”解析，业务交易时只提交明确的 `sceneId`、`versionId`、`feeId` 和输入数据。这样同一场景下多个费目可以分别调用，也可以将 `feeId` 省略后按场景计算全部费目。内嵌 Starter 不需要 `openApp`，下面使用管理/集成路径：

```bash
# 1. 查询场景当前可用版本和费目
curl "http://127.0.0.1:8080/cost/scenes/4/versions"
curl "http://127.0.0.1:8080/cost/fees?sceneId=4&pageNum=1&pageSize=200"

# 2. 按指定费目取得输入模板
curl "http://127.0.0.1:8080/cost/template?sceneId=4&versionId=1&feeId=1"

# 3. 只计算一个费目
curl -X POST http://127.0.0.1:8080/cost/calculate \
  -H "Content-Type: application/json" \
  -d '{
    "sceneId": 4,
    "versionId": 1,
    "feeId": 1,
    "billMonth": "2026-09",
    "inputJson": "{\"bizNo\":\"ORDER-001\",\"objectCode\":\"ORDER-001\",\"quantity\":8}",
    "includeExplain": false
  }'
```

`feeId`、`feeIds`、`feeCode` 三者用于指定计算范围，推荐使用稳定的 `feeId`；版本切换时重新从场景版本接口取得 ID。返回结果会包含运行结果和 `billingLogId`，业务系统应保存自己的业务单号与该日志编号的对应关系。失败请求同样写入调用日志，便于平台侧追查。独立 Jar 调用时将路径换成 `/cost/run/fee/calculate`，并按运行端配置使用 `X-Cost-Lite-Token`。

## 17. 试算日志与结果查询方案

工作台的“试算日志”页查询 `cost_simulation_record`，成功、失败和部分失败都可打开详情。批量日志一行显示总金额，展开后逐条查看所有输入字段、费用明细和错误；正式费用查询另由 `CostLiteResultsPage` 展示，启用条件见 [Front/README.md](Front/README.md)。本工作台的试算日志使用以下查询路径：

| 查询内容 | Starter 代理 | 独立 Jar |
| --- | --- | --- |
| 试算日志分页 | `GET /cost/logs` | `GET /cost/lite/billing-log/list` |
| 试算日志详情（含结果） | `GET /cost/logs/{simulationId}` | `GET /cost/lite/billing-log/{simulationId}` |

示例：

```bash
curl -H "X-Cost-Lite-Token: $ADMIN_TOKEN" \
  "http://127.0.0.1:8080/cost/logs?sceneId=4&pageNum=1&pageSize=20"
curl -H "X-Cost-Lite-Token: $ADMIN_TOKEN" \
  "http://127.0.0.1:8080/cost/logs/10001"
```

内嵌 Starter 集成时，试算日志和配置管理通过宿主权限保护；独立 Jar 管理接口使用 `X-Cost-Lite-Token`。OpenApp 令牌模式不开放试算日志、正式任务或正式结果管理查询；不要把管理 Token 下发给浏览器。正式页面复用宿主登录态和请求适配器，需启用正式核算开关。

## 18. 高基数要素和规则组合

货种、客户、船舶等数据量较大时，不要把全量数据初始化到 `sys_dict_data`，也不要在 `cost_*` 表复制业务主数据。计费输入只传业务编码，例如 `goodsCode`；如果规则需要业务系统补充分类，就由业务系统在调用计费核心前查询并同时传入 `goodsCategory`。当前轻量 Jar 的运行态 `REMOTE` 要素只解析请求中的 `remoteContext`、`remotePayload` 或 `remoteData`，不会在每笔计费时根据 `remoteApi` 自动发起外部 HTTP；`remoteApi` 目前用于连接测试、数据预览和保留母体配置兼容性。后续要做真正的实时自动取数，应由宿主先补齐远程上下文，或单独接入可插拔运行时取数适配器，并明确超时、缓存、失败兜底和批量合并策略。

配置人员需要选择货种时，宿主适配器从受权限保护的业务接口或业务表分页查询，例如 `GET /business/goods/options?keyword=钢&pageNum=1&pageSize=20&value=G001`，再转换成 `CostLiteOptionPage`。工作台只保存编码到规则比较值，不直接访问客户数据库；如果某个系统暂时不提供适配器，仍可使用文本输入保存业务编码。

规则不要按所有维度做笛卡尔积。当前核心是同一费目按规则优先级从高到低命中第一条，规则组内条件为 AND，组间由 `conditionLogic` 决定；推荐“特殊组合覆盖 -> 单维度兜底 -> 无条件基础价”。例如只有确实影响价格时才组合“货种分类 + 内外贸 + 进出口”，货种编码优先归类后再参与规则；若必须维护数万条货种与价格映射，应通过可插拔的业务侧分类/价格适配器处理，不把映射硬塞进规则文本。

当前 MySQL 首轮联调建议先使用 `INPUT` 要素传入 `goodsCode`、`goodsCategory`、`tradeMode`、`direction` 和 `quantity`，先验证一条费目能正确命中特殊规则、兜底规则并返回金额。不要把高基数货种实时下拉和自动远程取数放进首轮验收，这样可以先确认数据库、规则、公式、发布和试算日志主链路。

## 19. 公式能力与企业级边界

- 运行端保留公式新增、修改、列表、试算、版本和回滚接口。
- 当前精简工作台在同一页面提供“公式”页，支持中文业务口径、标准表达式、返回类型、状态、在线试算、版本查看和回退。
- 公式是按场景归属的独立可复用资产；规则负责条件命中，规则类型为 `FORMULA` 时必须引用有效的 `amountFormulaCode`。简单业务也可以在规则中直接填写手写表达式。
- 当前不启用“公式费目无规则”模式。母体核心按费目下的规则构造执行链，没有规则的费目会被跳过；发布校验、依赖分析、结果追溯也都以规则为边界。现在强行让公式费目免规则，会造成配置能保存但运行无结果，不符合企业级可追溯要求。
- 后续若要支持免规则公式费目，应作为独立核心升级：新增明确的费目计价来源/公式绑定语义，并同步改造发布快照、依赖校验、执行链、治理删除和结果追溯；不能用 `ruleType=FORMULA` 偷换概念。

## 20. 日志、结果和报表边界

- 试算和同步计费成功或失败均写入 `cost_simulation_record`。
- 试算结果保存在该表的 `result_json`，工作台按单次或批次记录查询并展示逐笔结果。
- 正式任务写入 `cost_calc_task`、明细和分片表；可选前端正式核算页通过受保护的管理路由提交并查看任务。
- 正式计费数据写入 `cost_result_ledger`。
- 命中规则、变量、条件和定价过程写入 `cost_result_trace`。
- 第三方自定义报表应读取稳定结果表或调用查询接口，不直接修改计费核心表。

## 21. 验收清单

- [ ] `/cost/lite/health` 中服务和数据库均为 `UP`。
- [ ] 宿主 `/cost/health` 能代理成功。
- [ ] 前端能加载场景列表（Starter 代理或 Jar 直连均可）。
- [ ] 能新增场景、费目、要素、条件组、规则和公式。
- [ ] 每个费目能单独设置要素，规则条件只展示当前费目的要素。
- [ ] 平台字典、业务字典和业务主数据分别能按配置加载选项；规则保存的是业务编码。
- [ ] 公式试算返回预期结果，公式版本可以查看和回退。
- [ ] 发布前检查通过，版本可生效。
- [ ] 正确输入能返回预期金额。
- [ ] 错误输入能生成失败日志和 `billingLogId`。
- [ ] 真实业务 JSON 能按场景或指定费目试算，结果和失败原因可在试算日志详情查看。
- [ ] 业务后端通过 Starter/Jar 管理链路调用同步计费，能取得金额和 `billingLogId`。
- [ ] 未把数据库密码、Token 或客户数据提交到 Git。

## 22. 常见问题

### 嵌入模式宿主启动后没有 `/cost/lite/health`

检查是否引入 `com.costplatform.lite:cost-lite-starter-mysql`、`cost.lite.embedded.enabled` 是否为 `true`，以及 `cost.lite.datasource.*` 是否完整。嵌入模式不需要配置 `base-url`，也不需要启动 `cost-lite-server`。

### 兼容模式代理返回连接失败

从宿主服务所在机器访问 `COST_LITE_BASE_URL`，检查端口、防火墙、容器网络和上下文路径。

### 页面请求路径多了一层或少了一层

`web-path` 是业务服务内部路径；前端 `basePath` 应填写浏览器实际经过网关后的路径。

### 业务系统字典不一致

先确认变量的 `optionSourceType`：轻量平台字典使用 `PLATFORM_DICT` 和 `cost_*` 字典；宿主小字典使用 `BUSINESS_DICT`；国家地区、货名、港口等使用 `BUSINESS_MASTER`。业务类型必须填写宿主定义的 `optionSourceCode`，并提供 `CostLiteOptionProvider`；不要把宿主字典表或大数据表复制到轻量库，也不要修改规则中已经保存的业务编码。


## 空库一次性初始化

新部署只执行对应数据库的 sql/cost-lite-init.sql 一次，包含配置、字典、试算和正式核算全部表，不写入场景、费目、要素、计价规则或业务样本；无需再执行拆分 schema 或 migration 文件。正式页面需设置 cost.lite.formal-enabled=true。
