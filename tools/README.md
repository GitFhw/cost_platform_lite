# 本地验收与设备草稿

`Verify-Workbench.mjs` 检查健康接口和日期时间字典；增加 `--create-fixture` 后，会在所连接的本地数据库创建演示场景、费目、规则和发布版本，并验证批量保存、冲突拒绝及试算结果。先在独立验收库执行对应数据库的 `cost-lite-schema.sql`、`cost-lite-workbench-20261020.sql` 和 `tools/fixtures/workbench-dictionary-<database>.sql`，启动服务，再运行：

```powershell
node tools/Verify-Workbench.mjs --base-url http://127.0.0.1:18080 --create-fixture
```

SGMTGS 设备草稿由业务开发库只读查询生成，含真实费率和源记录 ID，`tools/fixtures/sgmtgs-equipment-2026-draft.json` 及派生的字典 SQL 仅保留在本地，不提交 Git。按需使用 `Read-LaborOracle.ps1` 和 `Build-SgmtgsEquipmentConfig.mjs` 生成，后续导入和迁移命令须显式传入本地草稿路径：

```powershell
.\tools\Read-LaborOracle.ps1 -ConfigPath 'path/to/bootstrap-dev.yml' -QueryPath tools/fixtures/sgmtgs-equipment-2026-readonly.sql -OutputPath 'path/to/oracle-rows.jsonl'
node tools/Build-SgmtgsEquipmentConfig.mjs --source 'path/to/oracle-rows.jsonl'
node tools/Import-SgmtgsEquipmentDraft.mjs tools/fixtures/sgmtgs-equipment-2026-draft.json
node tools/Migrate-SgmtgsRawInputs.mjs tools/fixtures/sgmtgs-equipment-2026-draft.json
```

后两条命令只针对本机开发服务及其 `cost_platform_lite` 库；导入会建立草稿，迁移会修改现有草稿，执行前需核对目标库。
