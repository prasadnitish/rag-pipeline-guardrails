import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { createRetriever } from '../retrieval/index.js';
import { getConfig } from '../core/config.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', '..');

function loadJson(path) {
  return JSON.parse(readFileSync(path, 'utf-8'));
}

export function createRuntime() {
  const config = getConfig();
  const docsByDomain = {
    travel: loadJson(join(ROOT, 'src/domains/travel/docs.json')),
    seller_synth: loadJson(join(ROOT, 'src/domains/seller_synth/docs.json'))
  };

  const retriever = createRetriever(docsByDomain);

  return {
    config,
    docsByDomain,
    retriever,
    info: {
      domains: Object.keys(docsByDomain),
      corpus_docs: Object.fromEntries(
        Object.entries(docsByDomain).map(([k, v]) => [k, v.length])
      )
    }
  };
}
