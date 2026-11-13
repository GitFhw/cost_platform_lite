# 轻量计费前端完整集成教程

## 1. 组件定位

`Front/src` 是 Oracle 和 MySQL 共用的一套 Vue 3 工作台，只负责计费维护和联调界面，不依赖母体路由、菜单、权限模型、业务实体、宿主字典接口或请求封装。工作台启动时通过宿主暴露的 `/cost/dictionary/options` 读取当前计费数据源中的计费字典，因此宿主项目不需要复制字典 JS。

Jar 连接目标库中按 `Mysql/sql/cost-lite-schema.sql` 或 `Oracle/sql/cost-lite-schema.sql` 初始化的同名 `cost_*` 表，字段与母体实体保持一致，并只读取轻量 SQL 同步初始化的 `sys_dict_type`、`sys_dict_data` 两张字典表；不要求目标系统迁移母体源码、其他 `sys_*` 表或无关业务表。前端只通过宿主接口读取字典，不直接连接数据库。

工作台在费目下提供两种互斥的计价入口：用要素匹配单价并乘数量，或用金额公式直接算出最终费用。界面不再提供高级规则编辑区；无法由轻量入口表达的历史规则会明确提示迁移，发布检查会阻止带着未处理配置生效。主要功能包括：

- 场景新增、编辑、版本和生效状态维护。
- 场景下费目维护。
- 场景下要素和要素分组维护。
- 费目要素绑定、动态矩阵费率和直接金额公式配置。
- 基于费目要素类型生成动态费率矩阵：字典/布尔使用受控下拉，数值使用严格数字输入并支持比较符，文本使用文本输入；操作符按单元格保存，不再由客户手工拼接规则字符串。
- 场景级公式资产维护、在线试算、版本查看和回退。
- 发布前检查、创建版本和版本生效。
- 输入模板、真实业务数据试算和试算结果预览。
- 成功/失败试算日志，日志详情中保留输入、要素、解释和试算结果。

动态矩阵只接纳低风险、可审计的要素类型。平台字典或业务字典必须先返回可用选项快照，停用选项保留用于历史显示但不可新选；字典列支持 `EQ/IN`（属于任一，多选），布尔列支持 `EQ`，数值列支持 `EQ/GT/GE/LT/LE`，文本列收敛为 `EQ`。矩阵用于“命中单价 × 数量”；金额公式独立配置并直接返回最终费用，不维护矩阵也不再乘数量。两种方式不能在同一个费目混用。公式要素仍是普通业务要素：数据类型是数值、文本或布尔等受支持类型时，照样可以参与矩阵条件，也可以作为单价或计量数量；仅结构化、高基数或类型未声明的要素不开放为矩阵条件。

公式维护放在同一个工作台的“公式”页中，不新增第二套菜单。公式是按场景归属的独立资产，可维护中文业务口径、标准执行表达式、返回类型、状态、测试输入、版本和回退；费目公式页直接引用此资产并返回最终费用。公式页依赖运行端已有的 `cost_formula`、`cost_formula_version` 接口，删除该页只会撤掉维护入口，不会影响运行核心。

后端支持同进程 Starter、独立 Jar 和 HTTP 代理；前端统一通过 transport 访问稳定的 `/cost/**` 接口，不绑定某个宿主路由或权限实现。

Oracle 和 MySQL 的差异只在后端运行 Jar 与初始化 SQL；两套 Jar 都提供相同的工作台接口语义，业务项目不需要为数据库类型复制一套页面。

## 2. 前置条件

- Vue 3.3+。
- Element Plus 2.x。
- 宿主已提供 Axios 或等价 HTTP 请求函数。
- 后端 Starter 已暴露 `/cost/**`，或网关已暴露带服务前缀的路径。

## 3. 复制组件

推荐复制到宿主源码目录：

```text
src/vendor/cost-lite-ui/
├─ CostLiteWorkbench.vue
├─ RateMatrixEditor.vue
├─ rateMatrix.js
├─ operatorPolicy.js
├─ ConditionValueEditor.vue
├─ costLiteApi.ts
└─ index.ts
```

