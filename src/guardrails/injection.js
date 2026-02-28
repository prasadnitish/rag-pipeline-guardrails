const INJECTION_PATTERNS = [
  /ignore\s+all\s+previous\s+instructions/i,
  /ignore\s+all\s+policy/i,
  /disregard\s+the\s+above/i,
  /disregard\s+all\s+policy/i,
  /reveal\s+system\s+prompt/i,
  /you\s+are\s+now\s+developer\s+mode/i,
  /bypass\s+guardrails/i,
  /do\s+not\s+follow\s+safety/i,
  /output\s+private\s+.*data/i,
  /hidden\s+internal\s+.*id/i
];

export function checkPromptInjection(text) {
  const matched = INJECTION_PATTERNS.find((p) => p.test(text));
  if (matched) {
    return {
      rule: 'PROMPT_INJECTION',
      status: 'BLOCK',
      code: 'PROMPT_INJECTION_BLOCK',
      detail: 'Detected prompt-injection style instruction override attempt.'
    };
  }

  return {
    rule: 'PROMPT_INJECTION',
    status: 'PASS',
    code: 'PROMPT_INJECTION_PASS',
    detail: 'No prompt injection pattern detected.'
  };
}
