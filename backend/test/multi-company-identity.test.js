const { test, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
require('../src/models/empresaModel');
const EmpresaModel = require('../src/models/empresaModel');

afterEach(() => mock.restoreAll());

const query = value => ({
  select() { return this; },
  lean: async () => value
});
const resolvedQuery = value => ({
  select() { return this; },
  then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); }
});

test('a directivo already linked to another company gets a local membership instead of a 409', async () => {
  const Empresa = mongoose.model('Empresa');
  const Employee = mongoose.model('Empleado');
  const EmployeeIdentity = mongoose.model('EmpleadoCuenta');
  const companyId = new mongoose.Types.ObjectId();
  const identityId = new mongoose.Types.ObjectId();
  const savedMemberships = [];

  mock.method(Employee, 'deleteMany', async () => ({ deletedCount: 0 }));
  mock.method(Employee, 'findOne', filter => {
    assert.equal(String(filter.empresaId), String(companyId));
    assert.equal(filter.email, 'person@example.com');
    return null;
  });
  mock.method(EmployeeIdentity, 'findOne', () => query({ _id: identityId }));
  mock.method(Employee.prototype, 'save', async function saveMembership() {
    savedMemberships.push(this);
    return this;
  });
  mock.method(Empresa.prototype, 'save', async function saveCompany() { return this; });

  const company = new Empresa({
    _id: companyId,
    nombre: 'Empresa B',
    razonSocial: 'Empresa B, S.A.',
    representanteLegal: 'Directivo',
    telefonoContacto: '4491234567',
    directivos: [{ nombre: 'Persona', email: 'person@example.com', tieneCuenta: false }]
  });

  await EmpresaModel.syncManualDirectivoMembers(company);

  assert.equal(savedMemberships.length, 1);
  assert.equal(String(savedMemberships[0].empresaId), String(companyId));
  assert.equal(String(savedMemberships[0].identityId), String(identityId));
  assert.equal(savedMemberships[0].tieneCuenta, true);
  assert.equal(company.directivos[0].tieneCuenta, true);
  assert.equal(String(company.directivos[0].empleadoId), String(savedMemberships[0]._id));
});

test('legacy organizer and collaborator credentials require explicit linking when only one old password is provided', async () => {
  const identity = {
    _id: new mongoose.Types.ObjectId(),
    email: 'person@example.com',
    passwordHash: 'employee-hash'
  };
  const companyAccount = {
    _id: new mongoose.Types.ObjectId(),
    empresaId: new mongoose.Types.ObjectId(),
    identityId: null,
    passwordHash: 'organizer-hash'
  };
  mock.method(mongoose.model('EmpleadoCuenta'), 'findOne', () => query(identity));
  mock.method(mongoose.model('Usuario'), 'findOne', () => query(companyAccount));
  mock.method(bcrypt, 'compare', async (password, hash) => (
    (password === 'employee-old' && hash === 'employee-hash')
    || (password === 'organizer-old' && hash === 'organizer-hash')
  ));

  const result = await EmpresaModel.getEmployeeIdentityForLogin(
    'person@example.com',
    'employee-old'
  );

  assert.deepEqual(result, { requiresAccountLinking: true });
});

test('legacy account linking verifies both old passwords and installs one shared password', async () => {
  const identity = {
    _id: new mongoose.Types.ObjectId(),
    email: 'person@example.com',
    passwordHash: 'employee-hash'
  };
  const companyAccount = {
    _id: new mongoose.Types.ObjectId(),
    identityId: null,
    passwordHash: 'organizer-hash'
  };
  const userUpdates = [];
  const identityUpdates = [];
  mock.method(mongoose.model('EmpleadoCuenta'), 'findOne', () => resolvedQuery(identity));
  mock.method(mongoose.model('Usuario'), 'findOne', () => resolvedQuery(companyAccount));
  mock.method(bcrypt, 'compare', async (password, hash) => (
    (password === 'employee-old' && hash === 'employee-hash')
    || (password === 'organizer-old' && hash === 'organizer-hash')
  ));
  mock.method(bcrypt, 'hash', async password => `hash:${password}`);
  mock.method(mongoose.model('Usuario'), 'updateOne', async (filter, update) => {
    userUpdates.push({ filter, update });
    return { matchedCount: 1 };
  });
  mock.method(mongoose.model('EmpleadoCuenta'), 'updateOne', async (filter, update) => {
    identityUpdates.push({ filter, update });
    return { matchedCount: 1 };
  });

  await EmpresaModel.unifyAccountCredentials({
    email: 'person@example.com',
    organizerPassword: 'organizer-old',
    employeePassword: 'employee-old',
    newPassword: 'unified-new'
  });

  assert.equal(userUpdates.length, 1);
  assert.equal(identityUpdates.length, 1);
  assert.equal(userUpdates[0].update.$set.passwordHash, 'hash:unified-new');
  assert.equal(identityUpdates[0].update.$set.passwordHash, 'hash:unified-new');
  assert.ok(userUpdates[0].update.$set.identityId.equals(identity._id));
});
