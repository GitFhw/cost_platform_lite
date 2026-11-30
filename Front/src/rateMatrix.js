import {
  isMatrixSupportedVariable,
  matrixTypeForVariable,
  normalizedOptionSourceType,
  normalizedVariableDataType,
  operatorLabel,
  operatorOptionsForVariable,
  variableKind,
} from "./operatorPolicy.js";

export const MATRIX_WILDCARD_VALUE = "__ALL__";
export const MATRIX_OPTION_LIMIT = 100;
export const MATRIX_WILDCARD_OPERATOR = "ALL";

const MATRIX_RULE_TYPES = new Set(["FIXED_RATE"]);
const DECIMAL_PATTERN = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/;

function normalized(value) {
  return String(value || "").trim().toUpperCase();
}
export function isStrictFiniteDecimal(value) {
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value !== "string") return false;
  const text = value.trim();
  return Boolean(text) && DECIMAL_PATTERN.test(text) && Number.isFinite(Number(text));
}

function decimalParts(value) {
  const text = String(value ?? "").trim();
  if (!isStrictFiniteDecimal(text)) return null;
  const sign = text.startsWith("-") ? -1 : 1;
  const unsigned = /^[+-]/.test(text) ? text.slice(1) : text;
  const [integer = "0", fraction = ""] = unsigned.split(".");
  const digitsText = `${integer}${fraction}`.replace(/^0+(?=\d)/, "") || "0";
  const digits = BigInt(digitsText);
  return {
    sign: digits === 0n ? 0 : sign,
    digits,
    scale: fraction.length,
  };
}

function compareDecimals(left, right) {
  const leftParts = decimalParts(left);
  const rightParts = decimalParts(right);
  if (!leftParts || !rightParts) return 0;
  if (leftParts.sign !== rightParts.sign) return leftParts.sign < rightParts.sign ? -1 : 1;
  if (leftParts.sign === 0) return 0;
  const scale = Math.max(leftParts.scale, rightParts.scale);
  const leftScaled = leftParts.digits * (10n ** BigInt(scale - leftParts.scale));
  const rightScaled = rightParts.digits * (10n ** BigInt(scale - rightParts.scale));
  if (leftScaled === rightScaled) return 0;
  const absoluteResult = leftScaled < rightScaled ? -1 : 1;
  return leftParts.sign < 0 ? -absoluteResult : absoluteResult;
}

function clone(value) {
  if (value === undefined || value === null) return value;
  return JSON.parse(JSON.stringify(value));
}

function variableCode(variable) {
  return String(variable?.variableCode || variable?.code || "").trim();
}

function optionRows(value) {
  if (Array.isArray(value)) return value;
  if (value && Array.isArray(value.rows)) return value.rows;
  if (value && Array.isArray(value.options)) return value.options;
  return [];
}

function optionStateFor(optionState, code) {
  if (!optionState || !code) return undefined;
  return optionState[code] || optionState[String(code)] || undefined;
}

function matrixOptionInfo(variable, optionState) {
  const code = variableCode(variable);
  const state = optionStateFor(optionState, code);
  const options = optionRows(state ?? variable?.options ?? variable?.optionItems);
  const rawTotal = state?.total ?? variable?.optionTotal ?? options.length;
  const total = Number(rawTotal);
  const normalizedOptions = options
    .filter((item) => item && item.value !== undefined && item.value !== null)
    .map((item) => ({
      label: String(item.label ?? item.value),
      value: String(item.value),
      ...(item.disabled === true ? { disabled: true } : {}),
    }));
  const hasMore = Boolean(state?.hasMore) || (Number.isFinite(total) && total > normalizedOptions.length);
  return {
    options: normalizedOptions,
    total: Number.isFinite(total) ? total : normalizedOptions.length,
    hasMore,
    // Wildcards and comma delimiters are structural in inherited conditions.
    // Such dictionary codes cannot safely become scalar matrix options.
    hasReservedWildcardCollision: normalizedOptions.some(
      (item) => item.value === MATRIX_WILDCARD_VALUE || item.value.includes(",") || item.value.includes("，"),
    ),
    hasOptionSnapshot: state
      ? state.hasOptionSnapshot === true
      : variable?.hasOptionSnapshot === true,
  };
}

