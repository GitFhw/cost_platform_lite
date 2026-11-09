-- Run once for existing Oracle lightweight billing schemas.
MERGE INTO sys_dict_data target
USING (
  SELECT 3 dict_sort, '部分失败' dict_label, 'PARTIAL' dict_value,
         'cost_simulation_status' dict_type, 'warning' list_class,
         'N' is_default, '批量试算部分记录失败' remark
  FROM dual
) seed
ON (target.dict_type = seed.dict_type AND target.dict_value = seed.dict_value)
WHEN NOT MATCHED THEN INSERT
  (dict_sort, dict_label, dict_value, dict_type, css_class, list_class, is_default, status, create_by, create_time, remark)
VALUES
  (seed.dict_sort, seed.dict_label, seed.dict_value, seed.dict_type, NULL, seed.list_class,
   seed.is_default, '0', 'cost-lite', SYSTIMESTAMP, seed.remark);
/
