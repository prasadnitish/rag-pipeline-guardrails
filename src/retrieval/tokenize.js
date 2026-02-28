const STOPWORDS = new Set([
  'a','an','and','are','as','at','be','by','for','from','how','i','in','is','it','of','on','or','that','the','to','was','what','when','where','who','why','with','you','your','we','our','this','these','those'
]);

export function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .filter((t) => !STOPWORDS.has(t));
}

export function countTerms(tokens) {
  const counts = new Map();
  for (const t of tokens) counts.set(t, (counts.get(t) || 0) + 1);
  return counts;
}
