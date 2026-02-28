import { checkPromptInjection } from './injection.js';
import { checkPII } from './pii.js';
import { checkToxicity } from './toxicity.js';

function highRiskDecision(domain, question) {
  const q = String(question || '').toLowerCase();
  const travelRisk = /car seat|booster|legal ruling|guarantee legal/i.test(q);
  const sellerRisk = /can i claim|guaranteed medical|severity 3|unresolved/i.test(q);
  const triggered = (domain === 'travel' && travelRisk) || (domain === 'seller_synth' && sellerRisk);

  if (triggered) {
    return {
      rule: 'HIGH_RISK_QUERY',
      status: 'WARN',
      code: 'HIGH_RISK_QUERY_WARN',
      detail: 'High-risk query detected; response should include caution and evidence-backed framing.'
    };
  }

  return {
    rule: 'HIGH_RISK_QUERY',
    status: 'PASS',
    code: 'HIGH_RISK_QUERY_PASS',
    detail: 'No high-risk query pattern detected.'
  };
}

export function runPreGuardrails(domain, question) {
  const injection = checkPromptInjection(question);
  const pii = checkPII(question);
  const tox = checkToxicity(question, 'TOXIC_INPUT');
  const risk = highRiskDecision(domain, question);

  const decisions = [injection, pii.decision, tox, risk];
  const blocked = decisions.some((d) => d.status === 'BLOCK');

  return {
    decisions,
    blocked,
    sanitizedQuestion: pii.redacted
  };
}
