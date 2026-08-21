import {
  DESTRUCTIVE_COMMAND_VERBS,
  FORBIDDEN_SCALAR_FUNCTIONS,
  SECURITY_RULES,
} from './securityRules';
import { RiskLevel, SecurityDiagnostics, SecurityReport, SecurityRuleViolation } from './types';

export const ENABLE_SQL_SECURITY = false;

export type TokenType =
  | 'KEYWORD'
  | 'IDENTIFIER'
  | 'QUOTED_IDENTIFIER'
  | 'STRING_LITERAL'
  | 'NUMBER_LITERAL'
  | 'OPERATOR'
  | 'PUNCTUATION';

export interface SQLToken {
  type: TokenType;
  value: string;
  upper: string;
  startIndex: number;
  endIndex: number;
}

const SAFE_KEYWORDS = new Set([
  'SELECT',
  'WITH',
  'FROM',
  'WHERE',
  'GROUP',
  'BY',
  'HAVING',
  'ORDER',
  'LIMIT',
  'OFFSET',
  'JOIN',
  'LEFT',
  'RIGHT',
  'INNER',
  'OUTER',
  'CROSS',
  'NATURAL',
  'ON',
  'USING',
  'AS',
  'AND',
  'OR',
  'NOT',
  'IN',
  'IS',
  'NULL',
  'LIKE',
  'GLOB',
  'BETWEEN',
  'CASE',
  'WHEN',
  'THEN',
  'ELSE',
  'END',
  'UNION',
  'ALL',
  'DISTINCT',
  'ASC',
  'DESC',
  'NULLS',
  'FIRST',
  'LAST',
  'OVER',
  'PARTITION',
  'CAST',
  'COLLATE',
  'EXPLAIN',
  'QUERY',
  'PLAN',
  'EXISTS',
  'INTERSECT',
  'EXCEPT',
]);

const SAFE_FUNCTIONS = new Set([
  'SUM',
  'AVG',
  'COUNT',
  'MIN',
  'MAX',
  'TOTAL',
  'ROUND',
  'ABS',
  'CEIL',
  'FLOOR',
  'POWER',
  'SQRT',
  'LOG',
  'EXP',
  'NULLIF',
  'IFNULL',
  'COALESCE',
  'IIF',
  'STRFTIME',
  'DATE',
  'TIME',
  'DATETIME',
  'JULIANDAY',
  'UNIXEPOCH',
  'LENGTH',
  'LOWER',
  'UPPER',
  'TRIM',
  'LTRIM',
  'RTRIM',
  'SUBSTR',
  'SUBSTRING',
  'REPLACE', // Safe scalar string replace when followed by (
  'INSTR',
  'PRINTF',
  'FORMAT',
  'HEX',
  'UNHEX',
  'CHAR',
  'UNICODE',
  'QUOTE',
  'ROW_NUMBER',
  'RANK',
  'DENSE_RANK',
  'NTILE',
  'LAG',
  'LEAD',
  'FIRST_VALUE',
  'LAST_VALUE',
  'NTH_VALUE',
  'TYPEOF',
]);

/**
 * Tokenizes SQL query into a stream of typed tokens.
 * Quoted identifiers ("...", `...`, [...]) and string literals ('...') are completely isolated
 * so their contents are never misclassified as SQL keywords or statements.
 */
