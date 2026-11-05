-- Apply once to an existing Oracle cost schema before deploying the updated service.
ALTER TABLE cost_simulation_record ADD (
  fee_scope VARCHAR2(20 CHAR) DEFAULT NULL,
  fee_name VARCHAR2(2000 CHAR) DEFAULT NULL,
  duration_ms NUMBER(19) DEFAULT NULL
);
/
