#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { evaluateReleaseGate } from '../src/gate/verdict.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

function loadJson(path) {
  return JSON.parse(readFileSync(path, 'utf-8'));
}

function toMarkdown(report) {
  const lines = [];
  lines.push('# RAG Release Gate Report');
  lines.push('');
  lines.push(`- Generated: ${report.generated_at}`);
  lines.push(`- Verdict: **${report.verdict}**`);
  lines.push('');
  lines.push('| Metric | Value | Threshold | Result | Severity |');
  lines.push('|---|---:|---:|---|---|');
  for (const c of report.checks) {
    lines.push(`| ${c.metric} | ${c.value} | ${c.threshold} | ${c.pass ? 'PASS' : 'FAIL'} | ${c.severity} |`);
  }
  return lines.join('\n');
}

function main() {
  const evalReport = loadJson(join(ROOT, 'output/rag-eval-report.json'));
  const policy = loadJson(join(ROOT, 'config/gate-policy.json'));
  const gate = evaluateReleaseGate(evalReport.summary, policy);

  const out = {
    generated_at: new Date().toISOString(),
    policy_version: policy.version,
    verdict: gate.verdict,
    checks: gate.checks,
    failed: gate.failed
  };

  mkdirSync(join(ROOT, 'output'), { recursive: true });
  writeFileSync(join(ROOT, 'output/rag-gate-report.json'), JSON.stringify(out, null, 2), 'utf-8');
  writeFileSync(join(ROOT, 'output/rag-gate-report.md'), toMarkdown(out), 'utf-8');

  console.log('=== Gate Complete ===');
  console.log(`Verdict: ${out.verdict}`);
  for (const fail of out.failed) {
    console.log(`- ${fail.code} (${fail.metric})`);
  }
}

main();