export function matrixVariableExclusionReason(variable, optionState = {}) {
  const code = variableCode(variable);
  const sourceType = normalized(variable?.sourceType || variable?.variableSourceType || "");
  const optionSource = normalizedOptionSourceType(variable);
  const dataType = normalizedVariableDataType(variable);
  if (!code) return "缺少要素编码";
  if (dataType === "JSON") return "JSON 为结构化业务值，需保留原条件语义";
  if (dataType.endsWith("_RANGE")) return "区间型业务值需保留原区间语义";
  if (["ZONEDDATETIME", "INSTANT"].includes(dataType)) return "含时区的日期时间需保留原时区语义";
  if (!isMatrixSupportedVariable(variable)) return "尚未声明可用于费率表的标量数据类型";
  const kind = variableKind(variable);
  if (kind === "master" && !String(variable?.optionSourceCode || "").trim()) {
    return "未配置业务主数据目录编码";
  }
  if (kind === "option") {
    const info = matrixOptionInfo(variable, optionState);
    // A dictionary-backed column is safe only when the workbench or the
    // variable itself provides an authoritative option snapshot. Missing or
    // incomplete state must fail closed for numeric and boolean dictionaries too.
    if (!info.hasOptionSnapshot) return "字典选项尚未完整加载";
    if (info.hasMore || info.total > MATRIX_OPTION_LIMIT || info.options.length > MATRIX_OPTION_LIMIT) return `字典选项未加载完整或超过 ${MATRIX_OPTION_LIMIT} 项`;
    if (info.hasReservedWildcardCollision) return "字典编码含条件保留值或分隔符";
  }
  return "";
}

/**
 * Return the bounded, user-facing dimensions that may be represented by a
 * matrix. Structured temporal values and incomplete or
 * high-cardinality option sources remain in the original rule editor.
 */
export function matrixColumnsFromVariables(variables = [], optionState = {}) {
  const seen = new Set();
  return (Array.isArray(variables) ? variables : [])
    .slice()
    .sort((left, right) => Number(left?.sortNo || 0) - Number(right?.sortNo || 0))
    .filter((variable) => {
      const code = variableCode(variable);
      if (!code || seen.has(code) || matrixVariableExclusionReason(variable, optionState)) return false;
      seen.add(code);
      return true;
    })
    .map((variable) => {
      const code = variableCode(variable);
      const source = normalizedOptionSourceType(variable);
      const info = matrixOptionInfo(variable, optionState);
      const type = normalizedVariableDataType(variable);
      const matrixType = matrixTypeForVariable(variable);
      const options = matrixType === "boolean"
        ? [
          { label: "是", value: "true" },
          { label: "否", value: "false" },
        ]
        : info.options;
      return {
        variableId: variable.variableId,
        variableCode: code,
        variableName: String(variable.variableName || variable.name || code),
        dataType: type,
        variableType: normalized(variable?.variableType),
        optionSourceType: source,
        dictType: variable.dictType,
        sortNo: Number(variable.sortNo || 0),
        matrixType,
        variableKind: variableKind(variable),
        remoteOptions: variableKind(variable) === "master",
        operators: operatorOptionsForVariable(variable, "matrix"),
        defaultOperator: matrixType === "option" ? "IN" : "EQ",
        options,
        optionsTotal: info.total,
        optionsComplete: !info.hasMore,
        maxLength: Number(variable.maxLength || variable.length || 0) || undefined,
        matrixable: true,
      };
    });
}

function columnMap(columns) {
  return new Map((Array.isArray(columns) ? columns : [])
    .map((column) => [String(column?.variableCode || ""), column])
    .filter(([code]) => code));
}

function normalizedConditions(rule) {
  return (Array.isArray(rule?.conditions) ? rule.conditions : [])
    .map((condition, index) => ({
      ...condition,
      groupNo: Number(condition?.groupNo ?? 1),
      sortNo: Number(condition?.sortNo ?? index + 1),
      variableCode: String(condition?.variableCode || "").trim(),
      operatorCode: normalized(condition?.operatorCode),
      compareValue: condition?.compareValue,
    }));
}

