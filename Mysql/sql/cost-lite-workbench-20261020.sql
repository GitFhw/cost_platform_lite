-- 轻量工作台升级：补充已有类型化引擎支持的数据类型选项。
-- 执行到已初始化的计费数据库；只补缺失字典，不改已有配置或发布快照。
SET NAMES utf8mb4;
START TRANSACTION;

INSERT INTO sys_dict_data
  (dict_sort, dict_label, dict_value, dict_type, css_class, list_class, is_default, status, create_by, create_time, remark)
SELECT seed.dict_sort, seed.dict_label, seed.dict_value, 'cost_variable_data_type', NULL, 'info',
       'N', '0', 'cost-lite', CURRENT_TIMESTAMP, seed.remark
FROM (
  SELECT 6 dict_sort, '日期时间' dict_label, 'DATETIME' dict_value, '保留到秒的日期时间' remark
  UNION ALL SELECT 7, '每日时刻', 'TIME_OF_DAY', '每日时刻，支持跨午夜时段条件'
) seed
WHERE NOT EXISTS (
  SELECT 1 FROM sys_dict_data current_data
  WHERE current_data.dict_type = 'cost_variable_data_type' AND current_data.dict_value = seed.dict_value
);

COMMIT;
