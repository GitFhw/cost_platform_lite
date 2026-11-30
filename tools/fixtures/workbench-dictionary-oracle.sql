WHENEVER SQLERROR EXIT SQL.SQLCODE ROLLBACK
SET DEFINE OFF
MERGE INTO cost_dict_type t
USING (SELECT 'cost_workbench_demo_cargo' dict_type FROM dual) s
ON (t.dict_type=s.dict_type)
WHEN NOT MATCHED THEN INSERT (dict_name,dict_type,status,create_by,remark)
VALUES ('工作台验收-货类',s.dict_type,'0','lite-acceptance','焦煤、矿石同价验收');
MERGE INTO cost_dict_data t
USING (SELECT 1 n,'焦煤' label,'COAL' val FROM dual UNION ALL SELECT 2,'矿石','ORE' FROM dual UNION ALL SELECT 3,'其他','OTHER' FROM dual) s
ON (t.dict_type='cost_workbench_demo_cargo' AND t.dict_value=s.val)
WHEN NOT MATCHED THEN INSERT (dict_sort,dict_label,dict_value,dict_type,status,create_by)
VALUES (s.n,s.label,s.val,'cost_workbench_demo_cargo','0','lite-acceptance');
COMMIT;