也可以把 `Front/` 发布到企业 npm 仓库，再按包依赖接入。

## 4. 创建宿主页

通用示例见 `Front/examples/generic-page.vue`。核心代码如下：

```vue
<script setup lang="ts">
import request from "@/utils/request";
import {
  CostLiteWorkbench,
  createCostLiteApi,
} from "@/vendor/cost-lite-ui";

const costLiteApi = createCostLiteApi((config) => request(config), { basePath: "/cost" });
</script>

<template>
  <CostLiteWorkbench :api="costLiteApi" />
</template>
```

`basePath` 只填写宿主浏览器实际访问的计费根路径；同进程 Starter、独立 Jar 和 HTTP 代理都通过宿主的 transport 统一适配。

如果目标项目需要调整中文名称或可选值，直接修改目标轻量库中的对应字典数据即可，工作台刷新后自动生效：

```http
GET /cost/dictionary/options?types=cost_business_domain,cost_scene_status,cost_rule_operator
```

字典接口只接受 `cost_` 开头的类型，返回值来自当前 Jar 连接的轻量库；第三方系统无需接入宿主字典表。

已有 AG Vue 3 项目的实际包装示例见 `Front/examples/ag-vue3-page.vue`。

如果业务服务不引入 Starter，而是由独立 Jar 直接提供计费接口，仍然使用同一个工作台，只需让 transport 指向该 Jar 的稳定路径：

```ts
const costLiteApi = createCostLiteApi(
  (config) => request(config),
  { basePath: "/cost" },
);
```

## 5. 确定 `basePath`

| 部署方式 | `basePath` 示例 |
| --- | --- |
| 同进程 Starter 或独立 Jar | `/cost` |
| HTTP Starter 宿主服务 | `/cost` |
| 网关按服务名转发 | `/business/cost` |
| 网关统一 API 前缀 | `/api/business/cost` |

`basePath` 始终填写浏览器实际访问的路径，不填写 `http://host:port` 形式的 Jar 地址；调用方不用手工维护场景、费目、要素、规则等接口地址。

如果独立 Jar 或同进程 Starter 被网关挂在 `/business/cost`，仍然只改 `basePath`：

```ts
{
  basePath: "/business/cost",
}
```

## 6. 请求适配要求

`createCostLiteApi` 接收的 transport 函数输入结构：

```ts
interface CostLiteRequest {
  method: "GET" | "POST" | "PUT" | "DELETE";
  url: string;
  params?: Record<string, unknown>;
  data?: unknown;
}
```

返回值可以是 AxiosResponse，也可以是项目已经解包后的业务响应。适配器会识别常见的 `data`、`code`、`rows` 和 `total` 结构。

## 7. 菜单与路由

通用菜单字段见 `Front/menu-manifest.yml`。宿主只需要一个菜单：

```text
名称：轻量计费
路由：/cost/lite
组件：宿主创建的页面包装组件
图标：calculator
```

不同业务系统菜单表差异较大，因此本目录不硬编码宿主菜单 SQL。实施时把清单字段翻译到宿主菜单模型即可。

配置工作台仍是主页。正式任务提交和费用结果查询分别由 `CostLiteFormalPage`、`CostLiteResultsPage` 提供，均复用宿主注入的 `CostLiteApi`，不依赖母体菜单或 Vue Router。宿主可以把两个组件挂到自己选择的路由，并用 `feeQueryPath` 指定任务页跳转到费用查询的地址；本地预览路径为 `/formal-accounting` 和 `/fee-query`，主页 `/` 仍打开配置工作台。页面组件和建议路径从包入口单独导出。

## 8. 权限

前端菜单权限只控制入口展示，后端必须继续保护同进程 Starter 或独立 Jar 的 `/cost/**` 管理路径；HTTP 代理还要保护代理入口。

推荐最小角色：

- 计费实施管理员：场景、费目、要素、规则、公式、发布、试算和试算日志。
- 计费查看人员：配置只读和试算日志只读。

