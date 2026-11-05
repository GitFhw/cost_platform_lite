-- Apply once to an existing MySQL cost database before deploying the updated service.
alter table cost_simulation_record
  add column fee_scope varchar(20) default null comment '试算范围：ALL、SINGLE、MULTIPLE' after input_json,
  add column fee_name varchar(2000) default null comment '本次试算目标费目名称' after fee_scope,
  add column duration_ms bigint default null comment '试算耗时（毫秒）' after fee_name;
