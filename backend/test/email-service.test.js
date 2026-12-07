const { test, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const nodemailer = require('nodemailer');
const emailService = require('../src/services/emailService');

afterEach(() => mock.restoreAll());

test('custom SMTP config uses the supplied host, port, TLS mode and unmodified credential', () => {
  let transportOptions;
  const transport = { verify() {}, close() {} };
  mock.method(nodemailer, 'createTransport', options => {
    transportOptions = options;
    return transport;
  });

  assert.equal(emailService.createTransporter({
    provider: 'custom',
    email: 'organizador@empresa.com',
    password: 'provider smtp password',
    host: 'smtp.empresa.com',
    port: 587,
    secure: false
  }), transport);
  assert.equal(transportOptions.host, 'smtp.empresa.com');
  assert.equal(transportOptions.port, 587);
  assert.equal(transportOptions.secure, false);
  assert.equal(transportOptions.requireTLS, true);
  assert.equal(transportOptions.allowInternalNetworkInterfaces, false);
  assert.equal(transportOptions.auth.pass, 'provider smtp password');
});

test('custom SMTP rejects private hosts and non-submission ports', () => {
  assert.throws(() => emailService.createTransporter({
    provider: 'custom', email: 'organizador@empresa.com', password: 'password',
    host: '127.0.0.1', port: 587, secure: false
  }), { statusCode: 400 });
  assert.throws(() => emailService.createTransporter({
    provider: 'custom', email: 'organizador@empresa.com', password: 'password',
    host: 'smtp.empresa.com', port: 25, secure: false
  }), { statusCode: 400 });
  assert.throws(() => emailService.createTransporter({
    provider: 'custom', email: 'organizador@empresa.com', password: 'password',
    host: 'smtp.empresa.com', port: 465, secure: false
  }), { statusCode: 400 });
});
