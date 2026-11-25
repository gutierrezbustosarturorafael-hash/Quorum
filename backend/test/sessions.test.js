const { test, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
require('../src/models/empresaModel');
const sessions = require('../src/services/sessions');
const companyAuth = require('../src/middleware/auth');
const { COOKIE_NAMES } = require('../src/utils/authCookies');
process.env.JWT_SECRET = 'dummy-session-regression-secret-of-sufficient-length';
afterEach(() => mock.restoreAll());
const query = value => ({ select() { return this; }, lean: async () => value });
const response = () => ({ statusCode: 200, status(value) { this.statusCode = value; return this; }, json(value) { this.body = value; return this; } });

test('session registry rejects legacy, expired, revoked and password-changed tokens', async () => {
  const accountId = new mongoose.Types.ObjectId(), companyId = new mongoose.Types.ObjectId();
  const payload = { sid: 'a'.repeat(64), empresaId: String(companyId) };
  let record = null;
  let password = 'hash-one';
  mock.method(mongoose.model('AuthSession'), 'findOne', () => query(record));
  mock.method(mongoose.model('Usuario'), 'findOne', () => query({ passwordHash: password }));
  mock.method(mongoose.model('Empresa'), 'findById', () => query({ verificacion: { estado: 'aprobada' } }));
  await assert.rejects(sessions.validateSession({ empresaId: String(companyId) }, 'company'), { statusCode: 401 });
  await assert.rejects(sessions.validateSession({ ...payload, type: 'meeting-file' }, 'company'), { statusCode: 401 });
  await assert.rejects(sessions.validateSession(payload, 'company'), { statusCode: 401 });
  record = { _id: payload.sid, accountId, empresaId: companyId, credentialDigest: crypto.createHmac('sha256', process.env.JWT_SECRET).update(password).digest('hex') };
  assert.equal((await sessions.validateSession(payload, 'company'))._id, payload.sid);
  password = 'hash-two';
  await assert.rejects(sessions.validateSession(payload, 'company'), { statusCode: 401 });
  password = 'hash-one';
  await assert.rejects(sessions.validateSession({ ...payload, empresaId: String(new mongoose.Types.ObjectId()) }, 'company'), { statusCode: 401 });
});

test('employee sessions bind one company membership to the shared credential identity', async () => {
  const employeeId = new mongoose.Types.ObjectId();
  const identityId = new mongoose.Types.ObjectId();
  const companyId = new mongoose.Types.ObjectId();
  const sid = 'c'.repeat(64);
  let passwordHash = 'shared-password-hash';
  const record = {
    _id: sid,
    role: 'employee',
    accountId: employeeId,
    identityId,
    empresaId: companyId,
    credentialDigest: crypto.createHmac('sha256', process.env.JWT_SECRET).update(passwordHash).digest('hex')
  };
  mock.method(mongoose.model('AuthSession'), 'findOne', () => query(record));
  mock.method(mongoose.model('Empleado'), 'findOne', filter => {
    assert.deepEqual(filter, { _id: employeeId, empresaId: companyId, identityId, tieneCuenta: true });
    return query({ _id: employeeId });
  });
  mock.method(mongoose.model('EmpleadoCuenta'), 'findById', () => query({ passwordHash }));
  mock.method(mongoose.model('Empresa'), 'findById', () => query({ verificacion: { estado: 'aprobada' } }));
  const payload = {
    sid,
    type: 'employee-account',
    employeeId: String(employeeId),
    identityId: String(identityId),
    empresaId: String(companyId)
  };

  assert.equal((await sessions.validateSession(payload, 'employee'))._id, sid);
  passwordHash = 'changed-shared-hash';
  await assert.rejects(sessions.validateSession(payload, 'employee'), { statusCode: 401 });
});

test('organizer sessions use the shared identity credential after role unification', async () => {
  const userId = new mongoose.Types.ObjectId();
  const identityId = new mongoose.Types.ObjectId();
  const companyId = new mongoose.Types.ObjectId();
  const sharedHash = 'shared-credential-hash';
  let sessionRecord;
  const user = { _id: userId, empresaId: companyId, identityId, passwordHash: sharedHash };
  mock.method(mongoose.model('Usuario'), 'findOne', () => query(user));
  mock.method(mongoose.model('EmpleadoCuenta'), 'findById', () => query({
    _id: identityId,
    passwordHash: sharedHash
  }));
  mock.method(mongoose.model('Empresa'), 'findById', () => query({ verificacion: { estado: 'aprobada' } }));
  mock.method(mongoose.model('AuthSession'), 'create', async record => {
    sessionRecord = record;
    return record;
  });
  mock.method(mongoose.model('AuthSession'), 'findOne', () => query(sessionRecord));

  const token = await sessions.issueSession('company', {
    usuarioId: userId,
    empresaId: companyId,
    email: 'person@example.com'
  }, 600, sharedHash);
  const payload = jwt.verify(token, process.env.JWT_SECRET);
  assert.equal(String(payload.identityId), String(identityId));
  assert.equal(sessionRecord.identityId, identityId);
  assert.equal((await sessions.validateSession(payload, 'company'))._id, sessionRecord._id);

  const selectionToken = sessions.createAccountSelectionToken(identityId, 'person@example.com');
  const selection = sessions.verifyAccountSelectionToken(selectionToken);
  assert.equal(selection.email, 'person@example.com');
  assert.equal(String(selection.identityId), String(identityId));
  assert.throws(() => sessions.verifyAccountSelectionToken(`${selectionToken}tampered`), { statusCode: 401 });
});

test('company suspension is checked on every protected request, including an existing session', async () => {
  const companyId = String(new mongoose.Types.ObjectId());
  mock.method(sessions, 'validateSession', async () => { throw Object.assign(new Error('suspendida'), { statusCode: 403 }); });
  const token = jwt.sign({ empresaId: companyId, sid: 'a'.repeat(64) }, process.env.JWT_SECRET);
  const res = response();
  await companyAuth({ headers: { cookie: COOKIE_NAMES.company + '=' + token } }, res, () => assert.fail('Suspended access must not reach handler'));
  assert.equal(res.statusCode, 403);
});

test('logout revokes only the selected role and session, and invalid cookies are harmless', async () => {
  const remove = mock.method(mongoose.model('AuthSession'), 'deleteOne', async () => ({ deletedCount: 1 }));
  const sid = 'b'.repeat(64);
  const token = jwt.sign({ sid }, process.env.JWT_SECRET);
  await sessions.revokeSession({ headers: { cookie: COOKIE_NAMES.employee + '=' + token } }, 'employee');
  assert.deepEqual(remove.mock.calls[0].arguments[0], { _id: sid, role: 'employee' });
  await sessions.revokeSession({ headers: { cookie: COOKIE_NAMES.employee + '=invalid' } }, 'employee');
  assert.equal(remove.mock.callCount(), 1);
});

test('new sessions refuse suspended companies and password-change races', async () => {
  const companyId = String(new mongoose.Types.ObjectId());
  mock.method(mongoose.model('Usuario'), 'findOne', () => query({ _id: new mongoose.Types.ObjectId(), empresaId: companyId, passwordHash: 'current' }));
  mock.method(mongoose.model('Empresa'), 'findById', () => query({ verificacion: { estado: 'suspendida' } }));
  await assert.rejects(sessions.issueSession('company', { empresaId: companyId, email: 'dummy@example.test' }, 60, 'old'), { statusCode: 401 });
  await assert.rejects(sessions.issueSession('company', { empresaId: companyId, email: 'dummy@example.test' }, 60, 'current'), { statusCode: 403 });
});