function columnOperatorCodes(column) {
  if (Array.isArray(column?.operators) && column.operators.length) {
    return column.operators.map((item) => normalized(item?.value ?? item));
  }
  if (["number", "date", "datetime", "time"].includes(column?.matrixType)) return ["EQ", "GT", "GE", "LT", "LE", "BETWEEN"];
  return ["EQ"];
}

function activeOption(column, value) {
  const options = Array.isArray(column?.options) ? column.options : [];
  return options.some((option) => String(option.value) === String(value) && option.disabled !== true);
}

function splitCellValues(value) {
  const rawValues = Array.isArray(value) ? value : String(value ?? "").split(",");
  const result = [];
  const seen = new Set();
  rawValues.forEach((item) => {
    const normalizedValue = String(item ?? "").trim();
    if (!normalizedValue || seen.has(normalizedValue)) return;
    seen.add(normalizedValue);
    result.push(normalizedValue);
  });
  return result;
}

function isOrderedColumn(column) {
  return ["number", "date", "datetime", "time"].includes(column?.matrixType);
}

export function normalizeMatrixCell(value) {
  if (value && Array.isArray(value.comparisons)) {
    return { comparisons: value.comparisons.map(normalizeMatrixCell) };
  }
  let operatorCode = "EQ";
  let rawValue = value;
  if (value && typeof value === "object" && !Array.isArray(value)) {
    rawValue = value.value ?? value.compareValue;
    operatorCode = normalized(value.operatorCode || value.operator || "EQ") || "EQ";
  }
  if (rawValue === MATRIX_WILDCARD_VALUE || operatorCode === MATRIX_WILDCARD_OPERATOR) {
    return { operatorCode: MATRIX_WILDCARD_OPERATOR, value: MATRIX_WILDCARD_VALUE };
  }
  return {
    ...(value && value._sourceIndex !== undefined ? { _sourceIndex: value._sourceIndex } : {}),
    operatorCode,
    value: ["IN", "NOT_IN", "CONTAINS_ANY", "CONTAINS_ALL"].includes(operatorCode)
      ? splitCellValues(rawValue).join(",")
      : rawValue === undefined || rawValue === null ? "" : String(rawValue),
  };
}

export function matrixCellComparisons(value) {
  const cell = normalizeMatrixCell(value);
  return Array.isArray(cell.comparisons) ? cell.comparisons : [cell];
}

export function matrixConditionSummary(row = {}, columns = []) {
  const summaries = (Array.isArray(columns) ? columns : []).flatMap((column) => {
    const source = row?.cells?.[column.variableCode];
    if (source === undefined || source === null) return [];
    const normalizedCell = normalizeMatrixCell(source);
    if (normalizedCell.operatorCode === MATRIX_WILDCARD_OPERATOR) return [];
    const comparisons = matrixCellComparisons(source).filter((item) => item.operatorCode !== MATRIX_WILDCARD_OPERATOR);
    if (!comparisons.length) return [];
    const values = comparisons.map((comparison) => {
      const parts = String(comparison.value ?? "").split(",").map((part) => part.trim()).filter(Boolean);
      const translated = !parts.length
        ? "待填写"
        : column.options?.length
        ? parts.map((part) => column.options.find((option) => String(option.value) === part)?.label || "选项已失效").join("、")
        : parts.join(" 至 ");
      return `${operatorLabel(comparison.operatorCode)} ${translated}`;
    });
    const name = column.variableName && column.variableName !== column.variableCode
      ? column.variableName
      : "未命名要素";
    return [`${name}：${values.join(" 且 ")}`];
  });
  return summaries.join("；") || "全部业务";
}

function isWildcardCell(value) {
  const cell = normalizeMatrixCell(value);
  return !cell.comparisons && (cell.operatorCode === MATRIX_WILDCARD_OPERATOR || cell.value === MATRIX_WILDCARD_VALUE);
}

