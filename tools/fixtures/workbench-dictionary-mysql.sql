-- 仅用于本地/验收库的可重复演示字典，不属于生产初始化必需数据。
SET NAMES utf8mb4;
INSERT INTO cost_dict_type (dict_name, dict_type, status, create_by, remark)
SELECT '工作台验收-货类', 'cost_workbench_demo_cargo', '0', 'lite-acceptance', '焦煤、矿石同价验收'
WHERE NOT EXISTS (SELECT 1 FROM cost_dict_type WHERE dict_type='cost_workbench_demo_cargo');
INSERT INTO cost_dict_data (dict_sort,dict_label,dict_value,dict_type,status,create_by)
SELECT seed.n,seed.label,seed.value,'cost_workbench_demo_cargo','0','lite-acceptance'
FROM (SELECT 1 n,'焦煤' label,'COAL' value UNION ALL SELECT 2,'矿石','ORE' UNION ALL SELECT 3,'其他','OTHER') seed
WHERE NOT EXISTS (SELECT 1 FROM cost_dict_data d WHERE d.dict_type='cost_workbench_demo_cargo' AND d.dict_value=seed.value);
