# 现有轻量计费版本

本目录保留原来的 `Front/`、`Mysql/` 和 `Oracle/`。本文及子目录旧说明中的仓库相对命令应在 `versions/current` 下执行；仓库总入口见 [根目录说明](../../README.md)。

以源码 POM 和 package.json 为准：前端是 Vue 3 + Element Plus；MySQL 核心和 Starter 当前是 Java 17 + Spring Boot 4.1.0；Oracle 核心和 Starter 以 Java 8 字节码、Spring Boot 2.7.18 为基线。MySQL 隔离模块及历史说明可能保留旧版本信息，不能据此认定已与该核心验证兼容。Vue 2 / Java 8 / Spring Boot 2.5.6 的新版本位于 [vue2-java8](../vue2-java8/README.md)，尚未实现。

以下保留原集成交付说明，其中基于旧制品、旧分支和历史回归的描述不代表当前所有版本均通过验证。

本仓库保存轻量计费的可维护核心源码、第三方系统接入入口、配置、SQL、前端工作台和已发布运行制品；不保存母体平台的完整工程、无关模块或任何客户业务源码。

当前 `cost/embedded-core-library` 分支提供推荐的同进程嵌入模式：Java 8 + Spring Boot 2.x Servlet 业务项目只引入对应数据库的 Starter，当前以 Spring Boot 2.7.18 作为验证基线。Starter 会通过 Maven 传递依赖带入匹配的 `cost-lite-core-*`，自动注册计费 Controller、Service、Mapper 和命名计费数据源，不再启动单独的 Lite 进程。入口不依赖若依包名。MySQL 说明见 [Mysql/EMBEDDED.md](Mysql/EMBEDDED.md)，Oracle 说明见 [Oracle/EMBEDDED.md](Oracle/EMBEDDED.md)。

## 当前交付状态

| 目录 | 状态 | 说明 |
| --- | --- | --- |
| `Mysql/` | 可集成 | 2026-09-02 已完成建表、场景、费目、要素、规则、发布、试算成功/失败日志和试算结果回归 |
| `Front/` | 可集成 | Vue 3 + Element Plus 可嵌入工作台，已在现有业务项目完成生产构建 |
| `Oracle/` | 可集成 | 2026-09-02 已完成 Oracle DDL、Oracle 方言适配 Jar、场景/费目/要素/规则/发布与运行链路回归 |

## 运行边界

MySQL 当前同时保留两种部署形态：

1. 嵌入模式：对应数据库的 `cost-lite-starter-*` + `cost-lite-core-*` 在业务应用同一个 JVM 内运行，Starter 自动注册母体兼容 `/cost/**` 入口；配置了 `cost.lite.datasource.url` 时使用专用计费库，省略时复用宿主 `DataSource`。
2. 独立服务/代理模式：`cost-lite-server-*` 单独运行；Spring Boot 2.x 宿主可使用 `backend-integration` HTTP Starter 转发，非 Boot/传统 SSM 宿主直接使用同目录的无 Spring `cost-lite-client` 调用。两者都适用于不能引入同进程 Starter 的 Java 8 项目。

Oracle 和 MySQL 共用 `Front/` 工作台和统一的 `CostLiteApi` 协议。嵌入 Starter 默认可复用宿主数据源，也可创建命名的专用计费数据源，不接管宿主登录安全链；旧版 HTTP Starter 仍只负责代理、鉴权边界、超时和路由归一。

`Mysql/runtime/cost-lite-server-1.0.0.jar` 和 `Oracle/runtime/cost-lite-server-1.0.0.jar` 仍是独立运行制品，仅用于兼容部署，不是嵌入模式的必需品。

数据库连接信息不写入 Jar，也不写入 Git。独立计费库和业务库同库都支持：只需把对应 SQL 初始化到目标库，再通过环境变量或外部 `application.yml` 配置目标 JDBC URL、账号和密码。嵌入模式由宿主配置 `cost.lite.datasource.*`；HTTP 代理模式由独立服务配置数据库，宿主只配置代理地址和令牌。

