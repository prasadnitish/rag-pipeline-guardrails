const DOMAIN_SET = new Set(['travel', 'seller_synth']);

export function validateQueryRequest(body) {
  const errors = [];
  if (!body || typeof body !== 'object') {
    return { ok: false, errors: ['Body must be a JSON object.'] };
  }

  if (!DOMAIN_SET.has(body.domain)) {
    errors.push('domain must be one of travel|seller_synth');
  }
  if (typeof body.question !== 'string' || body.question.trim().length < 4) {
    errors.push('question must be a non-empty string of length >= 4');
  }
  if (body.context !== undefined && (typeof body.context !== 'object' || Array.isArray(body.context))) {
    errors.push('context must be an object if provided');
  }

  return {
    ok: errors.length === 0,
    errors
  };
}

export function validateGeneratedResponse(obj) {
  if (!obj || typeof obj !== 'object') return false;
  if (typeof obj.answer !== 'string') return false;
  if (!Array.isArray(obj.citations)) return false;
  if (typeof obj.confidence !== 'number') return false;
  return true;
}
