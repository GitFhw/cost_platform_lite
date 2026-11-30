# 业务主数据接入模板

页面配置、专煤项目接入步骤和常见问题详见[业务主数据配置与接入指南](主数据配置与接入指南.md)。

集成项目提供业务主数据 Controller 和目录 Controller，具体业务查询写在 MasterDataServiceImpl；无需在工作台配置接口地址、令牌或字段映射。此示例只提供接入模板，不包含真实货种或国家地区数据。

## 文件归属

- 计费核心 JAR：`CostLiteMasterDataClient`、`CostLiteBusinessDictionaryClient` 及其选项适配、工作台查询和计费逻辑。现有源码位于 `versions/current/Mysql/source` 或 `versions/current/Oracle/source`，不需要复制进业务系统源码。
- 业务系统源码：本目录的 Controller、注解、注册器、Service 和适配器是集成模板，不会自动打进计费核心 JAR。开发人员复制并按项目修改业务查询和字段转换。目录 Controller、注解和注册器可按模板使用；业务 Controller 和 Service 需要扩展真实主数据。
- 同进程集成：使用 `MasterDataLocalAdapter`，通过 Java 方法调用目录和主数据查询；业务字典参考 `BusinessDictionaryAdapter` 对接实际服务。不要同时注册 `MasterDataFeignAdapter`，否则会出现多个主数据客户端。
- 跨服务集成：如确有需要，可使用 `MasterDataFeignAdapter` 或项目自己的 HTTP 客户端代替本地适配器。Feign 示例不是同进程集成的必需文件。
- `versions/current/Mysql/server` 和 `versions/current/Oracle/server` 的 `local-demo` 示例数据属于独立服务演示，仅显式启用该 profile 时使用；它们不属于嵌入式计费核心 JAR，不能当成真实业务数据。

## 集成步骤

1. 把 MasterDataOption、MasterDataRegistry、MasterDataCatalogController、MasterDataController、MasterDataService 和 MasterDataServiceImpl 放入业务系统并纳入 Spring 扫描。将示例里的 CargoRepository 和 CountryRepository 接口替换为项目现有的服务、Feign 或 HTTP 客户端；业务方法中把来源字段转换为 code 和 label。示例仓储接口本身不会提供真实数据。
2. 每增加一种主数据，在 MasterDataController 新增一个 GET 方法并标注 @MasterDataOption(code = "稳定目录编码", name = "中文名称")，在 MasterDataServiceImpl 中实现查询。方法签名固定为 Page 方法名(String keyword, int pageNum, int pageSize)，三个参数使用相应 @RequestParam；返回包含 rows、total、hasMore 的 Page。不要使用重名目录编码。
3. MasterDataCatalogController 提供固定目录和统一查询接口；无需为新增主数据修改它。固定目录接口会从 Spring MVC 已注册的 MasterDataController 方法中自动发现带注解的方法；无需另写目录清单。只有标记的 GET 方法会进入目录和统一查询入口。普通 Java 注释不能作为运行时中文名称，使用注解 name。
4. 集成轻量平台的宿主实现 CostLiteMasterDataClient 并注册为 Spring Bean。同进程使用 MasterDataLocalAdapter；跨服务才需要 MasterDataFeignAdapter、RestTemplate 或其他 HTTP 客户端。Controller 与适配器使用轻量核心的 CostLiteMasterDataClient DTO；独立服务也可定义具有相同 JSON 字段的 DTO 或共享契约包。按项目实际配置服务名和扫描。

固定 HTTP 接口：

- GET /cost-master-data/catalogs：返回 [{"code":"cargo","label":"货种"},{"code":"country","label":"国家地区"}]。
- GET /cost-master-data/{catalogCode}/items?keyword=煤&pageNum=1&pageSize=20：统一入口根据目录编码调用对应的 Controller 方法。返回 {"rows":[{"code":"C001","label":"动力煤","disabled":false}],"total":1,"hasMore":false}。页码从 1 开始，total 是筛选后的总数，hasMore 表示是否有下一页。
- Controller 的 /cargo、/country 也是可独立调用的 GET 示例。统一入口内部调用 Spring 管理的 Controller 方法，方法内调用 Service；它不会再次发起 HTTP 请求。

业务系统需要保护固定目录和统一查询入口，并在统一入口实施所需权限检查。由于统一入口在服务内部调用方法，针对具体 /cargo 等 URL 的 Web 拦截器不会再次执行；不可只依赖具体 URL 的拦截器来保护统一入口。项目应结合自身认证、权限、超时、异常规范进行接入。

code 是业务系统稳定编码，label 是展示名称。禁止使用逗号或矩阵保留值 __ALL__ 作为编码；矩阵保存 code，计费输入字段必须提供相同编码，不进行业务编码转换。返回原始 JSON；业务系统若统一包装响应，适配器需要解包。真实接口未接入时，目录为空，页面提示联系开发人员。

## 业务字典

业务字典无需按类型分别编写方法。宿主实现一次 BusinessDictionaryAdapter.java 中的 CostLiteBusinessDictionaryClient，方法只接收字典类型，内部调用项目已有的统一认证服务，返回 code、label 和 disabled。按项目真实响应结构和状态规则调整示例；不要在页面配置认证地址或令牌。系解缆类型在页面填写真实字典类型编码。

独立服务仅在显式启用 local-demo profile 时提供测试数据：货种、国家地区和 audit_node / cable_type 系解缆示例。示例编码和名称均不是生产主数据；正式集成不要启用该 profile，应注册项目自己的适配器。
