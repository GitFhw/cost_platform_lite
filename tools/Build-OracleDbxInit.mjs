import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..', 'versions', 'current');
const input = readFileSync(resolve(root, 'Oracle/sql/cost-lite-init.sql'), 'utf8').replace(/\r\n/g, '\n');
const expression = /^CREATE TABLE\s+[\s\S]*?^\);|^BEGIN\s*\n[\s\S]*?^END;\s*\n\/|^MERGE INTO\s+[\s\S]*?;/gm;
const statements = [...input.matchAll(expression)].map(match => match[0]);
const tables = [...input.matchAll(/^CREATE TABLE\s+(\w+)/gm)].map(match => match[1].toUpperCase());
const indexes = [...input.matchAll(/CREATE (?:UNIQUE )?INDEX\s+(\w+)/g)].map(match => match[1].toUpperCase());
const constraints = [...input.matchAll(/\bCONSTRAINT\s+(\w+)/gi)].map(match => match[1].toUpperCase());
const remainder = input.replace(expression, '').replace(/^--[^\n]*/gm, '')
  .replace(/^WHENEVER[^\n]*|^SET DEFINE OFF/gm, '').trim();
if (remainder || statements.length !== tables.length + indexes.length + 4) {
  throw new Error('SQL 脚本结构发生变化，不能安全生成 DBX 版本。');
}
const list = items => [...new Set(items)].map(item => `'${item}'`).join(',\n    ');
const output = [
  '-- DBX 单语句初始化。整段作为一条 PL/SQL 执行，不要添加 SQL*Plus 的斜杠。',
  '-- 仅用于目标 schema 无同名对象的首次初始化；Oracle DDL 会隐式提交。',
  'DECLARE',
  '  conflict_count NUMBER;',
  'BEGIN',
  '  SELECT COUNT(*) INTO conflict_count FROM user_objects WHERE object_name IN (',
  `    ${list([...tables, ...indexes])}`,
  '  );',
  '  IF conflict_count > 0 THEN',
  "    RAISE_APPLICATION_ERROR(-20001, '初始化已停止：存在同名表、索引或其他对象，请先核对');",
  '  END IF;',
  '  SELECT COUNT(*) INTO conflict_count FROM user_constraints WHERE constraint_name IN (',
  `    ${list(constraints)}`,
  '  );',
  '  IF conflict_count > 0 THEN',
  "    RAISE_APPLICATION_ERROR(-20002, '初始化已停止：存在同名约束，请先核对');",
  '  END IF;',
];
for (const statement of statements) {
  if (statement.startsWith('BEGIN')) {
    output.push(`  ${statement.replace(/\n\/$/, '').replace(/\n/g, '\n  ')}`);
  } else {
    const sql = statement.replace(/;\s*$/, '');
    if (sql.includes("~'") || Buffer.byteLength(sql, 'utf8') > 30000) {
      throw new Error('SQL 文本不能安全放入 PL/SQL 字符串。');
    }
    output.push(`  EXECUTE IMMEDIATE q'~${sql}~';`);
  }
}
output.push('  COMMIT;', 'END;', '');
const result = output.join('\n');
writeFileSync(resolve(root, 'Oracle/sql/cost-lite-init-dbx.sql'), result, 'utf8');
console.log(`已生成：${tables.length} 张表、${indexes.length} 个索引、4 个字典 MERGE。`);
