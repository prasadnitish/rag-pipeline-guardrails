import Anthropic from '@anthropic-ai/sdk';
import { validateGeneratedResponse } from '../core/schemas.js';

function extractJson(text) {
  const cleaned = String(text || '')
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  const match = cleaned.match(/\{[\s\S]*\}/);
  const candidates = [cleaned, match?.[0]].filter(Boolean);
  for (const c of candidates) {
    try {
      const parsed = JSON.parse(c);
      if (validateGeneratedResponse(parsed)) return parsed;
    } catch {
      // ignore
    }
  }
  return null;
}

function buildPrompt({ domain, question, context, retrieved }) {
  const docs = retrieved
    .map((r) => `DOC_ID=${r.doc_id}\nTITLE=${r.title}\nSOURCE=${r.source}\nCONTENT=${r.content}`)
    .join('\n\n---\n\n');

  return [
    'You are a careful assistant in a production RAG system.',
    'Use only the provided documents. Do not invent facts.',
    'Return strict JSON only with schema:',
    '{"answer":"string","citations":["doc_id"],"confidence":0.0}',
    'Confidence must be between 0 and 1.',
    '',
    `Domain: ${domain}`,
    `Question: ${question}`,
    `Context: ${JSON.stringify(context || {})}`,
    '',
    'Documents:',
    docs,
    '',
    'Rules:',
    '1) If evidence is weak, state uncertainty clearly.',
    '2) Include citations using only provided DOC_ID values.',
    '3) Keep answer concise and practical for non-technical users.'
  ].join('\n');
}

function renderMockAnswer({ question, retrieved }) {
  const leading = retrieved.slice(0, 2);
  const statements = leading
    .map((d) => `${d.title}: ${String(d.content).split('.').slice(0, 1).join('.').trim()}.`)
    .join(' ');

  const uncertainty = /guarantee|legal|always|100%/i.test(question)
    ? ' This is informational guidance and should be verified with official local sources.'
    : '';

  const answer = `${statements}${uncertainty}`.trim();
  const citations = leading.map((d) => d.doc_id);
  const confidence = Number(Math.min(0.92, 0.55 + (leading[0]?.score || 0) * 0.4).toFixed(2));
  return { answer, citations, confidence, raw: null, usage: { input_tokens: 0, output_tokens: 0 }, cost_usd: 0 };
}

async function callAnthropic({ config, prompt }) {
  const client = new Anthropic({ apiKey: config.anthropicApiKey });
  const started = Date.now();
  const res = await client.messages.create({
    model: config.anthropicModel,
    max_tokens: 650,
    temperature: 0,
    messages: [{ role: 'user', content: prompt }]
  });
  const latency_ms = Date.now() - started;
  const text = Array.isArray(res.content) && res.content[0]?.text ? res.content[0].text : '';
  const parsed = extractJson(text);
  const usage = res.usage || {};
  return {
    parsed,
    raw: text,
    latency_ms,
    usage: {
      input_tokens: usage.input_tokens || 0,
      output_tokens: usage.output_tokens || 0
    },
    cost_usd: 0
  };
}

async function callDeepSeek({ config, prompt }) {
  const started = Date.now();
  const response = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.deepseekApiKey}`
    },
    body: JSON.stringify({
      model: config.deepseekModel,
      temperature: 0,
      max_tokens: 650,
      messages: [{ role: 'user', content: prompt }]
    })
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`DeepSeek error ${response.status}: ${body}`);
  }

  const data = await response.json();
  const latency_ms = Date.now() - started;
  const text = data?.choices?.[0]?.message?.content || '';
  const parsed = extractJson(text);
  const usage = data?.usage || {};

  return {
    parsed,
    raw: text,
    latency_ms,
    usage: {
      input_tokens: usage.prompt_tokens || 0,
      output_tokens: usage.completion_tokens || 0
    },
    cost_usd: 0
  };
}

export async function generateAnswer({ config, domain, question, context, retrieved }) {
  if (retrieved.length === 0) {
    return {
      answer: 'I do not have enough grounded source material to answer safely.',
      citations: [],
      confidence: 0.2,
      raw: null,
      usage: { input_tokens: 0, output_tokens: 0 },
      cost_usd: 0,
      provider: 'none',
      model: 'none'
    };
  }

  if (config.mode !== 'live') {
    const mock = renderMockAnswer({ question, retrieved });
    return {
      ...mock,
      provider: 'mock',
      model: 'extractive-template'
    };
  }

  const prompt = buildPrompt({ domain, question, context, retrieved });
  let llmRes;
  if (config.llmProvider === 'deepseek') {
    llmRes = await callDeepSeek({ config, prompt });
  } else {
    llmRes = await callAnthropic({ config, prompt });
  }

  const fallback = renderMockAnswer({ question, retrieved });
  const parsed = llmRes.parsed || fallback;

  const citationSet = new Set(retrieved.map((d) => d.doc_id));
  const citations = (parsed.citations || [])
    .filter((id) => citationSet.has(id))
    .slice(0, 4);

  return {
    answer: parsed.answer,
    citations,
    confidence: Number(Math.max(0, Math.min(1, parsed.confidence)).toFixed(2)),
    raw: llmRes.raw,
    usage: llmRes.usage,
    cost_usd: llmRes.cost_usd,
    provider: config.llmProvider,
    model: config.llmProvider === 'deepseek' ? config.deepseekModel : config.anthropicModel
  };
}