export function tokenizeSQL(sql: string): { tokens: SQLToken[]; rawWithoutStrings: string } {
  const tokens: SQLToken[] = [];
  let rawWithoutStrings = '';

  let i = 0;
  const len = sql.length;

  while (i < len) {
    const char = sql[i];
    const nextChar = i + 1 < len ? sql[i + 1] : '';

    // 1. Skip Whitespace
    if (/\s/.test(char)) {
      rawWithoutStrings += char;
      i++;
      continue;
    }

    // 2. Skip Line Comments (-- ...)
    if (char === '-' && nextChar === '-') {
      let commentEnd = sql.indexOf('\n', i);
      if (commentEnd === -1) commentEnd = len;
      rawWithoutStrings += ' '.repeat(commentEnd - i);
      i = commentEnd;
      continue;
    }

    // 3. Skip Block Comments (/* ... */)
    if (char === '/' && nextChar === '*') {
      let commentEnd = sql.indexOf('*/', i + 2);
      if (commentEnd === -1) {
        commentEnd = len;
      } else {
        commentEnd += 2;
      }
      rawWithoutStrings += ' '.repeat(commentEnd - i);
      i = commentEnd;
      continue;
    }

    // 4. String Literals ('...')
    if (char === "'") {
      const start = i;
      i++;
      let strVal = '';
      while (i < len) {
        if (sql[i] === "'") {
          if (i + 1 < len && sql[i + 1] === "'") {
            // Escaped single quote ''
            strVal += "'";
            i += 2;
            continue;
          }
          i++; // Close quote
          break;
        }
        if (sql[i] === '\\' && i + 1 < len) {
          // Escaped char
          strVal += sql[i + 1];
          i += 2;
          continue;
        }
        strVal += sql[i];
        i++;
      }
      tokens.push({
        type: 'STRING_LITERAL',
        value: strVal,
        upper: strVal.toUpperCase(),
        startIndex: start,
        endIndex: i,
      });
      rawWithoutStrings += " '' ";
      continue;
    }

    // 5. Quoted Identifiers ("...", `...`, [...])
    if (char === '"' || char === '`' || char === '[') {
      const closeChar = char === '[' ? ']' : char;
      const start = i;
      i++;
      let identVal = '';
      while (i < len) {
        if (sql[i] === closeChar) {
          if (i + 1 < len && sql[i + 1] === closeChar) {
            identVal += closeChar;
            i += 2;
            continue;
          }
          i++; // Close quote
          break;
        }
        if (sql[i] === '\\' && i + 1 < len) {
          identVal += sql[i + 1];
          i += 2;
          continue;
        }
        identVal += sql[i];
        i++;
      }
      tokens.push({
        type: 'QUOTED_IDENTIFIER',
        value: identVal,
        upper: identVal.toUpperCase(),
        startIndex: start,
        endIndex: i,
      });
      rawWithoutStrings += ' "" ';
      continue;
    }

    // 6. Numbers (e.g. 100, 1.0, 0.5, 1e5)
    if (/\d/.test(char) || (char === '.' && /\d/.test(nextChar))) {
      const start = i;
      let numVal = '';
      while (i < len && /[\d.eE+\-]/.test(sql[i])) {
        // Only allow + or - if preceded by e or E
        if ((sql[i] === '+' || sql[i] === '-') && !/[eE]/.test(sql[i - 1])) {
          break;
        }
        numVal += sql[i];
        i++;
      }
      tokens.push({
        type: 'NUMBER_LITERAL',
        value: numVal,
        upper: numVal,
        startIndex: start,
        endIndex: i,
      });
      rawWithoutStrings += numVal;
      continue;
    }

    // 7. Punctuation
    if (/[(),;]/.test(char)) {
      tokens.push({
        type: 'PUNCTUATION',
        value: char,
        upper: char,
        startIndex: i,
        endIndex: i + 1,
      });
      rawWithoutStrings += char;
      i++;
      continue;
    }

    // 8. Dot / Member Access (.)
    if (char === '.') {
      tokens.push({
        type: 'PUNCTUATION',
        value: '.',
        upper: '.',
        startIndex: i,
        endIndex: i + 1,
      });
      rawWithoutStrings += '.';
      i++;
      continue;
    }

    // 9. Multi-char Operators (||, <=, >=, <>, !=)
    const twoChars = char + nextChar;
    if (['||', '<=', '>=', '<>', '!='].includes(twoChars)) {
      tokens.push({
        type: 'OPERATOR',
        value: twoChars,
        upper: twoChars,
        startIndex: i,
        endIndex: i + 2,
      });
      rawWithoutStrings += twoChars;
      i += 2;
      continue;
    }

    // 10. Single-char Operators (+, -, *, /, %, =, <, >, &, |, ~, ^)
    if (/[+\-*/%=<>!&|~^]/.test(char)) {
      tokens.push({
        type: 'OPERATOR',
        value: char,
        upper: char,
        startIndex: i,
        endIndex: i + 1,
      });
      rawWithoutStrings += char;
      i++;
      continue;
    }

    // 11. Word (Keyword, Function, or Unquoted Identifier)
    if (/[a-zA-Z_$]/.test(char)) {
      const start = i;
      let word = '';
      while (i < len && /[a-zA-Z0-9_$]/.test(sql[i])) {
        word += sql[i];
        i++;
      }

      const upper = word.toUpperCase();

      // Lookahead: Is this word immediately followed by an opening parenthesis '('?
      let lookaheadIdx = i;
      while (lookaheadIdx < len && /\s/.test(sql[lookaheadIdx])) {
        lookaheadIdx++;
      }
      const isFunctionCall = lookaheadIdx < len && sql[lookaheadIdx] === '(';

      // Lookbehind: Was previous meaningful token a dot '.' (table.column)?
      const prevToken = tokens[tokens.length - 1];
      const isMemberAccess = prevToken && prevToken.type === 'PUNCTUATION' && prevToken.value === '.';

      let tokenType: TokenType = 'IDENTIFIER';

      if (isMemberAccess) {
        // Table member column access: e.g. table.transaction or table.release
        tokenType = 'IDENTIFIER';
      } else if (FORBIDDEN_SCALAR_FUNCTIONS.includes(upper)) {
        tokenType = 'KEYWORD';
      } else if (isFunctionCall) {
        // Function invocation: e.g. ROUND(...), NULLIF(...), REPLACE(str, from, to)
        tokenType = 'IDENTIFIER';
      } else if (DESTRUCTIVE_COMMAND_VERBS.includes(upper)) {
        // Statement destructive command verbs: DROP, DELETE, UPDATE, INSERT, ALTER, TRUNCATE, etc.
        tokenType = 'KEYWORD';
      } else if (SAFE_KEYWORDS.has(upper)) {
        tokenType = 'KEYWORD';
      } else {
        tokenType = 'IDENTIFIER';
      }

      tokens.push({
        type: tokenType,
        value: word,
        upper,
        startIndex: start,
        endIndex: i,
      });
      rawWithoutStrings += word;
      continue;
    }

    // Unrecognized character fallback
    rawWithoutStrings += char;
    i++;
  }

  return { tokens, rawWithoutStrings };
}

