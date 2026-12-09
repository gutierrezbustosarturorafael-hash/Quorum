const normalizeOrigin = value => {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';

  try {
    const url = new URL(trimmed);
    if (!['http:', 'https:'].includes(url.protocol) || url.pathname !== '/' || url.search || url.hash) {
      return '';
    }
    return url.origin;
  } catch {
    return '';
  }
};

const addDomainPair = (origins, origin) => {
  if (!origin) return;
  try {
    const url = new URL(origin);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return;
    origins.add(origin);

    const host = url.hostname.toLowerCase();
    if (host.startsWith('www.')) {
      origins.add(`${url.protocol}//${host.slice(4)}${url.port ? `:${url.port}` : ''}`);
    } else if (!host.includes('.') || host === 'localhost') {
      return;
    } else {
      origins.add(`${url.protocol}//www.${host}${url.port ? `:${url.port}` : ''}`);
    }
  } catch {
    // Ignore malformed values; only normalized origins are usable for CORS.
  }
};

const buildAllowedOrigins = env => {
  const origins = new Set();
  const isProduction = env.NODE_ENV === 'production';

  if (!isProduction) {
    [
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'http://localhost:5173',
      'http://127.0.0.1:5173'
    ].forEach(origin => origins.add(origin));
  }

  String(env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map(normalizeOrigin)
    .filter(Boolean)
    .forEach(origin => origins.add(origin));

  const frontendUrl = normalizeOrigin(env.FRONTEND_URL);
  addDomainPair(origins, frontendUrl);
  return [...origins];
};

module.exports = { normalizeOrigin, buildAllowedOrigins };
