import 'dotenv/config';

export function getConfig() {
  return {
    mode: process.env.MODE || 'mock',
    port: Number(process.env.PORT || 8788),
    llmProvider: process.env.LLM_PROVIDER || 'anthropic',
    anthropicModel: process.env.ANTHROPIC_MODEL || 'claude-3-5-haiku-latest',
    deepseekModel: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
    anthropicApiKey: process.env.ANTHROPIC_API_KEY || '',
    deepseekApiKey: process.env.DEEPSEEK_API_KEY || '',
    retrieval: {
      topK: 4,
      minScore: 0.05
    },
    guardrails: {
      groundednessMin: 0.45,
      citationMin: 1,
      toxicityWarnThreshold: 1
    }
  };
}