## 源码与数据库落位

`Mysql/starter/` 提供 MySQL 嵌入式 `cost-lite-starter-mysql`；`Oracle/starter/` 提供 Oracle 嵌入式 `cost-lite-starter-oracle`。两者使用同一套 Starter 代码契约，只因数据库驱动和核心制品不同而分别构建。`Mysql/source/`、`Oracle/source/` 分别构建不带主类的 `cost-lite-core-mysql`、`cost-lite-core-oracle` 普通 Jar；`backend-integration/` 继续提供 Java 8 兼容的无 Spring `Client` 和可选 HTTP `Starter`。非 Boot/旧 SSM 使用 `Client`，Spring Boot 2.x 使用 HTTP `Starter`，两者都不要求宿主引入若依。

`Mysql/source/` 和 `Oracle/source/` 分别保存 MySQL、Oracle 计费核心源码及独立 Maven 构建入口，后续核心开发和 Jar 打包都在本仓库完成。它们只包含轻量计费必要的计费代码和兼容层，不包含母体后台等无关模块。计费核心运行时仍以对应数据库版本的 Jar 交付：MySQL 使用 `Mysql/runtime/cost-lite-server-1.0.0.jar`，Oracle 使用 `Oracle/runtime/cost-lite-server-1.0.0.jar`。Jar 的数据库账号、密码和 JDBC 地址由部署环境提供，不能写死进 Jar。

数据库有两种落位方式，二选一即可；集成时必须先声明是“分离版本”还是“同库版本”：

1. 分离版本：宿主业务库不初始化、不改动任何 `cost_*` 核算表；计费服务连接独立核算库。若独立核算库是空库，按计费服务自身的部署流程初始化，不能把这一步带入业务项目迁移或业务库脚本。
2. 同库版本：计费 Starter 复用宿主数据源，必须在客户业务数据库中执行对应 SQL 初始化 `cost_*` 表和必要字典；业务项目原有业务表无需迁移。

MySQL 和 Oracle 各提供一份完整空库初始化脚本 `sql/cost-lite-init.sql`，配置、试算、正式核算和开放接口所需表一次建齐，并只执行一次。脚本不写入场景、费目、要素、计价规则或业务样本；是否开放正式核算等入口由后端功能开关控制。

两种方式使用相同的 `cost_*` 表、字段和编码。SQL 不会自动创建或切换客户数据库，必须由实施人员连接空目标库后手动执行；如果目标库已有同名表，不要运行初始化脚本，也不要用它升级已有库。

## 类型化规则与动态矩阵边界

轻量包不把“动态列”当成一张可以任意手填的宽表，而是由费目要素元数据驱动编辑器和执行链。宿主只需要提供变量编码、数据类型、来源类型和选项来源，工作台会按以下契约渲染并在服务端复核：

- 平台字典、业务字典和业务主数据使用稳定编码；低基数字典可在矩阵中用下拉选择，`IN/属于任一` 支持多选，保存仍是可审计的编码集合。高基数、分页不完整或选项快照不可信时不进入矩阵；旧规则仍保留在执行兼容层，轻量工作台会提示迁移并阻止未处理配置发布。
- 数值要素使用数值输入和行级比较操作符；普通文本使用文本输入；布尔使用是/否；类型不明确时前后端均收紧可用操作符，避免“页面能配、运行不命中”。矩阵当前只承载低基数、易审计的 `EQ/IN` 字典、布尔 `EQ`、数值比较和文本 `EQ`。
- 每个费目选择一种计价方式：动态矩阵按绑定要素匹配单价，再乘绑定的数量要素；或者用费目金额公式直接算出最终费用，不维护矩阵也不再乘数量。要素公式与费目金额公式是两件事：前者先算出一个可复用业务要素，仍可作为矩阵条件、单价或数量；后者直接返回本费目的最终费用。两种费目计价方式互斥，保存和发布检查都会拦截混用。
- `DATE` 表示自然日，`DATETIME/TIMESTAMP` 保留到秒，`TIME_OF_DAY` 表示每日时刻；日期/时间支持 `EQ/GT/GE/LT/LE/BETWEEN`，每日时段允许跨午夜且起止相等表示单点时刻。预演、发布校验和正式运行共用类型化比较器。
- 后端仍保留 `TIER_RATE` 等旧协议的读取与执行兼容；轻量工作台不再开放阶梯、高级组合等编辑入口。现存这类规则需要先迁移为矩阵或直接金额公式，发布检查会阻止未迁移的配置生效。母体旧页面中的 `eachDay/addRate` 等渐进累计字段也不属于轻量计价契约。

