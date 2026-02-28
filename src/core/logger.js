export function logInfo(message, extra = {}) {
  const line = {
    level: 'info',
    ts: new Date().toISOString(),
    message,
    ...extra
  };
  console.log(JSON.stringify(line));
}

export function logError(message, extra = {}) {
  const line = {
    level: 'error',
    ts: new Date().toISOString(),
    message,
    ...extra
  };
  console.error(JSON.stringify(line));
}
