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

test('custom SMTP verification prefers SSL/TLS on 465 and returns the working connection', async () => {
  let transportOptions;
  const transport = {
    verify: async () => {},
    close() {}
  };
  mock.method(nodemailer, 'createTransport', options => {
    transportOptions = options;
    return transport;
  });

  const connection = await emailService.verifySmtpCredentials({
    provider: 'custom',
    email: 'buzon@empresa.com',
    password: 'mailbox password',
    host: 'mail.empresa.com'
  });

  assert.deepEqual(connection, { port: 465, secure: true });
  assert.equal(transportOptions.port, 465);
  assert.equal(transportOptions.secure, true);
});

test('custom SMTP falls back to STARTTLS when SSL/TLS port 465 is unreachable', async () => {
  const attemptedPorts = [];
  mock.method(nodemailer, 'createTransport', options => {
    attemptedPorts.push(options.port);
    return {
      verify: async () => {
        if (options.port === 465) {
          const error = new Error('Connection refused');
          error.code = 'ECONNREFUSED';
          throw error;
        }
      },
      close() {}
    };
  });

  const connection = await emailService.verifySmtpCredentials({
    provider: 'custom',
    email: 'buzon@empresa.com',
    password: 'mailbox password',
    host: 'mail.empresa.com'
  });

  assert.deepEqual(attemptedPorts, [465, 587]);
  assert.deepEqual(connection, { port: 587, secure: false });
});
