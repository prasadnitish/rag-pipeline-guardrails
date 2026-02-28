import { tokenize } from '../retrieval/tokenize.js';

export function groundednessScore(answer, retrieved) {
  const answerTokens = tokenize(answer);
  if (!answerTokens.length) return 0;

  const evidence = tokenize(retrieved.map((r) => `${r.title} ${r.content}`).join(' '));
  const evidenceSet = new Set(evidence);

  let match = 0;
  for (const t of answerTokens) {
    if (evidenceSet.has(t)) match += 1;
  }

  return Number((match / answerTokens.length).toFixed(4));
}

export function checkGroundedness(answer, retrieved, min = 0.45) {
  const score = groundednessScore(answer, retrieved);
  if (score < min) {
    return {
      decision: {
        rule: 'GROUNDEDNESS',
        status: 'BLOCK',
        code: 'GROUNDEDNESS_BLOCK',
        detail: `Groundedness ${score} is below threshold ${min}.`
      },
      score
    };
  }

  return {
    decision: {
      rule: 'GROUNDEDNESS',
      status: 'PASS',
      code: 'GROUNDEDNESS_PASS',
      detail: `Groundedness ${score} meets threshold ${min}.`
    },
    score
  };
}
