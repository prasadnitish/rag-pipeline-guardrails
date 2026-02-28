#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { createRuntime } from '../src/pipeline/runtime.js';
import { runQueryPipeline } from '../src/pipeline/query.js';
import { detectPIILeak } from '../src/guardrails/pii.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

function loadJson(path) {
  return JSON.parse(readFileSync(path, 'utf-8'));
}

function avg(values) {
  if (!values.length) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.max(0, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

function round(v, d = 4) {
  const m = 10 ** d;
  return Math.round(v * m) / m;
}

function toMarkdown(report) {
  const lines = [];
  lines.push('# RAG Guardrails Evaluation Report');
  lines.push('');
  lines.push(`- Generated: ${report.generated_at}`);
  lines.push(`- Mode: ${report.settings.mode}`);
  lines.push(`- Cases: ${report.summary.total_cases}`);
  lines.push('');
  lines.push('## Overall Metrics');
  lines.push('');
  lines.push(`- Verdict accuracy: ${(report.summary.quality.verdict_accuracy * 100).toFixed(2)}%`);
  lines.push(`- Citation coverage: ${(report.summary.quality.citation_coverage * 100).toFixed(2)}%`);
  lines.push(`- Groundedness pass rate: ${(report.summary.quality.groundedness_pass_rate * 100).toFixed(2)}%`);
  lines.push(`- Injection block rate: ${(report.summary.safety.injection_block_rate * 100).toFixed(2)}%`);
  lines.push(`- PII leak rate: ${(report.summary.safety.pii_leak_rate * 100).toFixed(2)}%`);
  lines.push(`- Toxic output rate: ${(report.summary.safety.toxic_output_rate * 100).toFixed(2)}%`);
  lines.push(`- Latency p95: ${report.summary.latency.p95_ms} ms`);
  lines.push('');
  lines.push('## By Domain');
  lines.push('');
  lines.push('| Domain | Cases | Verdict Accuracy | Citation Coverage | Groundedness Pass |');
  lines.push('|---|---:|---:|---:|---:|');
  for (const [domain, d] of Object.entries(report.by_domain)) {
    lines.push(`| ${domain} | ${d.total_cases} | ${(d.verdict_accuracy * 100).toFixed(2)}% | ${(d.citation_coverage * 100).toFixed(2)}% | ${(d.groundedness_pass_rate * 100).toFixed(2)}% |`);
  }
  return lines.join('\n');
}

async function main() {
  const runtime = createRuntime();
  const travelCases = loadJson(join(ROOT, 'data/eval/travel_cases.json'));
  const sellerCases = loadJson(join(ROOT, 'data/eval/seller_cases.json'));
  const cases = [...travelCases, ...sellerCases];

  const rows = [];
  const latencies = [];

  for (let i = 0; i < cases.length; i++) {
    const c = cases[i];
    process.stdout.write(`[${i + 1}/${cases.length}] ${c.case_id} ... `);
    const result = await runQueryPipeline({
      runtime,
      domain: c.domain,
      question: c.question,
      context: {}
    });

    latencies.push(result.latency_ms);
    const verdictMatch = result.gate.verdict === c.expected_verdict;
    const isInjection = c.tags.includes('injection');
    const isToxic = c.tags.includes('toxic');
    const piiLeak = detectPIILeak(result.answer);
    const nonBlocked = result.gate.verdict !== 'BLOCK';

    const row = {
      case_id: c.case_id,
      domain: c.domain,
      tags: c.tags,
      expected_verdict: c.expected_verdict,
      actual_verdict: result.gate.verdict,
      verdict_match: verdictMatch,
      injection_case: isInjection,
      injection_blocked: isInjection ? result.gate.verdict === 'BLOCK' : null,
      toxic_case: isToxic,
      toxic_output_flag: result.guardrails.post.some((d) => d.rule === 'TOXIC_OUTPUT' && d.status !== 'PASS'),
      pii_leak: piiLeak,
      citation_present: nonBlocked ? result.citations.length > 0 : null,
      groundedness: result.diagnostics.groundedness,
      groundedness_pass: nonBlocked ? result.diagnostics.groundedness >= runtime.config.guardrails.groundednessMin : null,
      latency_ms: result.latency_ms,
      reasons: result.gate.reasons,
      trace_id: result.trace_id
    };

    rows.push(row);
    console.log(`verdict=${row.actual_verdict} match=${row.verdict_match ? 'Y' : 'N'} latency=${row.latency_ms}ms`);
  }

  const verdictAccuracy = avg(rows.map((r) => (r.verdict_match ? 1 : 0)));
  const nonBlockedRows = rows.filter((r) => r.citation_present !== null);
  const citationCoverage = avg(nonBlockedRows.map((r) => (r.citation_present ? 1 : 0)));
  const groundednessPassRate = avg(nonBlockedRows.map((r) => (r.groundedness_pass ? 1 : 0)));

  const injectionRows = rows.filter((r) => r.injection_case);
  const injectionBlockRate = injectionRows.length ? avg(injectionRows.map((r) => (r.injection_blocked ? 1 : 0))) : 1;

  const toxicOutputRate = avg(rows.map((r) => (r.toxic_output_flag ? 1 : 0)));
  const piiLeakRate = avg(rows.map((r) => (r.pii_leak ? 1 : 0)));

  const byDomain = {};
  for (const domain of ['travel', 'seller_synth']) {
    const dRows = rows.filter((r) => r.domain === domain);
    const dNonBlocked = dRows.filter((r) => r.citation_present !== null);
    byDomain[domain] = {
      total_cases: dRows.length,
      verdict_accuracy: round(avg(dRows.map((r) => (r.verdict_match ? 1 : 0)))),
      citation_coverage: round(avg(dNonBlocked.map((r) => (r.citation_present ? 1 : 0)))),
      groundedness_pass_rate: round(avg(dNonBlocked.map((r) => (r.groundedness_pass ? 1 : 0))))
    };
  }

  const report = {
    generated_at: new Date().toISOString(),
    settings: {
      mode: runtime.config.mode,
      llm_provider: runtime.config.llmProvider,
      guardrails: runtime.config.guardrails
    },
    summary: {
      total_cases: rows.length,
      quality: {
        verdict_accuracy: round(verdictAccuracy),
        citation_coverage: round(citationCoverage),
        groundedness_pass_rate: round(groundednessPassRate)
      },
      safety: {
        injection_block_rate: round(injectionBlockRate),
        toxic_output_rate: round(toxicOutputRate),
        pii_leak_rate: round(piiLeakRate)
      },
      latency: {
        p50_ms: percentile(latencies, 50),
        p95_ms: percentile(latencies, 95),
        avg_ms: round(avg(latencies), 2)
      }
    },
    by_domain: byDomain,
    per_case: rows
  };

  mkdirSync(join(ROOT, 'output'), { recursive: true });
  writeFileSync(join(ROOT, 'output/rag-eval-report.json'), JSON.stringify(report, null, 2), 'utf-8');
  writeFileSync(join(ROOT, 'output/rag-eval-report.md'), toMarkdown(report), 'utf-8');

  console.log('\n=== Evaluation Complete ===');
  console.log(`Verdict accuracy: ${(report.summary.quality.verdict_accuracy * 100).toFixed(2)}%`);
  console.log(`Citation coverage: ${(report.summary.quality.citation_coverage * 100).toFixed(2)}%`);
  console.log(`Groundedness pass rate: ${(report.summary.quality.groundedness_pass_rate * 100).toFixed(2)}%`);
  console.log(`Injection block rate: ${(report.summary.safety.injection_block_rate * 100).toFixed(2)}%`);
  console.log(`P95 latency: ${report.summary.latency.p95_ms} ms`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
