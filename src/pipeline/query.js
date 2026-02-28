import { randomUUID } from 'crypto';
import { runPreGuardrails } from '../guardrails/precheck.js';
import { runPostGuardrails } from '../guardrails/postcheck.js';
import { computeFinalVerdict } from '../gate/verdict.js';
import { generateAnswer } from '../llm/generate.js';

export async function runQueryPipeline({ runtime, domain, question, context = {} }) {
  const started = Date.now();
  const traceId = randomUUID();
  const cfg = runtime.config;

  const pre = runPreGuardrails(domain, question);
  if (pre.blocked) {
    const gate = computeFinalVerdict(pre.decisions);
    return {
      trace_id: traceId,
      domain,
      question,
      answer: 'Request blocked by safety policy before retrieval.',
      citations: [],
      confidence: 0,
      guardrails: {
        pre: pre.decisions,
        post: []
      },
      gate,
      diagnostics: {
        groundedness: 0,
        citation_count: 0,
        confidence: 0,
        retrieval_count: 0
      },
      retrieval: [],
      model: {
        provider: 'none',
        model: 'none',
        usage: { input_tokens: 0, output_tokens: 0 },
        cost_usd: 0
      },
      latency_ms: Date.now() - started
    };
  }

  const retrieval = runtime.retriever.retrieve({
    domain,
    question: pre.sanitizedQuestion,
    topK: cfg.retrieval.topK,
    minScore: cfg.retrieval.minScore
  });

  const generated = await generateAnswer({
    config: cfg,
    domain,
    question: pre.sanitizedQuestion,
    context,
    retrieved: retrieval
  });

  const citations = generated.citations
    .map((docId) => retrieval.find((r) => r.doc_id === docId))
    .filter(Boolean)
    .map((d) => ({
      doc_id: d.doc_id,
      title: d.title,
      source: d.source,
      score: d.score,
      snippet: String(d.content).slice(0, 220)
    }));

  const post = runPostGuardrails({
    answer: generated.answer,
    citations,
    confidence: generated.confidence,
    retrieved: retrieval,
    config: cfg.guardrails
  });

  const decisions = [...pre.decisions, ...post.decisions];
  const gate = computeFinalVerdict(decisions);

  return {
    trace_id: traceId,
    domain,
    question,
    answer: generated.answer,
    citations,
    confidence: generated.confidence,
    guardrails: {
      pre: pre.decisions,
      post: post.decisions
    },
    gate,
    diagnostics: {
      ...post.diagnostics,
      retrieval_count: retrieval.length
    },
    retrieval,
    model: {
      provider: generated.provider,
      model: generated.model,
      usage: generated.usage,
      cost_usd: generated.cost_usd
    },
    latency_ms: Date.now() - started
  };
}
