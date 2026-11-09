-- Run once for existing MySQL lightweight billing databases.
insert into sys_dict_data (dict_sort, dict_label, dict_value, dict_type, list_class, is_default, status, create_by, create_time, remark)
select 3, '部分失败', 'PARTIAL', 'cost_simulation_status', 'warning', 'N', '0', 'cost-lite', current_timestamp, '批量试算部分记录失败'
from dual
where not exists (
  select 1 from sys_dict_data where dict_type = 'cost_simulation_status' and dict_value = 'PARTIAL'
);
