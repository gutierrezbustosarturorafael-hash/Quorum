const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { COOKIE_NAMES, getCookieToken } = require('../utils/authCookies');
const schema = new mongoose.Schema({
  _id: String,
  role: { type: String, enum: ['company', 'employee', 'reviewer'], required: true },
  accountId: { type: mongoose.Schema.Types.ObjectId, required: true },
  identityId: mongoose.Schema.Types.ObjectId,
  empresaId: mongoose.Schema.Types.ObjectId,
  credentialDigest: { type: String, required: true },
  expiresAt: { type: Date, required: true }
}, { versionKey: false });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
const AuthSession = mongoose.models.AuthSession || mongoose.model('AuthSession', schema);
const fail = (message = 'La sesion vencio o fue revocada.', statusCode = 401) => Object.assign(new Error(message), { statusCode });
const digest = value => crypto.createHmac('sha256', process.env.JWT_SECRET).update(String(value)).digest('hex');
const createAccountSelectionToken = (identityId, email) => jwt.sign({
  type: 'account-selection',
  identityId: String(identityId),
  email: String(email || '').trim().toLowerCase()
}, process.env.JWT_SECRET, { expiresIn: '5m', algorithm: 'HS256' });
const verifyAccountSelectionToken = token => {
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    throw fail('La selección venció. Inicia sesión nuevamente.');
  }
  if (payload.type !== 'account-selection'
    || !mongoose.isValidObjectId(payload.identityId)
    || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email || '')) {
    throw fail('La selección no es válida.');
  }
  return payload;
};
const checkCompany = async empresaId => {
  const company = await mongoose.model('Empresa').findById(empresaId).select('verificacion.estado').lean();
  if (!company) throw fail();
  if (company.verificacion?.estado === 'suspendida') throw fail('La empresa esta suspendida. Contacta al administrador.', 403);
};
const issueSession = async (role, claims, seconds, expectedPasswordHash) => {
  if (!Object.hasOwn(COOKIE_NAMES, role)) throw fail();
  const Account = mongoose.model(role === 'employee' ? 'Empleado' : 'Usuario');
  const filter = role === 'employee' ? { _id: claims.employeeId, empresaId: claims.empresaId }
    : claims.usuarioId ? { _id: claims.usuarioId } : { empresaId: claims.empresaId, email: claims.email };
  const account = await Account.findOne(filter)
    .select(role === 'employee' ? 'identityId empresaId' : 'identityId passwordHash empresaId')
    .lean();
  const identity = role !== 'reviewer' && account?.identityId
    ? await mongoose.model('EmpleadoCuenta').findById(account.identityId).select('passwordHash').lean()
    : null;
  const passwordHash = identity?.passwordHash || account?.passwordHash;
  if (!account || !passwordHash || (role === 'employee' && !identity)
    || (expectedPasswordHash && passwordHash !== expectedPasswordHash)) throw fail();
  if (role !== 'reviewer') await checkCompany(account.empresaId);
  const sid = crypto.randomBytes(32).toString('hex');
  await AuthSession.create({
    _id: sid,
    role,
    accountId: account._id,
    identityId: identity?._id,
    empresaId: account.empresaId,
    credentialDigest: digest(passwordHash),
    expiresAt: new Date(Date.now() + seconds * 1000)
  });
  return jwt.sign({
    ...claims,
    ...(identity ? { identityId: identity._id } : {}),
    sid
  }, process.env.JWT_SECRET, { expiresIn: seconds, algorithm: 'HS256' });
};
const validateSession = async (payload, role) => {
  const validPurpose = role === 'company' ? !payload.type && !payload.role
    : role === 'employee' ? payload.type === 'employee-account' && !payload.role
    : role === 'reviewer' ? payload.role === 'administrator' && !payload.type : false;
  if (!validPurpose) throw fail();
  if (!/^[a-f0-9]{64}$/.test(payload.sid || '')) throw fail();
  const session = await AuthSession.findOne({ _id: payload.sid, role, expiresAt: { $gt: new Date() } }).lean();
  if (!session) throw fail();
  if (role !== 'reviewer' && String(session.empresaId) !== String(payload.empresaId)) throw fail();
  if (role === 'employee' && (!mongoose.isValidObjectId(session.identityId)
    || !mongoose.isValidObjectId(payload.identityId)
    || String(session.accountId) !== String(payload.employeeId)
    || String(session.identityId) !== String(payload.identityId))) throw fail();
  if (role === 'company' && session.identityId
    && String(session.identityId) !== String(payload.identityId)) throw fail();
  if (role === 'reviewer' && String(session.accountId) !== String(payload.usuarioId)) throw fail();
  let passwordHash;
  if (role === 'employee') {
    const membership = await mongoose.model('Empleado')
      .findOne({ _id: session.accountId, empresaId: session.empresaId, identityId: session.identityId, tieneCuenta: true })
      .select('_id').lean();
    const identity = membership
      ? await mongoose.model('EmpleadoCuenta').findById(session.identityId).select('passwordHash').lean()
      : null;
    passwordHash = identity?.passwordHash;
  } else if (role === 'company') {
    const account = await mongoose.model('Usuario')
      .findOne({ _id: session.accountId, empresaId: session.empresaId })
      .select('identityId passwordHash').lean();
    const identity = account?.identityId && String(account.identityId) === String(session.identityId)
      ? await mongoose.model('EmpleadoCuenta').findById(session.identityId).select('passwordHash').lean()
      : null;
    passwordHash = identity?.passwordHash || (!session.identityId ? account?.passwordHash : null);
  } else {
    const account = await mongoose.model('Usuario')
      .findOne({ _id: session.accountId, empresaId: session.empresaId }).select('passwordHash').lean();
    passwordHash = account?.passwordHash;
  }
  if (!passwordHash || digest(passwordHash) !== session.credentialDigest) throw fail();
  if (role !== 'reviewer') await checkCompany(session.empresaId);
  return session;
};
const revokeSession = async (req, role) => {
  const token = getCookieToken(req, COOKIE_NAMES[role]);
  if (!token) return;
  let payload;
  try { payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] }); }
  catch { return; }
  if (payload.sid) await AuthSession.deleteOne({ _id: payload.sid, role });
};
module.exports = {
  issueSession,
  validateSession,
  revokeSession,
  createAccountSelectionToken,
  verifyAccountSelectionToken,
  initializeSessions: () => AuthSession.createIndexes()
};
