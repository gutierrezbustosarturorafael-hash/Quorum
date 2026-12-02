const { test } = require('node:test');
const assert = require('node:assert/strict');
const detectConvocationImageFormat = require('../src/utils/convocationImage');
const emailService = require('../src/services/emailService');

test('convocation image format is validated against signatures, extension and MIME', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.deepEqual(detectConvocationImageFormat(png, '.png', 'image/png'), {
    extension: '.png',
    contentType: 'image/png'
  });
  assert.deepEqual(detectConvocationImageFormat(Buffer.from([0xff, 0xd8, 0xff]), '.jpeg', 'image/jpeg'), {
    extension: '.jpg',
    contentType: 'image/jpeg'
  });
  assert.deepEqual(detectConvocationImageFormat(Buffer.from('RIFF0000WEBP'), '.webp', 'application/octet-stream'), {
    extension: '.webp',
    contentType: 'image/webp'
  });
  assert.throws(() => detectConvocationImageFormat(png, '.jpg', 'image/jpeg'), {
    statusCode: 400
  });
  assert.throws(() => detectConvocationImageFormat(png, '.png', 'image/jpeg'), {
    statusCode: 400
  });
});

test('convocation email embeds inline images and escapes their displayed names', () => {
  const { html } = emailService.generateConvocatoria({
    titulo: 'Revisión',
    fecha: '2026-02-01',
    hora: '10:00',
    convocatoriaImagenes: [{
      cid: 'a'.repeat(32) + '@quorum.local',
      nombreArchivo: '<agenda>.png'
    }]
  }, 'Empresa', []);
  assert.match(html, /src="cid:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa@quorum\.local"/);
  assert.match(html, /&lt;agenda&gt;\.png/);
  assert.doesNotMatch(html, /alt="<agenda>\.png"/);
});
