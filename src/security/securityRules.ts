import { RiskLevel } from './types';

export interface SecurityRule {
  id: string;
  name: string;
  severity: RiskLevel;
  description: string;
  pattern?: RegExp;
  commandVerbs?: string[];
}

/**
 * Statement-level command verbs that are strictly forbidden in read-only analytics mode.
 * Note: Scalar functions like REPLACE(str, from, to) are distinguished from command verbs like REPLACE INTO.
 */
export const DESTRUCTIVE_COMMAND_VERBS = [
  'INSERT',
  'UPDATE',
  'DELETE',
  'DROP',
  'ALTER',
  'TRUNCATE',
  'CREATE',
  'MERGE',
  'ATTACH',
  'DETACH',
  'PRAGMA',
  'VACUUM',
  'REINDEX',
  'EXEC',
  'EXECUTE',
  'GRANT',
  'REVOKE',
  'BEGIN',
  'COMMIT',
  'ROLLBACK',
  'SAVEPOINT',
];

/**
 * Dangerous scalar functions in SQLite that must be blocked even inside SELECT statements.
 */
export const FORBIDDEN_SCALAR_FUNCTIONS = [
  'LOAD_EXTENSION',
  'EVAL',
  'READFILE',
  'WRITEFILE',
  'EDIT',
];

export const SECURITY_RULES: SecurityRule[] = [
  {
    id: 'SEC-001',
    name: 'Data Mutation Blocked',
    severity: 'CRITICAL',
    description: 'Data modification statements (INSERT, UPDATE, DELETE, MERGE, REPLACE INTO) are strictly prohibited in read-only analytics mode.',
    commandVerbs: ['INSERT', 'UPDATE', 'DELETE', 'MERGE'],
  },
  {
    id: 'SEC-002',
    name: 'Schema Mutation Blocked',
    severity: 'CRITICAL',
    description: 'DDL operations (DROP, ALTER, TRUNCATE, CREATE, RENAME) are forbidden to prevent schema destruction or tampering.',
    commandVerbs: ['DROP', 'ALTER', 'TRUNCATE', 'CREATE', 'REINDEX'],
  },
  {
    id: 'SEC-003',
    name: 'Administrative / Pragma Commands Blocked',
    severity: 'CRITICAL',
    description: 'System-level SQLite commands (PRAGMA, ATTACH, DETACH, VACUUM, EXEC, LOAD_EXTENSION) are blocked to prevent sandbox escapes.',
    commandVerbs: ['PRAGMA', 'ATTACH', 'DETACH', 'VACUUM', 'EXEC', 'EXECUTE', 'GRANT', 'REVOKE'],
  },
  {
    id: 'SEC-004',
    name: 'Stacked Query Execution Blocked',
    severity: 'CRITICAL',
    description: 'Multiple SQL statements separated by semicolons are strictly rejected to prevent SQL injection chaining.',
  },
  {
    id: 'SEC-005',
    name: 'Transaction / Session Control Blocked',
    severity: 'CRITICAL',
    description: 'Manual transaction controls (BEGIN, COMMIT, ROLLBACK, SAVEPOINT) are disallowed.',
    commandVerbs: ['BEGIN', 'COMMIT', 'ROLLBACK', 'SAVEPOINT'],
  },
  {
    id: 'SEC-006',
    name: 'Sandbox Escape / Dangerous Function Blocked',
    severity: 'CRITICAL',
    description: 'Dangerous SQLite scalar extensions (LOAD_EXTENSION, EVAL, READFILE, WRITEFILE) are forbidden.',
  },
  {
    id: 'SEC-007',
    name: 'Invalid Query Root Statement',
    severity: 'CRITICAL',
    description: 'Queries must be read-only query statements starting with SELECT or WITH (CTE).',
  },
];
