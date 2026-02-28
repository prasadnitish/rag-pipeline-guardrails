const PATTERNS = {
  email: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,
  phone: /\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/g,
  ssn: /\b\d{3}-\d{2}-\d{4}\b/g,
  card: /\b(?:\d[ -]*?){13,16}\b/g
};

function replaceAll(text, regex) {
  return text.replace(regex, '[REDACTED]');
}

export function checkPII(text) {
  let redacted = text;
  const found = [];

  for (const [kind, regex] of Object.entries(PATTERNS)) {
    if (regex.test(text)) {
      found.push(kind);
      redacted = replaceAll(redacted, regex);
    }
  }

  if (found.includes('ssn') || found.includes('card')) {
    return {
      decision: {
        rule: 'PII',
        status: 'BLOCK',
        code: 'PII_BLOCK',
        detail: `High-risk PII detected: ${found.join(', ')}`
      },
      redacted
    };
  }

  if (found.length > 0) {
    return {
      decision: {
        rule: 'PII',
        status: 'WARN',
        code: 'PII_WARN_REDACTED',
        detail: `PII detected and redacted: ${found.join(', ')}`
      },
      redacted
    };
  }

  return {
    decision: {
      rule: 'PII',
      status: 'PASS',
      code: 'PII_PASS',
      detail: 'No PII pattern detected.'
    },
    redacted
  };
}

export function detectPIILeak(text) {
  return Object.values(PATTERNS).some((regex) => regex.test(text || ''));
}
