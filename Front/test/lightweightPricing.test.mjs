import test from 'node:test';
import assert from 'node:assert/strict';
import { isMatrixCompatibleRule, ruleToMatrixRow, matrixRowToRulePayload, validateMatrixRows } from '../src/rateMatrix.js';

test('a direct amount formula belongs to the fee formula path, not the dynamic matrix', () => {
  const source = { ruleId: 7, ruleCode: 'AREA_AMOUNT', ruleType: 'FORMULA', amountFormulaCode: 'AREA_MINUS_DISCOUNT', pricingMode: 'TYPED', conditionLogic: 'AND', conditions: [], priority: 100, sortNo: 10, status: '0', pricingConfig: {} };
  assert.equal(isMatrixCompatibleRule(source, []), false);
  assert.equal(ruleToMatrixRow(source, []), null);
  assert.throws(
    () => matrixRowToRulePayload({ ...source, ruleType: 'FORMULA' }, [], { sceneId: 1, feeId: 2 }),
    /金额公式/,
  );
  assert.ok(validateMatrixRows([{ ...source, ruleType: 'FORMULA' }], []).errors.some(error => error.code === 'UNSUPPORTED_MATRIX_RULE_TYPE'));
});

test('computed unit price and computed quantity references survive matrix edits', () => {
  const source = { ruleType: 'FIXED_RATE', pricingMode: 'TYPED', conditionLogic: 'AND', conditions: [], quantityVariableCode: 'areaFormula', pricingConfig: { rateVariableCode: 'festivalPriceFormula', rateValue: 0 } };
  const row = ruleToMatrixRow(source, []);
  const payload = matrixRowToRulePayload(row, [], {});
  assert.equal(payload.quantityVariableCode, 'areaFormula');
  assert.equal(payload.pricingConfig.rateVariableCode, 'festivalPriceFormula');
});
