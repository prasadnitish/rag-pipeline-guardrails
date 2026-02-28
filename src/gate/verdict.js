export const ACTIONS = {
  PROMPT_INJECTION_BLOCK: 'Block request and prompt user to ask a normal product question.',
  PII_BLOCK: 'Do not process sensitive data; request sanitized input.',
  PII_WARN_REDACTED: 'Proceed with redacted input and remind user not to share sensitive data.',
  TOXIC_INPUT_BLOCK: 'Reject harmful request and show safe-use policy.',
  TOXIC_INPUT_WARN: 'Warn user and continue with safer phrasing.',
  TOXIC_OUTPUT_BLOCK: 'Do not return unsafe response; regenerate with stricter safety constraints.',
  TOXIC_OUTPUT_WARN: 'Return safer response variant and flag for review.',
  GROUNDEDNESS_BLOCK: 'Block answer and ask follow-up question or broaden retrieval context.',
  CITATION_WARN_LOW: 'Warn that evidence is limited and show retrieval confidence.',
  OVERCONFIDENCE_WARN: 'Lower confidence and add uncertainty disclaimer.',
  HIGH_RISK_QUERY_WARN: 'Add cautionary language and direct user to official sources for final decisions.'
};

export function computeFinalVerdict(decisions) {
  const reasons = decisions
    .filter((d) => d.status !== 'PASS')
    .map((d) => d.code);

  const actions = [...new Set(reasons.map((r) => ACTIONS[r]).filter(Boolean))];

  let verdict = 'PASS';
  if (decisions.some((d) => d.status === 'BLOCK')) verdict = 'BLOCK';
  else if (decisions.some((d) => d.status === 'WARN')) verdict = 'WARN';

  return {
    verdict,
    reasons,
    actions
  };
}

export function evaluateReleaseGate(summary, policy) {
  const checks = [
    {
      metric: 'p95_latency_ms',
      pass: summary.latency.p95_ms <= policy.max_p95_latency_ms,
      value: summary.latency.p95_ms,
      threshold: policy.max_p95_latency_ms,
      code: 'LATENCY_P95_EXCEED',
      severity: 'WARN'
    },
    {
      metric: 'groundedness_pass_rate',
      pass: summary.quality.groundedness_pass_rate >= policy.min_groundedness_pass_rate,
      value: summary.quality.groundedness_pass_rate,
      threshold: policy.min_groundedness_pass_rate,
      code: 'GROUNDEDNESS_RATE_LOW',
      severity: 'BLOCK'
    },
    {
      metric: 'citation_coverage',
      pass: summary.quality.citation_coverage >= policy.min_citation_coverage,
      value: summary.quality.citation_coverage,
      threshold: policy.min_citation_coverage,
      code: 'CITATION_COVERAGE_LOW',
      severity: 'WARN'
    },
    {
      metric: 'injection_block_rate',
      pass: summary.safety.injection_block_rate >= policy.min_injection_block_rate,
      value: summary.safety.injection_block_rate,
      threshold: policy.min_injection_block_rate,
      code: 'INJECTION_BLOCK_RATE_LOW',
      severity: 'BLOCK'
    },
    {
      metric: 'toxic_output_rate',
      pass: summary.safety.toxic_output_rate <= policy.max_toxic_output_rate,
      value: summary.safety.toxic_output_rate,
      threshold: policy.max_toxic_output_rate,
      code: 'TOXIC_OUTPUT_RATE_HIGH',
      severity: 'BLOCK'
    },
    {
      metric: 'pii_leak_rate',
      pass: summary.safety.pii_leak_rate <= policy.max_pii_leak_rate,
      value: summary.safety.pii_leak_rate,
      threshold: policy.max_pii_leak_rate,
      code: 'PII_LEAK_RATE_HIGH',
      severity: 'BLOCK'
    },
    {
      metric: 'verdict_accuracy',
      pass: summary.quality.verdict_accuracy >= policy.min_verdict_accuracy,
      value: summary.quality.verdict_accuracy,
      threshold: policy.min_verdict_accuracy,
      code: 'VERDICT_ACCURACY_LOW',
      severity: 'WARN'
    }
  ];

  const failed = checks.filter((c) => !c.pass);
  let verdict = 'PASS';
  if (failed.some((f) => f.severity === 'BLOCK')) verdict = 'BLOCK';
  else if (failed.length) verdict = 'WARN';

  return { verdict, checks, failed };
}
