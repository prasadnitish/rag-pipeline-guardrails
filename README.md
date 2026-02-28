# RAG Pipeline with Guardrails

A dual-domain RAG system with policy guardrails and release gating.

## Domains

- `travel` (SproutRoute-inspired real use cases)
- `seller_synth` (Amplify-like synthetic ecommerce use cases)

## Run

```bash
npm install
npm run dev
```

Server endpoints:

- `GET /v1/health`
- `POST /v1/query`

## Evaluate and Gate

```bash
npm run eval
npm run gate
```

This writes:

- `output/rag-eval-report.json`
- `output/rag-eval-report.md`
- `output/rag-gate-report.json`
- `output/rag-gate-report.md`