/**
 * Validates a SQL statement against strict read-only security rules.
 * Enforces AST safety deterministically without false positives on legitimate functions or identifiers.
 */
export function validateSQL(sql: string): SecurityReport {
  const startTime = performance.now();
  const violations: SecurityRuleViolation[] = [];
  const ruleViolationNames: string[] = [];

  if (!sql || typeof sql !== 'string' || !sql.trim()) {
    return {
      isSafe: false,
      riskLevel: 'CRITICAL',
      blockedReason: 'Empty or invalid SQL query',
      ruleViolations: ['Empty Query'],
      detailedViolations: [
        {
          ruleId: 'SEC-EMPTY',
          ruleName: 'Empty Query',
          severity: 'CRITICAL',
          message: 'The query is empty or contains only whitespace.',
        },
      ],
      astVerified: false,
      diagnostics: {
        sql: '',
        verdict: 'BLOCKED',
        riskLevel: 'CRITICAL',
        detectedTokens: [],
        matchedSecurityRules: ['Empty Query'],
        blockedReason: 'Empty or invalid SQL query',
        validationTimeMs: 0,
      },
    };
  }

  const trimmed = sql.trim();
  const { tokens } = tokenizeSQL(trimmed);

  // 1. Check for Empty Token Stream
  const nonPunctuationTokens = tokens.filter((t) => t.type !== 'PUNCTUATION' || t.value !== ';');
  if (nonPunctuationTokens.length === 0) {
    return {
      isSafe: false,
      riskLevel: 'CRITICAL',
      blockedReason: 'Query contains no executable statements',
      ruleViolations: ['Empty Query'],
      detailedViolations: [
        {
          ruleId: 'SEC-EMPTY',
          ruleName: 'Empty Query',
          severity: 'CRITICAL',
          message: 'The query contains only whitespace or comments.',
        },
      ],
      astVerified: false,
    };
  }

  // 2. Check for Stacked Queries (multiple statements separated by semicolons)
  for (let idx = 0; idx < tokens.length; idx++) {
    const t = tokens[idx];
    if (t.type === 'PUNCTUATION' && t.value === ';') {
      // Check if there are any meaningful non-comment tokens after this semicolon
      const hasSubsequentTokens = tokens.slice(idx + 1).some((subT) => {
        return !(subT.type === 'PUNCTUATION' && subT.value === ';');
      });

      if (hasSubsequentTokens) {
        const stackedRule = SECURITY_RULES.find((r) => r.id === 'SEC-004')!;
        violations.push({
          ruleId: stackedRule.id,
          ruleName: stackedRule.name,
          severity: stackedRule.severity,
          message: 'Stacked queries (multiple statements separated by semicolons) are strictly forbidden.',
          matchedToken: ';',
        });
        if (!ruleViolationNames.includes(stackedRule.name)) {
          ruleViolationNames.push(stackedRule.name);
        }
        break;
      }
    }
  }

  // 3. Check Starting Statement Type (Must begin with SELECT, WITH, or EXPLAIN)
  const firstMeaningfulToken = tokens.find((t) => t.type !== 'PUNCTUATION' || t.value !== ';');
  const allowedStarters = ['SELECT', 'WITH', 'EXPLAIN'];

  if (!firstMeaningfulToken || !allowedStarters.includes(firstMeaningfulToken.upper)) {
    const starterVerb = firstMeaningfulToken?.upper || 'UNKNOWN';

    // Match appropriate destructive rule if command verb
    let matchedRule = SECURITY_RULES.find((r) => r.commandVerbs?.includes(starterVerb));
    if (!matchedRule) {
      matchedRule = SECURITY_RULES.find((r) => r.id === 'SEC-007')!;
    }

    violations.push({
      ruleId: matchedRule.id,
      ruleName: matchedRule.name,
      severity: matchedRule.severity,
      message: `Forbidden statement root: "${starterVerb}". Queries must begin with SELECT or WITH (CTE).`,
      matchedToken: starterVerb,
    });
    if (!ruleViolationNames.includes(matchedRule.name)) {
      ruleViolationNames.push(matchedRule.name);
    }
  }

  // 4. Scan Token Stream for Destructive Commands and Dangerous Extensions
  for (let idx = 0; idx < tokens.length; idx++) {
    const token = tokens[idx];

    // Check for dangerous SQLite scalar functions (LOAD_EXTENSION, EVAL, etc.)
    if (FORBIDDEN_SCALAR_FUNCTIONS.includes(token.upper)) {
      const escapeRule = SECURITY_RULES.find((r) => r.id === 'SEC-006')!;
      violations.push({
        ruleId: escapeRule.id,
        ruleName: escapeRule.name,
        severity: escapeRule.severity,
        message: `Dangerous SQLite scalar function "${token.upper}" is blocked to prevent sandbox escapes.`,
        matchedToken: token.upper,
      });
      if (!ruleViolationNames.includes(escapeRule.name)) {
        ruleViolationNames.push(escapeRule.name);
      }
      continue;
    }

    // Only inspect KEYWORD tokens for destructive command verbs (never quoted identifiers)
    if (token.type === 'KEYWORD') {
      // Handle REPLACE INTO vs REPLACE(...)
      if (token.upper === 'REPLACE') {
        const nextToken = tokens[idx + 1];
        const isFollowedByParen = nextToken && nextToken.type === 'PUNCTUATION' && nextToken.value === '(';
        if (!isFollowedByParen) {
          // It is REPLACE INTO or standalone REPLACE statement
          const mutRule = SECURITY_RULES.find((r) => r.id === 'SEC-001')!;
          violations.push({
            ruleId: mutRule.id,
            ruleName: mutRule.name,
            severity: mutRule.severity,
            message: 'Forbidden operation detected: "REPLACE INTO". Only read-only queries are permitted.',
            matchedToken: 'REPLACE',
          });
          if (!ruleViolationNames.includes(mutRule.name)) {
            ruleViolationNames.push(mutRule.name);
          }
        }
        continue;
      }

      if (DESTRUCTIVE_COMMAND_VERBS.includes(token.upper)) {
        const matchingRule = SECURITY_RULES.find((r) => r.commandVerbs?.includes(token.upper)) || {
          id: 'SEC-FORBIDDEN',
          name: `Forbidden Command: ${token.upper}`,
          severity: 'CRITICAL' as RiskLevel,
          description: `Command "${token.upper}" is blocked in read-only mode.`,
        };

        violations.push({
          ruleId: matchingRule.id,
          ruleName: matchingRule.name,
          severity: matchingRule.severity,
          message: `Forbidden operation detected: "${token.upper}". Only read-only queries are permitted.`,
          matchedToken: token.upper,
        });

        if (!ruleViolationNames.includes(matchingRule.name)) {
          ruleViolationNames.push(matchingRule.name);
        }
      }
    }
  }

  // 5. Calculate Risk Level & Security Verdict
  let riskLevel: RiskLevel = 'SAFE';
  if (violations.some((v) => v.severity === 'CRITICAL')) {
    riskLevel = 'CRITICAL';
  } else if (violations.some((v) => v.severity === 'WARNING')) {
    riskLevel = 'WARNING';
  }

  const isSafe = violations.length === 0;
  const blockedReason = isSafe
    ? undefined
    : violations.map((v) => v.message).join(' | ');

  // Clean trailing semicolon for standardized execution
  let sanitizedSQL = trimmed;
  if (sanitizedSQL.endsWith(';')) {
    sanitizedSQL = sanitizedSQL.slice(0, -1).trim();
  }

  const validationTimeMs = Math.round((performance.now() - startTime) * 100) / 100;

  // Development Diagnostics (Not exposed to end users)
  const diagnostics: SecurityDiagnostics = {
    sql: trimmed,
    verdict: isSafe ? 'SAFE' : 'BLOCKED',
    riskLevel,
    detectedTokens: tokens.map((t) => `${t.type}:${t.value}`),
    matchedSecurityRules: ruleViolationNames,
    blockedReason,
    validationTimeMs,
  };

  if (process.env.NODE_ENV !== 'production' && typeof console !== 'undefined' && console.debug) {
    if (!isSafe) {
      console.debug('[Security AST Diagnostics - BLOCKED]', diagnostics);
    }
  }

  return {
    isSafe,
    riskLevel,
    blockedReason,
    ruleViolations: ruleViolationNames,
    detailedViolations: violations,
    astVerified: isSafe,
    sanitizedSQL,
    diagnostics,
  };
}
