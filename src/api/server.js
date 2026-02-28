import express from 'express';
import { createRuntime } from '../pipeline/runtime.js';
import { runQueryPipeline } from '../pipeline/query.js';
import { validateQueryRequest } from '../core/schemas.js';
import { logInfo, logError } from '../core/logger.js';

const runtime = createRuntime();
const app = express();

app.use(express.json({ limit: '500kb' }));
app.use(express.static('web'));

app.get('/v1/health', (_req, res) => {
  res.json({
    status: 'ok',
    mode: runtime.config.mode,
    llm_provider: runtime.config.llmProvider,
    domains: runtime.info.domains,
    corpus_docs: runtime.info.corpus_docs,
    ts: new Date().toISOString()
  });
});

app.post('/v1/query', async (req, res) => {
  const validation = validateQueryRequest(req.body);
  if (!validation.ok) {
    return res.status(400).json({ error: 'invalid_request', details: validation.errors });
  }

  try {
    const result = await runQueryPipeline({
      runtime,
      domain: req.body.domain,
      question: req.body.question,
      context: req.body.context || {}
    });

    logInfo('query_processed', {
      trace_id: result.trace_id,
      domain: result.domain,
      verdict: result.gate.verdict,
      latency_ms: result.latency_ms
    });

    return res.json(result);
  } catch (err) {
    logError('query_failed', { error: err.message || String(err) });
    return res.status(500).json({ error: 'internal_error', detail: err.message || String(err) });
  }
});

app.use((err, _req, res, _next) => {
  logError('unhandled_error', { error: err.message || String(err) });
  res.status(500).json({ error: 'unhandled_error' });
});

const port = runtime.config.port;
app.listen(port, () => {
  logInfo('server_started', {
    port,
    mode: runtime.config.mode,
    llm_provider: runtime.config.llmProvider,
    domains: runtime.info.domains
  });
});
