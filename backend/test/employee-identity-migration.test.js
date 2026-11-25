const { test, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
require('../src/models/empresaModel');
const { migrateEmployeeIdentities } = require('../src/services/employeeIdentityMigration');
const Employee = mongoose.model('Empleado');
const EmployeeIdentity = mongoose.model('EmpleadoCuenta');
const User = mongoose.model('Usuario');

afterEach(() => mock.restoreAll());

const query = value => ({
  select() { return this; },
  lean: async () => value
});

test('migration shares legacy credentials across company profiles and replaces global email uniqueness', async () => {
  const identityId = new mongoose.Types.ObjectId();
  const employees = [
    { _id: new mongoose.Types.ObjectId(), empresaId: new mongoose.Types.ObjectId(), email: 'Person@Example.com', passwordHash: 'bcrypt-hash' },
    { _id: new mongoose.Types.ObjectId(), empresaId: new mongoose.Types.ObjectId(), email: 'person@example.com' }
  ];
  const identities = new Map();
  const updates = [];
  const userUpdates = [];
  const droppedIndexes = [];
  const createdIndexes = [];

  mock.method(EmployeeIdentity.collection, 'createIndex', async () => 'email_1');
  mock.method(User.collection, 'createIndex', async () => 'identityId_1');
  mock.method(Employee.collection, 'find', () => ({ toArray: async () => employees }));
  mock.method(User.collection, 'find', () => ({
    toArray: async () => [{
      _id: new mongoose.Types.ObjectId(),
      email: 'person@example.com',
      passwordHash: 'bcrypt-hash'
    }]
  }));
  mock.method(User.collection, 'updateOne', async (filter, update) => { userUpdates.push({ filter, update }); });
  mock.method(EmployeeIdentity, 'findOne', ({ email }) => query(identities.get(email) || null));
  mock.method(EmployeeIdentity, 'create', async data => {
    const identity = { _id: identityId, ...data };
    identities.set(data.email, identity);
    return identity;
  });
  mock.method(EmployeeIdentity, 'find', () => query([...identities.values()]));
  mock.method(Employee.collection, 'updateOne', async (filter, update) => { updates.push({ filter, update }); });
  mock.method(Employee.collection, 'indexes', async () => [{ name: 'email_1', key: { email: 1 }, unique: true }]);
  mock.method(Employee.collection, 'dropIndex', async name => { droppedIndexes.push(name); });
  mock.method(Employee.collection, 'createIndex', async (keys, options) => { createdIndexes.push({ keys, options }); });

  await migrateEmployeeIdentities();

  assert.equal(identities.size, 1);
  assert.equal(updates.length, 2);
  assert.ok(updates.every(({ update }) => update.$set.identityId.equals(identityId)));
  assert.ok(updates.every(({ update }) => update.$set.tieneCuenta));
  assert.ok(updates.every(({ update }) => Object.hasOwn(update.$unset, 'passwordHash')));
  assert.equal(userUpdates.length, 1);
  assert.ok(userUpdates[0].update.$set.identityId.equals(identityId));
  assert.deepEqual(droppedIndexes, ['email_1']);
  assert.deepEqual(createdIndexes[0].keys, { empresaId: 1, email: 1 });
  assert.equal(createdIndexes[0].options.unique, true);
});

test('migration stops before changing indexes when legacy profiles have conflicting passwords', async () => {
  const employees = [
    { _id: new mongoose.Types.ObjectId(), empresaId: new mongoose.Types.ObjectId(), email: 'person@example.com', passwordHash: 'hash-one' },
    { _id: new mongoose.Types.ObjectId(), empresaId: new mongoose.Types.ObjectId(), email: 'person@example.com', passwordHash: 'hash-two' }
  ];
  const dropIndex = mock.method(Employee.collection, 'dropIndex', async () => {});

  mock.method(EmployeeIdentity.collection, 'createIndex', async () => 'email_1');
  mock.method(User.collection, 'createIndex', async () => 'identityId_1');
  mock.method(Employee.collection, 'find', () => ({ toArray: async () => employees }));

  await assert.rejects(migrateEmployeeIdentities(), /contraseñas distintas/);
  assert.equal(dropIndex.mock.callCount(), 0);
});

test('migration does not merge organizer and collaborator accounts with different hashes', async () => {
  const employeeIdentityId = new mongoose.Types.ObjectId();
  const employees = [{
    _id: new mongoose.Types.ObjectId(),
    empresaId: new mongoose.Types.ObjectId(),
    email: 'person@example.com',
    passwordHash: 'employee-hash'
  }];
  const identities = new Map();
  const userUpdates = [];
  mock.method(EmployeeIdentity.collection, 'createIndex', async () => 'email_1');
  mock.method(User.collection, 'createIndex', async () => 'identityId_1');
  mock.method(Employee.collection, 'find', () => ({ toArray: async () => employees }));
  mock.method(User.collection, 'find', () => ({
    toArray: async () => [{
      _id: new mongoose.Types.ObjectId(),
      email: 'person@example.com',
      passwordHash: 'organizer-hash'
    }]
  }));
  mock.method(User.collection, 'updateOne', async (filter, update) => { userUpdates.push({ filter, update }); });
  mock.method(EmployeeIdentity, 'findOne', ({ email }) => query(identities.get(email) || null));
  mock.method(EmployeeIdentity, 'create', async data => {
    const identity = { _id: employeeIdentityId, ...data };
    identities.set(data.email, identity);
    return identity;
  });
  mock.method(EmployeeIdentity, 'find', () => query([...identities.values()]));
  mock.method(Employee.collection, 'updateOne', async () => {});
  mock.method(Employee.collection, 'indexes', async () => []);
  mock.method(Employee.collection, 'createIndex', async () => {});

  await migrateEmployeeIdentities();

  assert.equal(userUpdates.length, 0);
});

test('migration creates a shared identity for organizer-only accounts', async () => {
  const identityId = new mongoose.Types.ObjectId();
  const user = {
    _id: new mongoose.Types.ObjectId(),
    email: 'organizer@example.com',
    passwordHash: 'organizer-hash'
  };
  const userUpdates = [];
  mock.method(EmployeeIdentity.collection, 'createIndex', async () => 'email_1');
  mock.method(User.collection, 'createIndex', async () => 'identityId_1');
  mock.method(Employee.collection, 'find', () => ({ toArray: async () => [] }));
  mock.method(User.collection, 'find', () => ({ toArray: async () => [user] }));
  mock.method(User.collection, 'updateOne', async (filter, update) => { userUpdates.push({ filter, update }); });
  mock.method(EmployeeIdentity, 'findOne', () => query(null));
  mock.method(EmployeeIdentity, 'create', async data => ({ _id: identityId, ...data }));
  mock.method(EmployeeIdentity, 'find', () => query([{
    _id: identityId,
    email: user.email,
    passwordHash: user.passwordHash
  }]));
  mock.method(Employee.collection, 'indexes', async () => []);
  mock.method(Employee.collection, 'createIndex', async () => {});

  await migrateEmployeeIdentities();

  assert.equal(userUpdates.length, 1);
  assert.ok(userUpdates[0].update.$set.identityId.equals(identityId));
  assert.equal(userUpdates[0].update.$set.passwordHash, user.passwordHash);
});
