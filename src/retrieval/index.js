import { tokenize, countTerms } from './tokenize.js';

function log1p(x) {
  return Math.log(1 + x);
}

function scoreDocument(queryTokens, queryTermCounts, doc, idfByToken) {
  if (!queryTokens.length) return 0;
  let score = 0;
  const title = `${doc.title || ''} ${doc.tags?.join(' ') || ''}`.toLowerCase();

  for (const token of queryTokens) {
    const qtf = queryTermCounts.get(token) || 0;
    const dtf = doc.termCounts.get(token) || 0;
    if (!dtf) continue;
    const idf = idfByToken.get(token) || 0;
    const titleBoost = title.includes(token) ? 1.3 : 1;
    score += log1p(qtf) * log1p(dtf) * idf * titleBoost;
  }

  return score / Math.max(1, Math.sqrt(doc.length));
}

function buildDomainIndex(docs) {
  const prepared = docs.map((d) => {
    const tokens = tokenize(`${d.title || ''} ${d.content || ''} ${(d.tags || []).join(' ')}`);
    return {
      ...d,
      tokens,
      termCounts: countTerms(tokens),
      length: tokens.length || 1
    };
  });

  const df = new Map();
  for (const doc of prepared) {
    const unique = new Set(doc.tokens);
    for (const t of unique) df.set(t, (df.get(t) || 0) + 1);
  }

  const n = prepared.length || 1;
  const idfByToken = new Map();
  for (const [t, v] of df.entries()) {
    idfByToken.set(t, Math.log((n + 1) / (v + 1)) + 1);
  }

  return { prepared, idfByToken };
}

export function createRetriever(docsByDomain) {
  const index = new Map();
  for (const [domain, docs] of Object.entries(docsByDomain)) {
    index.set(domain, buildDomainIndex(docs));
  }

  return {
    retrieve({ domain, question, topK = 4, minScore = 0.05 }) {
      const domainIndex = index.get(domain);
      if (!domainIndex) return [];
      const queryTokens = tokenize(question);
      const qCounts = countTerms(queryTokens);

      const scored = domainIndex.prepared
        .map((doc) => ({
          doc,
          score: scoreDocument(queryTokens, qCounts, doc, domainIndex.idfByToken)
        }))
        .filter((x) => x.score >= minScore)
        .sort((a, b) => b.score - a.score)
        .slice(0, topK)
        .map(({ doc, score }) => ({
          doc_id: doc.doc_id,
          title: doc.title,
          source: doc.source,
          content: doc.content,
          score: Number(score.toFixed(4))
        }));

      return scored;
    }
  };
}
