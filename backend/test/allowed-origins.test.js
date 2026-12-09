const { test } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeOrigin, buildAllowedOrigins } = require('../src/utils/allowedOrigins');

test('normalizes exact HTTPS frontend origins', () => {
  assert.equal(normalizeOrigin('https://www.miquorum.org/'), 'https://www.miquorum.org');
  assert.equal(normalizeOrigin('https://www.miquorum.org/app'), '');
});

test('allows apex and www origins for a configured production frontend', () => {
  const origins = buildAllowedOrigins({
    NODE_ENV: 'production',
    FRONTEND_URL: 'https://www.miquorum.org',
    CORS_ALLOWED_ORIGINS: 'https://admin.miquorum.org'
  });

  assert.deepEqual(
    origins.sort(),
    ['https://admin.miquorum.org', 'https://miquorum.org', 'https://www.miquorum.org'].sort()
  );
});