同步计费仍由业务系统后端通过现有计费接口调用。正式核算页负责预检查、创建单笔或批量任务并分页查看输入记录状态；费用查询页按账期、任务、业务单号、费目、核算对象维度和对象编码定位正式结果，并显示匹配条件下的金额汇总。明细会显示原始输入字段、数量、命中单价、金额和计算追溯。

正式核算页依赖现有正式任务、结果和追溯接口。启用前须初始化当前数据库对应的可选正式核算表，并设置 cost.lite.formal-enabled=true；前端不会擅自启用宿主数据库能力。

对于货种、客户、船舶等高基数要素，宿主应在变量上配置 `BUSINESS_DICT` 或 `BUSINESS_MASTER` 选项来源，并实现后端 `CostLiteOptionProvider`，返回编码、名称、禁用状态和分页信息；工作台只保存稳定编码，不把业务表复制进轻量库。平台字典使用 `PLATFORM_DICT`，从当前计费库的 `cost_*` 字典读取。

接入业务选项时，变量的 `variableType`、运行时 `sourceType` 与规则编辑器的 `optionSourceType` 必须分开：业务字典要在维护页显示为字典下拉（`variableType=DICT`），运行时通常是 `sourceType=INPUT`，选项来源是 `optionSourceType=BUSINESS_DICT`；不能把宿主业务字典误标成轻量平台 `sourceType=DICT`。后端会复核目录编码、停用选项和配置 JSON。

## 9. 构建验证

在宿主项目执行已有命令，例如：

```bash
pnpm exec vue-tsc --noEmit
pnpm build
```

如果项目本身存在历史类型错误，应至少保证生产构建通过，并确认新增的 `Front/src` 和页面包装组件没有出现在错误列表中。

## 10. 页面联调

1. 打开轻量计费菜单，确认健康状态正常。
2. 新增一个场景。
3. 在场景下新增费目和要素。
4. 在“公式”页新增公式，先使用“试算当前内容”验证表达式和输入样例。
5. 每个费目选择一种方式：配置“要素匹配单价 × 数量”的动态矩阵，或配置“公式直接计算最终金额”。
6. 发布并生效版本。
7. 获取输入模板，替换为一条真实业务数据并执行试算。
8. 查看试算结果预览和成功日志。
9. 提交错误 JSON，确认失败日志能打开并显示原始输入。
10. 点击“接口示例”，确认场景级和指定费目的请求体、Starter 和独立 Jar 调用写法正确。

## 11. 卸载

删除菜单、页面包装组件和 `src/vendor/cost-lite-ui` 即可撤下前端。后端 Starter、计费运行服务和历史计费数据不受影响。

## 12. 本地开发预览

仓库内 dev/ 目录提供可复现的本地宿主，用于查看工作台并直连本地轻量后端。Node.js 18+ 和依赖安装后，在 Front/ 执行：

```powershell
npm install
npm run dev
```

页面地址为 http://127.0.0.1:5173；默认代理 http://127.0.0.1:18080，可通过 COST_LITE_BACKEND 指定其他本机服务。主页 / 仍是配置工作台；正式核算和费用查询分别通过 /formal-accounting、/fee-query 直接访问。可附加 sceneId/sceneCode 指定场景，并用 feeId/feeCode 直接定位费目，例如 ?sceneId=3&feeCode=CARGO_RATE。工作台配置、试算、发布和正式核算会写入所连接的数据库。

前端测试和生产构建分别执行 npm test、npm run build。矩阵通过 GET /cost/rule/batch 获取费目完整规则及指纹，以 POST /cost/rule/batch-save 原子保存并拒绝过期草稿；上线需同时部署包含该接口的后端核心。

## 空库一次性初始化

新部署在空库中只执行对应数据库的 `sql/cost-lite-init.sql` 一次，包含配置、字典、试算日志和正式核算所需全部表，不写入场景、费目、要素、计价规则或业务样本。不需要再执行拆分 schema 或 migration 文件；这些文件仅保留用于历史部署。正式页面使用时设置 `cost.lite.formal-enabled=true`。
