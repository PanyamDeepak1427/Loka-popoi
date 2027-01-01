export interface SecurityFinding {
  severity: 'high' | 'medium';
  rule: string;
  message: string;
}

export interface SecurityScanResult {
  safe: boolean;
  findings: SecurityFinding[];
  sanitizedContent: string;
}

const SECRET_PATTERNS: { rule: string; regex: RegExp; message: string }[] = [
  {
    rule: 'secret_openai_key',
    regex: /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/g,
    message: 'Potential OpenAI/OpenRouter API key detected in generated output.',
  },
  {
    rule: 'secret_google_key',
    regex: /\bAIza[A-Za-z0-9_-]{25,}\b/g,
    message: 'Potential Google API key detected in generated output.',
  },
  {
    rule: 'secret_nvidia_key',
    regex: /\bnvapi-[A-Za-z0-9_-]{20,}\b/g,
    message: 'Potential NVIDIA NIM API key detected in generated output.',
  },
  {
    rule: 'secret_github_token',
    regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g,
    message: 'Potential GitHub token detected in generated output.',
  },
  {
    rule: 'secret_aws_key',
    regex: /\bAKIA[0-9A-Z]{16}\b/g,
    message: 'Potential AWS Access Key ID detected in generated output.',
  },
  {
    rule: 'secret_private_key',
    regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g,
    message: 'Private key block detected in generated output.',
  },
];

const CODE_RISK_PATTERNS: { rule: string; regex: RegExp; message: string }[] = [
  {
    rule: 'unsafe_eval',
    regex: /\b(?:eval|new\s+Function)\s*\(/,
    message: 'Avoid dynamic code execution via eval() or new Function().',
  },
  {
    rule: 'unsafe_inner_html',
    regex: /\.innerHTML\s*=\s*(?!['"`]\s*['"`])/,
    message: 'Direct innerHTML assignment detected; prefer textContent or sanitized rendering.',
  },
  {
    rule: 'unsafe_exec_interpolation',
    regex: /\bexec(?:Sync)?\s*\(\s*`[^`]*\$\{/,
    message: 'Shell command string interpolation detected; use parameterized execFile/spawn instead.',
  },
];

export function redactLeakedSecrets(content: string): string {
  let out = content || '';
  for (const p of SECRET_PATTERNS) {
    out = out.replace(p.regex, '***REDACTED_BY_SECURITY_GUARD***');
  }
  return out;
}

export function scanGeneratedOutput(
  content: string,
  context: 'html' | 'code'
): SecurityScanResult {
  const findings: SecurityFinding[] = [];
  const raw = content || '';

  for (const p of SECRET_PATTERNS) {
    p.regex.lastIndex = 0;
    if (p.regex.test(raw)) {
      findings.push({
        severity: 'high',
        rule: p.rule,
        message: p.message,
      });
    }
  }

  if (context === 'code') {
    for (const p of CODE_RISK_PATTERNS) {
      if (p.regex.test(raw)) {
        findings.push({
          severity: 'medium',
          rule: p.rule,
          message: p.message,
        });
      }
    }
  }

  const sanitizedContent = redactLeakedSecrets(raw);
  return {
    safe: findings.every((f) => f.severity !== 'high'),
    findings,
    sanitizedContent,
  };
}