function rangeParts(value) {
  // A one-point inclusive range must keep both equal endpoints.
  return String(value ?? "").split(",").map((part) => part.trim());
}

function temporalPoint(value, column) {
  const text = String(value ?? "").trim();
  if (column.matrixType === "time") {
    const match = /^(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?$/.exec(text);
    if (!match || Number(match[1]) > 23 || Number(match[2]) > 59 || Number(match[3] || 0) > 59) return null;
    return match[1] + ":" + match[2] + ":" + (match[3] || "00") + "." + (match[4] || "").padEnd(9, "0");
  }
  if (["MONTH", "YEAR_MONTH"].includes(column.dataType)) {
    const match = /^(\d{4})-(\d{2})$/.exec(text);
    return match && Number(match[2]) >= 1 && Number(match[2]) <= 12 ? text : null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?)?$/.exec(text);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (month < 1 || month > 12 || day < 1 || day > days[month - 1]) return null;
  if (column.matrixType === "date") return match[4] ? null : text;
  if (!match[4] || Number(match[4]) > 23 || Number(match[5]) > 59 || Number(match[6] || 0) > 59) return null;
  return match[1] + "-" + match[2] + "-" + match[3] + " " + match[4] + ":" + match[5] + ":" + (match[6] || "00") + "." + (match[7] || "").padEnd(9, "0");
}

function orderedPoint(value, column) {
  return column.matrixType === "number"
    ? (isStrictFiniteDecimal(value) ? String(value).trim() : null)
    : temporalPoint(value, column);
}

function comparePoints(left, right, column) {
  if (column.matrixType === "number") return compareDecimals(left, right);
  return left === right ? 0 : left < right ? -1 : 1;
}

function validComparison(cell, column) {
  if (!cell || cell.comparisons || isWildcardCell(cell) || !columnOperatorCodes(column).includes(cell.operatorCode)) return false;
  const value = String(cell.value ?? "");
  if (!value.trim()) return false;
  if (isOrderedColumn(column)) {
    const values = cell.operatorCode === "BETWEEN" ? rangeParts(value) : [value];
    if (values.length !== (cell.operatorCode === "BETWEEN" ? 2 : 1)) return false;
    const points = values.map((part) => orderedPoint(part, column));
    if (points.some((point) => point === null)) return false;
    return points.length === 1 || column.matrixType === "time" || comparePoints(points[0], points[1], column) <= 0;
  }
  if (column.matrixType === "option" || column.matrixType === "boolean") {
    const values = splitCellValues(value);
    const validOptions = column.remoteOptions
      ? values.every((item) => item !== MATRIX_WILDCARD_VALUE && !item.includes(",") && !item.includes("，"))
      : values.every((item) => activeOption(column, item));
    return values.length > 0
      && (cell.operatorCode !== "EQ" || values.length === 1)
      && validOptions;
  }
  // A comma has list semantics in the engine, so it cannot be a scalar text value.
  return cell.operatorCode === "EQ" && !value.includes(",") && !value.includes("，")
    && (!column.maxLength || value.length <= column.maxLength);
}

export function isMatrixCompatibleRule(rule, columns = []) {
  if (!rule || !MATRIX_RULE_TYPES.has(normalized(rule.ruleType))) return false;
  if (rule.matrixDetailUnavailable === true || !Array.isArray(rule.conditions)) return false;
  if (normalized(rule.pricingMode || "TYPED") !== "TYPED") return false;
  if (normalized(rule.conditionLogic || "AND") !== "AND") return false;
  const available = columnMap(columns);
  const used = new Set();
  return normalizedConditions(rule).every((condition) => {
    if (!condition.variableCode || condition.groupNo !== 1 || !available.has(condition.variableCode)) return false;
    // Inactive conditions are deliberately protected. Displaying them as active
    // dimensions would misrepresent what the inherited engine actually matches.
    if (condition.status !== undefined && condition.status !== null && String(condition.status) !== "0") return false;
    const column = available.get(condition.variableCode);
    if (used.has(condition.variableCode) && !isOrderedColumn(column)) return false;
    used.add(condition.variableCode);
    return validComparison(normalizeMatrixCell(condition), column);
  });
}

export function createEmptyMatrixRow(columns = [], seed = {}) {
  const cells = {};
  const seedCells = seed.cells || {};
  (Array.isArray(columns) ? columns : []).forEach((column) => {
    if (column?.variableCode) {
      cells[column.variableCode] = normalizeMatrixCell(seedCells[column.variableCode] ?? MATRIX_WILDCARD_VALUE);
    }
  });
  return {
    ...clone(seed),
    ruleId: seed.ruleId,
    ruleCode: seed.ruleCode || "",
    ruleName: seed.ruleName || "",
    ruleType: MATRIX_RULE_TYPES.has(normalized(seed.ruleType)) ? normalized(seed.ruleType) : "FIXED_RATE",
    pricingMode: seed.pricingMode || "TYPED",
    priority: Number(seed.priority ?? 100),
    sortNo: Number(seed.sortNo ?? 10),
    status: seed.status ?? "0",
    quantityVariableCode: seed.quantityVariableCode || "",
    rateValue: seed.rateValue ?? seed.pricingConfig?.rateValue,
    amountValue: seed.amountValue ?? seed.pricingConfig?.amountValue,
    cells,
  };
}

export function ruleToMatrixRow(rule, columns = []) {
  if (!isMatrixCompatibleRule(rule, columns)) return null;
  const row = createEmptyMatrixRow(columns, {
    ...clone(rule),
    priority: Number(rule.priority ?? 0),
    sortNo: Number(rule.sortNo ?? 9999),
    rateValue: rule.pricingConfig?.rateValue ?? rule.pricingConfig?.unitPrice,
    amountValue: rule.pricingConfig?.amountValue ?? rule.pricingConfig?.amount,
    sourceRule: clone(rule),
  });
  const grouped = new Map();
  normalizedConditions(rule).forEach((condition, sourceIndex) => {
    const cells = grouped.get(condition.variableCode) || [];
    cells.push({ operatorCode: condition.operatorCode, value: String(condition.compareValue), _sourceIndex: sourceIndex });
    grouped.set(condition.variableCode, cells);
  });
  grouped.forEach((comparisons, code) => {
    if (comparisons.length === 1) {
      const { _sourceIndex, ...cell } = comparisons[0];
      row.cells[code] = cell;
    } else row.cells[code] = { comparisons };
  });
  return row;
}

export function matrixRowToRulePayload(row, columns = [], context = {}) {
  const source = row?.sourceRule || {};
  const payload = { ...clone(source), ...clone(row), ...clone(context) };
  ["cells", "sourceRule", "rateValue", "amountValue"].forEach((key) => delete payload[key]);
  payload.ruleId = row?.ruleId ?? source.ruleId;
  payload.ruleType = normalized(row?.ruleType || source.ruleType);
  if (!MATRIX_RULE_TYPES.has(payload.ruleType)) throw new Error("动态矩阵只支持按要素匹配单价×数量；直接计算费用请在“金额公式”中配置");
  payload.amountFormulaCode = "";
  payload.pricingMode = "TYPED";
  payload.conditionLogic = "AND";
  payload.priority = Number(row?.priority ?? source.priority ?? 100);
  payload.sortNo = Number(row?.sortNo ?? source.sortNo ?? 10);
  payload.status = row?.status ?? source.status ?? "0";
  payload.pricingConfig = { ...(clone(source.pricingConfig) || {}), ...(clone(row?.pricingConfig) || {}) };
  const priceKey = "rateValue";
  // 清空输入必须交给必填校验，不能回退为来源规则中的旧价格。
  if (Object.prototype.hasOwnProperty.call(row || {}, priceKey)) payload.pricingConfig[priceKey] = row[priceKey];

  const sourceConditions = Array.isArray(source.conditions) ? source.conditions : [];
  const sourceByCode = new Map();
  sourceConditions.forEach((condition, index) => {
    const code = String(condition.variableCode || "").trim();
    const list = sourceByCode.get(code) || [];
    list.push({ condition, index });
    sourceByCode.set(code, list);
  });
  let nextSortNo = Math.max(0, ...sourceConditions.map((condition) => Number(condition.sortNo || 0)));
  const conditions = [];
  (Array.isArray(columns) ? columns : []).forEach((column) => {
    const value = row?.cells?.[column.variableCode];
    if (isWildcardCell(value)) return;
    matrixCellComparisons(value).forEach((cell, index) => {
      const originalEntry = cell._sourceIndex === undefined
        ? sourceByCode.get(column.variableCode)?.[index]
        : cell._sourceIndex >= 0 && sourceConditions[cell._sourceIndex]?.variableCode === column.variableCode
          ? { condition: sourceConditions[cell._sourceIndex], index: cell._sourceIndex }
          : undefined;
      const original = originalEntry?.condition;
      const normalizedOriginal = original ? normalizeMatrixCell(original) : null;
      const unchanged = normalizedOriginal?.operatorCode === cell.operatorCode && normalizedOriginal?.value === cell.value;
      const sceneId = context.sceneId ?? row?.sceneId ?? source.sceneId;
      const condition = unchanged ? {
        ...clone(original),
        ...(sceneId !== undefined ? { sceneId } : {}),
      } : {
        ...clone(original || {}),
        ...(sceneId !== undefined ? { sceneId } : {}),
        groupNo: original?.groupNo ?? 1,
        sortNo: original?.sortNo ?? ++nextSortNo,
        variableCode: column.variableCode,
        displayName: original?.displayName ?? column.variableName,
        operatorCode: unchanged ? original.operatorCode : cell.operatorCode,
        compareValue: unchanged ? original.compareValue : cell.value,
        status: original?.status ?? "0",
      };
      conditions.push({ condition, originalIndex: originalEntry?.index ?? Infinity });
    });
  });
  // Preserve the source array order and every untouched condition field. New
  // comparisons are appended; source IDs/status/audit fields survive a rate edit.
  payload.conditions = conditions.sort((a, b) => a.originalIndex - b.originalIndex).map((item) => item.condition);
  return payload;
}

function interval(lower = null, lowerInclusive = false, upper = null, upperInclusive = false) {
  return { lower, lowerInclusive, upper, upperInclusive };
}

function comparisonIntervals(cell, column) {
  if (isWildcardCell(cell)) return [interval()];
  if (!validComparison(cell, column)) return null;
  if (cell.operatorCode === "BETWEEN") {
    const [start, end] = rangeParts(cell.value).map((value) => orderedPoint(value, column));
    if (column.matrixType === "time" && comparePoints(start, end, column) > 0) {
      return [interval(start, true), interval(null, false, end, true)];
    }
    return [interval(start, true, end, true)];
  }
  const point = orderedPoint(cell.value, column);
  switch (cell.operatorCode) {
    case "EQ": return [interval(point, true, point, true)];
    case "GT": return [interval(point, false)];
    case "GE": return [interval(point, true)];
    case "LT": return [interval(null, false, point, false)];
    case "LE": return [interval(null, false, point, true)];
    default: return null;
  }
}

function intersectIntervals(left, right, column) {
  let lower = left.lower;
  let lowerInclusive = left.lowerInclusive;
  if (lower === null || (right.lower !== null && comparePoints(right.lower, lower, column) > 0)) {
    lower = right.lower;
    lowerInclusive = right.lowerInclusive;
  } else if (lower !== null && right.lower !== null && comparePoints(lower, right.lower, column) === 0) {
    lowerInclusive = lowerInclusive && right.lowerInclusive;
  }
  let upper = left.upper;
  let upperInclusive = left.upperInclusive;
  if (upper === null || (right.upper !== null && comparePoints(right.upper, upper, column) < 0)) {
    upper = right.upper;
    upperInclusive = right.upperInclusive;
  } else if (upper !== null && right.upper !== null && comparePoints(upper, right.upper, column) === 0) {
    upperInclusive = upperInclusive && right.upperInclusive;
  }
  if (lower !== null && upper !== null) {
    const comparison = comparePoints(lower, upper, column);
    if (comparison > 0 || (comparison === 0 && !(lowerInclusive && upperInclusive))) return null;
  }
  return interval(lower, lowerInclusive, upper, upperInclusive);
}

function orderedCellIntervals(value, column) {
  let result = [interval()];
  for (const cell of matrixCellComparisons(value)) {
    const ranges = comparisonIntervals(cell, column);
    if (!ranges) return null;
    result = result.flatMap((left) => ranges.map((right) => intersectIntervals(left, right, column)).filter(Boolean));
  }
  return result;
}

function cellsOverlap(left, right, column) {
  const leftValue = left?.cells?.[column.variableCode];
  const rightValue = right?.cells?.[column.variableCode];
  if (isWildcardCell(leftValue) || isWildcardCell(rightValue)) return true;
  if (isOrderedColumn(column)) {
    const leftIntervals = orderedCellIntervals(leftValue, column);
    const rightIntervals = orderedCellIntervals(rightValue, column);
    if (!leftIntervals || !rightIntervals) return true;
    return leftIntervals.some((a) => rightIntervals.some((b) => intersectIntervals(a, b, column)));
  }
  const a = normalizeMatrixCell(leftValue);
  const b = normalizeMatrixCell(rightValue);
  if (["option", "boolean"].includes(column.matrixType)) {
    if (![a.operatorCode, b.operatorCode].every((operator) => ["EQ", "IN"].includes(operator))) return true;
    const rightSet = new Set(splitCellValues(b.value));
    return splitCellValues(a.value).some((value) => rightSet.has(value));
  }
  return a.operatorCode !== "EQ" || b.operatorCode !== "EQ" || a.value === b.value;
}

function cellSignature(value) {
  if (isWildcardCell(value)) return MATRIX_WILDCARD_VALUE;
  return matrixCellComparisons(value).map((cell) => ["EQ", "IN"].includes(cell.operatorCode)
    ? "SET:" + splitCellValues(cell.value).sort().join(",")
    : cell.operatorCode + ":" + (["CONTAINS_ANY", "CONTAINS_ALL"].includes(cell.operatorCode)
      ? splitCellValues(cell.value).sort().join(",") : cell.value)).sort().join("&");
}

export function compareMatrixExecutionOrder(left, right) {
  return Number(right?.priority ?? 0) - Number(left?.priority ?? 0)
    || Number(left?.sortNo ?? 9999) - Number(right?.sortNo ?? 9999)
    || Number(left?.ruleId ?? Number.MAX_SAFE_INTEGER) - Number(right?.ruleId ?? Number.MAX_SAFE_INTEGER);
}

export function validateMatrixRows(rows = [], columns = []) {
  const errors = [];
  const warnings = [];
  const rowList = Array.isArray(rows) ? rows : [];
  const columnList = Array.isArray(columns) ? columns : [];
  rowList.forEach((row, index) => {
    if (!MATRIX_RULE_TYPES.has(normalized(row?.ruleType))) {
      errors.push({ code: "UNSUPPORTED_MATRIX_RULE_TYPE", rowIndexes: [index], message: "第 " + (index + 1) + " 行不是动态矩阵支持的计价方式，请在“金额公式”中直接配置公式计费。" });
      return;
    }
    const price = row?.rateValue;
    const priceNumber = typeof price === "number" ? price : Number(String(price ?? "").trim());
    if (!row?.pricingConfig?.rateVariableCode && row?.sourceRule && (price === undefined || price === null || String(price).trim() === "" || !Number.isFinite(priceNumber))) {
      errors.push({ code: "INVALID_PRICE", rowIndexes: [index], message: "第 " + (index + 1) + " 行必须填写有效的计费金额或单价。" });
    }
    for (const field of ["priority", "sortNo"]) {
      if (!Number.isInteger(Number(row[field] ?? (field === "priority" ? 100 : 10)))) {
        errors.push({ code: "INVALID_ORDER", rowIndexes: [index], message: "第 " + (index + 1) + " 行的优先级和同级顺序必须为整数。" });
      }
    }
    columnList.forEach((column) => {
      const value = row?.cells?.[column.variableCode];
      if (isWildcardCell(value)) return;
      const comparisons = matrixCellComparisons(value);
      const pushError = (code, detail) => errors.push({
        code, rowIndexes: [index], variableCode: column.variableCode,
        message: "第 " + (index + 1) + " 行的" + (column.variableName || column.variableCode) + detail,
      });
      if (!comparisons.length || comparisons.some((cell) => !String(cell.value ?? "").trim())) {
        pushError("MISSING_CELL", "必须填写条件值或显式选择不限。");
        return;
      }
      if (comparisons.length > 1 && !isOrderedColumn(column)) {
        pushError("INVALID_OPERATOR", "的多个条件请在兼容规则中维护。");
        return;
      }
      for (const cell of comparisons) {
        if (!columnOperatorCodes(column).includes(cell.operatorCode)) {
          pushError("INVALID_OPERATOR", "不支持“" + cell.operatorCode + "”操作符。");
        } else if (!validComparison(cell, column)) {
          if (column.matrixType === "number") pushError("INVALID_NUMBER", "必须填写有效十进制数；区间起点不能大于终点。");
          else if (["date", "datetime", "time"].includes(column.matrixType)) pushError("INVALID_TEMPORAL", "必须填写有效日期/时间及完整区间；只有每日时刻允许跨午夜。");
          else if (["option", "boolean"].includes(column.matrixType)) pushError("STALE_OPTION", column.remoteOptions ? "请重新检索并选择有效的主数据编码，或改为不限。" : "选项已失效，请重新选择或改为不限。");
          else if (column.maxLength && String(cell.value).length > column.maxLength) pushError("TEXT_TOO_LONG", "不能超过 " + column.maxLength + " 个字符。");
          else pushError("INVALID_TEXT", "必须填写单个文本值，不能包含分隔逗号。");
        }
      }
      if (isOrderedColumn(column) && orderedCellIntervals(value, column)?.length === 0) {
        pushError("EMPTY_INTERVAL", "的多个条件相互矛盾，没有可命中的值。");
      }
    });
  });
  for (let leftIndex = 0; leftIndex < rowList.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < rowList.length; rightIndex += 1) {
      const left = rowList[leftIndex];
      const right = rowList[rightIndex];
      if (String(left.status ?? "0") !== "0" || String(right.status ?? "0") !== "0") continue;
      if (!columnList.every((column) => cellsOverlap(left, right, column))) continue;
      const rowIndexes = [leftIndex, rightIndex];
      const same = columnList.every((column) => cellSignature(left?.cells?.[column.variableCode]) === cellSignature(right?.cells?.[column.variableCode]));
      // IDs are a technical fallback in the engine, not a user-maintained
      // business precedence. Overlaps need explicit priority/order values.
      const equalOrder = Number(left.priority ?? 0) === Number(right.priority ?? 0)
        && Number(left.sortNo ?? 9999) === Number(right.sortNo ?? 9999);
      if (same) {
        errors.push({ code: "DUPLICATE", rowIndexes, message: "第 " + (leftIndex + 1) + " 行与第 " + (rightIndex + 1) + " 行条件完全重复。" });
      } else if (equalOrder) {
        errors.push({ code: "OVERLAP", rowIndexes, message: "第 " + (leftIndex + 1) + " 行与第 " + (rightIndex + 1) + " 行条件重叠且执行顺序相同，请调整先后顺序。" });
      } else {
        const firstIndex = compareMatrixExecutionOrder(left, right) < 0 ? leftIndex : rightIndex;
        warnings.push({ code: "PRIORITY_OVERRIDE", rowIndexes, message: "第 " + (leftIndex + 1) + " 行与第 " + (rightIndex + 1) + " 行条件重叠；按优先级从高到低、同级顺序从小到大执行，第 " + (firstIndex + 1) + " 行先匹配。" });
      }
    }
  }
  return { valid: errors.length === 0, errors, warnings };
}
