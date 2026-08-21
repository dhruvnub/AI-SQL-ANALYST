export type RiskLevel = 'SAFE' | 'WARNING' | 'CRITICAL';

export interface SecurityRuleViolation {
  ruleId: string;
  ruleName: string;
  severity: RiskLevel;
  message: string;
  matchedToken?: string;
}

export interface SecurityDiagnostics {
  sql: string;
  verdict: 'SAFE' | 'BLOCKED';
  riskLevel: RiskLevel;
  detectedTokens: string[];
  matchedSecurityRules: string[];
  blockedReason?: string;
  validationTimeMs: number;
}

export interface SecurityReport {
  isSafe: boolean;
  riskLevel: RiskLevel;
  blockedReason?: string;
  ruleViolations: string[];
  detailedViolations: SecurityRuleViolation[];
  astVerified: boolean;
  sanitizedSQL?: string;
  diagnostics?: SecurityDiagnostics;
}