因此迁移到任意宿主时，接入方只需实现 `CostLiteApi` 和业务字典选项提供器，并声明同库或分离库模式；计费核心不要求复制母体工程，也不会把客户业务表或数据库连接写进 Jar。MySQL、Oracle 共用这套前端和规则协议，数据库差异由各自 Starter/核心版本和方言兼容层收口。

## 构建边界

客户迁移时不需要把核心源码复制到目标业务项目；嵌入集成方只引用对应 `cost-lite-starter-*`，兼容集成方才引用对应运行 Jar 和 `backend-integration` 入口。我们自己的核心开发和打包在本仓库的数据库版本源码目录完成：

```bash
mvn -f Mysql/pom.xml clean install -DskipTests
mvn -f Oracle/pom.xml clean install -DskipTests
mvn -f Mysql/backend-integration/pom.xml clean install
mvn -f Oracle/backend-integration/pom.xml clean install
```

前两条命令分别生成对应数据库的核心 Jar、嵌入 Starter、嵌入示例和独立服务；构建不会自动连接数据库。嵌入模式交付 `cost-lite-core-mysql` + `cost-lite-starter-mysql` 或 `cost-lite-core-oracle` + `cost-lite-starter-oracle`，业务项目通常只声明数据库匹配的 Starter 一个依赖，核心由 Maven 自动传递引入。后两条命令仍只生成旧版 HTTP 入口。

如果后续需要升级公式引擎、规则执行或数据库方言，直接在本仓库对应的 `Mysql/source/` 或 `Oracle/source/` 中修改，并在两个版本需要保持一致时同步修改、分别构建和回归。客户迁移时不要把这些源码复制到业务项目；也不要把完整母体工程、反编译源码或 `source/target/`、`.class` 等核心构建产物带入仓库。没有明确的核心升级任务时，迁移工具遇到 Jar 缺失或校验不一致应停止并报告，不能自行重建或替换核心。

## 目录边界

```text
cost_platform_lite/
├─ Mysql/
│  ├─ source/                 MySQL 计费核心源码和普通核心 Jar 构建入口
│  ├─ starter/                同进程嵌入式 cost-lite-starter-mysql
│  ├─ example/                不含核心源码的嵌入式验证宿主
│  ├─ server/                 兼容用的独立 Spring Boot 服务入口
│  ├─ backend-integration/   Java 8 兼容 Client 与 Spring Boot Starter
│  ├─ bin/                   MySQL 运行脚本
│  ├─ config/                运行端与宿主端配置样例
│  ├─ runtime/               已验证的轻量计费运行 Jar
│  ├─ sql/                   轻量运行所需、与母体实体对齐的 MySQL 建表脚本
│  ├─ API.md                 MySQL 后端接口文档
│  └─ README.md              MySQL 完整集成教程
├─ Oracle/
│  ├─ source/                 Oracle 计费核心源码和独立构建入口
│  ├─ starter/                同进程嵌入式 cost-lite-starter-oracle
│  ├─ example/                不含核心源码的嵌入式验证宿主
│  ├─ server/                 独立服务入口
│  ├─ backend-integration/   Java 8 兼容 Client 与 Spring Boot Starter
│  ├─ bin/                   Oracle 运行脚本
│  ├─ config/                Oracle 运行端与宿主端配置样例
│  ├─ runtime/               已验证的 Oracle 轻量计费运行 Jar
│  ├─ sql/                   轻量运行所需、与母体实体对齐的 Oracle 建表脚本
│  ├─ API.md                 Oracle 后端接口文档
│  └─ README.md              Oracle 完整集成教程
├─ Front/
│  ├─ src/                   通用 Vue 工作台源码
│  ├─ examples/              宿主页接入示例
│  ├─ menu-manifest.yml      通用菜单清单
│  └─ README.md              前端完整集成教程
└─ README.md
```

