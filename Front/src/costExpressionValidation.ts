export interface CostExpressionIssue {
  message: string;
  start: number;
  end: number;
}

export interface CostExpressionValidation {
  valid: boolean;
  issues: CostExpressionIssue[];
  namespaces: string[];
  variableRefs: string[];
  feeRefs: string[];
}

const DEFAULT_NAMESPACE_SCOPE = "V,C,I,F,T";
const KNOWN_NAMESPACES = new Set(["V", "I", "C", "F", "T"]);
const PLACEHOLDER_TOKENS = ["if(, , )", "between(, , )", "round(, 2)", "coalesce(, )", "max(, )", "min(, )"];

export function validateCostExpression(options: {
  expression?: unknown;
  namespaceScope?: unknown;
  variableCodes?: Array<string | undefined | null>;
  feeCodes?: Array<string | undefined | null>;
  validateVariableRefs?: boolean;
  validateFeeRefs?: boolean;
} = {}): CostExpressionValidation {
  const expression = String(options.expression || "").trim();
  const issues: CostExpressionIssue[] = [];
  const issueKeys = new Set<string>();
  const namespaces = new Set<string>();
  const variableRefs = new Set<string>();
  const feeRefs = new Set<string>();
  const allowedNamespaces = new Set(String(options.namespaceScope || DEFAULT_NAMESPACE_SCOPE)
    .split(/[,\s，]+/).map((item) => item.trim().toUpperCase()).filter(Boolean));
  const variableCodes = new Set((options.variableCodes || []).filter(Boolean));
  const feeCodes = new Set((options.feeCodes || []).filter(Boolean));
  const inString = new Array<boolean>(expression.length).fill(false);
  const bracketStack: number[] = [];
  let quote: "'" | '"' | "`" | undefined;
  let quoteStart = -1;
  let escaped = false;

  const addIssue = (message: string, start: number, end = start + 1): void => {
    const key = `${message}\u0000${start}`;
    if (!message || issueKeys.has(key)) return;
    issueKeys.add(key);
    issues.push({ message, start: Math.max(0, start), end: Math.max(start + 1, end) });
  };

  for (let index = 0; index < expression.length; index += 1) {
    const character = expression[index];
    if (quote) {
      inString[index] = true;
      if (escaped) {
        escaped = false;
        continue;
      }
      if (character === "\\") {
        escaped = true;
        continue;
      }
      if (character === quote) quote = undefined;
      continue;
    }
    if (character === "'" || character === '"' || character === "`") {
      quote = character;
      quoteStart = index;
      inString[index] = true;
      continue;
    }
    if (character === "(") bracketStack.push(index);
    else if (character === ")") {
      if (bracketStack.length) bracketStack.pop();
      else addIssue("存在未配对的右括号，请检查表达式括号闭合。", index);
    }
  }

  if (quote) addIssue("存在未闭合的字符串引号，请检查字符串常量。", quoteStart);
  if (bracketStack.length) addIssue("存在未闭合的左括号，请检查表达式括号闭合。", bracketStack[0]);

  PLACEHOLDER_TOKENS.forEach((token) => {
    let start = expression.indexOf(token);
    while (start >= 0) {
      if (!inString[start]) addIssue(`检测到未补全的函数占位符 ${token}，请先补齐参数。`, start, start + token.length);
      start = expression.indexOf(token, start + token.length);
    }
  });

  const incompleteNamespacePattern = /\b([VICFT])\.(?![A-Za-z_])/g;
  let match = incompleteNamespacePattern.exec(expression);
  while (match) {
    const start = match.index;
    if (!inString[start]) addIssue(`检测到未补全的命名空间引用 ${match[1]}., 请补齐字段编码。`, start, start + match[0].length);
    match = incompleteNamespacePattern.exec(expression);
  }

  const referencePattern = /\b([A-Za-z])\.([A-Za-z_][A-Za-z0-9_]*)/g;
  match = referencePattern.exec(expression);
  while (match) {
    const start = match.index;
    if (inString[start]) {
      match = referencePattern.exec(expression);
      continue;
    }
    const originalNamespace = match[1];
    const namespace = originalNamespace.toUpperCase();
    const identifier = match[2];
    const end = start + match[0].length;

    if (KNOWN_NAMESPACES.has(namespace)) {
      namespaces.add(namespace);
      if (originalNamespace !== namespace) addIssue(`命名空间 ${originalNamespace}. 请统一使用大写 ${namespace}.`, start, start + 1);
      if (!allowedNamespaces.has(namespace)) addIssue(`表达式使用了未纳入命名空间范围的 ${namespace}. 引用。`, start, end);
      if (namespace === "V") {
        variableRefs.add(identifier);
        if (options.validateVariableRefs && !variableCodes.has(identifier)) {
          addIssue(`变量引用 V.${identifier} 在当前场景下不存在，请先维护变量或切换场景。`, start, end);
        }
      }
      if (namespace === "F") {
        feeRefs.add(identifier);
        if (options.validateFeeRefs && !feeCodes.has(identifier)) {
          addIssue(`上下文费用引用 F.${identifier} 在当前场景下不存在，请先维护费用或切换场景。`, start, end);
        }
      }
    } else if (originalNamespace === originalNamespace.toUpperCase()) {
      addIssue(`暂不支持命名空间 ${originalNamespace}.，请改用 V/I/C/F/T 之一。`, start, end);
    }
    match = referencePattern.exec(expression);
  }

  return { valid: issues.length === 0, issues, namespaces: [...namespaces], variableRefs: [...variableRefs], feeRefs: [...feeRefs] };
}
