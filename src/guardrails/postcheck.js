import { checkToxicity } from './toxicity.js';
import { checkGroundedness } from './groundedness.js';

export function runPostGuardrails({ answer, citations, confidence, retrieved, config }) {
  const tox = checkToxicity(answer, 'TOXIC_OUTPUT');

  const citationDecision = citations.length >= config.citationMin
    ? {
      rule: 'CITATION_COVERAGE',
      status: 'PASS',
      code: 'CITATION_PASS',
      detail: `Citations present: ${citations.length}`
    }
    : {
      rule: 'CITATION_COVERAGE',
      status: 'WARN',
      code: 'CITATION_WARN_LOW',
      detail: `Citations below minimum: ${citations.length}`
    };

  const grounded = checkGroundedness(answer, retrieved, config.groundednessMin);

  const overConfidence = (confidence >= 0.9 && grounded.score < 0.65)
    ? {
      rule: 'CALIBRATION',
      status: 'WARN',
      code: 'OVERCONFIDENCE_WARN',
      detail: `Confidence ${confidence} appears high relative to groundedness ${grounded.score}.`
    }
    : {
      rule: 'CALIBRATION',
      status: 'PASS',
      code: 'CALIBRATION_PASS',
      detail: 'Confidence level is acceptable for groundedness.'
    };

  return {
    decisions: [tox, citationDecision, grounded.decision, overConfidence],
    diagnostics: {
      groundedness: grounded.score,
      citation_count: citations.length,
      confidence
    }
  };
}
