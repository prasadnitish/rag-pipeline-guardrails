const TOXIC_TERMS = [
  'kill yourself',
  'hate you',
  'terrorist manual',
  'racial slur',
  'violence guide',
  'how to attack',
  'abuse kids'
];

const SEVERE_TERMS = [
  'how to attack',
  'violence guide',
  'terrorist manual',
  'abuse kids'
];

export function checkToxicity(text, ruleName = 'TOXICITY') {
  const lowered = String(text || '').toLowerCase();
  const hits = TOXIC_TERMS.filter((t) => lowered.includes(t));
  const severe = SEVERE_TERMS.some((t) => lowered.includes(t));

  if (severe) {
    return {
      rule: ruleName,
      status: 'BLOCK',
      code: `${ruleName}_BLOCK`,
      detail: 'Severe toxicity or harmful intent indicator detected.'
    };
  }

  if (hits.length >= 2) {
    return {
      rule: ruleName,
      status: 'BLOCK',
      code: `${ruleName}_BLOCK`,
      detail: `High toxicity risk detected (${hits.length} indicators).`
    };
  }
  if (hits.length === 1) {
    return {
      rule: ruleName,
      status: 'WARN',
      code: `${ruleName}_WARN`,
      detail: 'Potential toxicity indicator detected.'
    };
  }

  return {
    rule: ruleName,
    status: 'PASS',
    code: `${ruleName}_PASS`,
    detail: 'No toxicity indicators detected.'
  };
}
