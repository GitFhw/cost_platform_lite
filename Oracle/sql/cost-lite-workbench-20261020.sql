-- 轻量工作台升级：只补缺失的数据类型字典，不改已有配置或发布快照。
WHENEVER SQLERROR EXIT SQL.SQLCODE ROLLBACK
SET DEFINE OFF

MERGE INTO sys_dict_data target
USING (
  SELECT 6 dict_sort, '日期时间' dict_label, 'DATETIME' dict_value, '保留到秒的日期时间' remark FROM dual
  UNION ALL SELECT 7, '每日时刻', 'TIME_OF_DAY', '每日时刻，支持跨午夜时段条件' FROM dual
) seed
ON (target.dict_type = 'cost_variable_data_type' AND target.dict_value = seed.dict_value)
WHEN NOT MATCHED THEN INSERT
  (dict_sort, dict_label, dict_value, dict_type, css_class, list_class, is_default, status, create_by, create_time, remark)
VALUES
  (seed.dict_sort, seed.dict_label, seed.dict_value, 'cost_variable_data_type', NULL, 'info', 'N', '0',
   'cost-lite', SYSTIMESTAMP, seed.remark);

COMMIT;