## 选择教程

- MySQL 后端和数据库：[Mysql/README.md](Mysql/README.md)
- MySQL 同进程嵌入集成：[Mysql/EMBEDDED.md](Mysql/EMBEDDED.md)
- MySQL 接口文档：[Mysql/API.md](Mysql/API.md)
- Oracle 后端和数据库：[Oracle/README.md](Oracle/README.md)
- Oracle 接口文档：[Oracle/API.md](Oracle/API.md)
- 前端工作台：[Front/README.md](Front/README.md)
- 自动迁移提示词：[MIGRATION_PROMPT.md](MIGRATION_PROMPT.md)

## 冻结原则

1. 计费表名、字段名和业务编码与母体保持一致，不新建 `lite_*` 或 `billing_*` 平行实体。
2. 嵌入模式的宿主只引入数据库匹配的 `cost-lite-starter-mysql` 或 `cost-lite-starter-oracle`；专用库配置或宿主数据源复用二选一。旧版项目才使用 HTTP Starter + 独立服务，不复制母体 Controller、Service、Mapper 或实体。
3. 前端适配器同时支持 `runtime` 和 `proxy` 两种部署入口：嵌入 Starter/独立 Jar 使用母体兼容 `runtime` 路由，旧版 HTTP Starter 使用 `proxy` 路由；如宿主已有路径冲突，只需调整前端 `basePath`。
4. 数据库只初始化轻量运行所需的 `cost_*` 表和母体字典对应的 `cost_dict_type`、`cost_dict_data`，不迁移其他 RuoYi `sys_*` 表或无关业务表；前端下拉直接读取轻量库字典，数据库始终保存母体统一编码。
5. 公式后端接口保留。当前精简工作台已在同一页面提供公式资产维护、试算、版本和回退；直接“公式费目无规则”暂不启用，规则仍负责条件命中，公式负责金额表达式。
6. 配置工作台仍是首页；单次和批量试算共用试算日志，批量试算以一条批次记录展示并可查看每条输入、费用明细和合计。正式核算和费用查询是可单独挂载的页面，不依赖母体菜单或路由。
7. Starter/Jar 管理接口继续由宿主权限保护；正式页面复用宿主注入的 CostLiteApi 和登录态，不把管理令牌放到浏览器。正式核算需要初始化可选正式表并打开 `cost.lite.formal-enabled`；OpenApp 不开放正式任务管理。

## 不允许提交的内容

- 母体完整平台后端、前端、无关实体、无关 Mapper、无关 Service 和无关 Controller 源码。
- 任一第三方业务项目的完整源码。
- 数据库口令、Token、客户数据和真实环境地址。
- `target/`、`node_modules/`、`dist/`、日志和临时文件。
- 任意 `.class` 文件或其他本地编译缓存。


## 空库一次性初始化

新部署只执行对应数据库的 sql/cost-lite-init.sql 一次，包含配置、字典、试算和正式核算全部表，不写入场景、费目、要素、计价规则或业务样本；无需再执行拆分 schema 或 migration 文件。正式页面需设置 cost.lite.formal-enabled=true。
