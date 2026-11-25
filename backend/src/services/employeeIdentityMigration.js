const mongoose = require('mongoose');
require('../models/empresaModel');

const Employee = mongoose.model('Empleado');
const EmployeeIdentity = mongoose.model('EmpleadoCuenta');
const User = mongoose.model('Usuario');

const isMissingCollection = error => error.code === 26 || error.codeName === 'NamespaceNotFound';

const migrateEmployeeIdentities = async () => {
  await EmployeeIdentity.collection.createIndex({ email: 1 }, { unique: true, name: 'email_1' });

  let employees = [];
  try {
    employees = await Employee.collection.find({}, {
      projection: { _id: 1, empresaId: 1, email: 1, passwordHash: 1, identityId: 1, tieneCuenta: 1 }
    }).toArray();
  } catch (error) {
    if (!isMissingCollection(error)) throw error;
  }

  const legacyHashes = new Map();
  const companyEmails = new Set();
  for (const employee of employees) {
    const email = String(employee.email || '').trim().toLowerCase();
    if (!email || !employee.empresaId) {
      throw new Error('No se puede migrar un perfil de colaborador: falta su empresa o correo.');
    }
    const companyEmailKey = `${employee.empresaId}:${email}`;
    if (companyEmails.has(companyEmailKey)) {
      throw new Error('No se puede migrar el directorio: hay correos duplicados dentro de una misma empresa.');
    }
    companyEmails.add(companyEmailKey);
    const passwordHash = String(employee.passwordHash || '');
    if (!passwordHash) continue;
    const currentHash = legacyHashes.get(email);
    if (currentHash && currentHash !== passwordHash) {
      throw new Error(`No se puede migrar la cuenta de colaborador ${email}: hay contraseñas distintas entre sus perfiles.`);
    }
    legacyHashes.set(email, passwordHash);
  }

  for (const [email, passwordHash] of legacyHashes) {
    let identity = await EmployeeIdentity.findOne({ email }).select('passwordHash').lean();
    if (identity && identity.passwordHash !== passwordHash) {
      throw new Error(`No se puede migrar la cuenta de colaborador ${email}: la identidad existente tiene otra contraseña.`);
    }
    if (!identity) {
      try {
        await EmployeeIdentity.create({ email, passwordHash });
      } catch (error) {
        if (error.code !== 11000) throw error;
        identity = await EmployeeIdentity.findOne({ email }).select('passwordHash').lean();
        if (!identity || identity.passwordHash !== passwordHash) throw error;
      }
    }
  }

  const identitiesByEmail = new Map();
  const identitiesById = new Map();
  for (const identity of await EmployeeIdentity.find({}).select('_id email passwordHash').lean()) {
    identitiesByEmail.set(identity.email, identity);
    identitiesById.set(String(identity._id), identity);
  }

  for (const employee of employees) {
    const email = String(employee.email || '').trim().toLowerCase();
    const linkedIdentity = employee.identityId
      ? identitiesById.get(String(employee.identityId))
      : null;
    if (linkedIdentity && linkedIdentity.email !== email) {
      throw new Error('No se puede migrar un perfil de colaborador: su correo no coincide con la identidad vinculada.');
    }
    const identityId = linkedIdentity?._id || identitiesByEmail.get(email)?._id || null;
    const alreadyMigrated = employee.email === email
      && String(employee.identityId || '') === String(identityId || '')
      && Boolean(employee.tieneCuenta) === Boolean(identityId)
      && !Object.hasOwn(employee, 'passwordHash');
    if (alreadyMigrated) continue;
    const update = {
      $set: { email, identityId, tieneCuenta: Boolean(identityId) },
      $unset: { passwordHash: '' }
    };
    await Employee.collection.updateOne({ _id: employee._id }, update);
  }

  let users = [];
  try {
    users = await User.collection.find({}, {
      projection: { _id: 1, email: 1, passwordHash: 1, identityId: 1 }
    }).toArray();
  } catch (error) {
    if (!isMissingCollection(error)) throw error;
  }

  let pendingAccountLinks = 0;
  for (const user of users) {
    const email = String(user.email || '').trim().toLowerCase();
    if (!email || !user.passwordHash) {
      throw new Error('No se puede migrar una cuenta organizadora: falta su correo o contraseña.');
    }

    const linkedIdentity = user.identityId
      ? identitiesById.get(String(user.identityId))
      : null;
    if (linkedIdentity && linkedIdentity.email !== email) {
      throw new Error('No se puede migrar una cuenta organizadora: su correo no coincide con la identidad vinculada.');
    }

    let identity = linkedIdentity || identitiesByEmail.get(email);
    if (!identity) {
      try {
        const created = await EmployeeIdentity.create({ email, passwordHash: user.passwordHash });
        identity = { _id: created._id, email, passwordHash: user.passwordHash };
      } catch (error) {
        if (error.code !== 11000) throw error;
        identity = await EmployeeIdentity.findOne({ email }).select('_id email passwordHash').lean();
        if (!identity) throw error;
      }
      identitiesByEmail.set(email, identity);
      identitiesById.set(String(identity._id), identity);
    }

    if (linkedIdentity || identity.passwordHash === user.passwordHash) {
      await User.collection.updateOne(
        { _id: user._id },
        { $set: { email, identityId: identity._id, passwordHash: identity.passwordHash } }
      );
    } else {
      pendingAccountLinks += 1;
    }
  }
  if (pendingAccountLinks) {
    console.warn(`Account identity migration left ${pendingAccountLinks} organizer/collaborator account pair(s) for verified linking at sign-in.`);
  }

  let indexes = [];
  try {
    indexes = await Employee.collection.indexes();
  } catch (error) {
    if (!isMissingCollection(error)) throw error;
  }
  for (const index of indexes) {
    const keys = Object.keys(index.key || {});
    if (index.unique && keys.length === 1 && index.key.email === 1) {
      await Employee.collection.dropIndex(index.name);
    }
  }
  await Employee.collection.createIndex(
    { empresaId: 1, email: 1 },
    { unique: true, name: 'empresaId_1_email_1' }
  );
  await Employee.collection.createIndex(
    { identityId: 1, tieneCuenta: 1 },
    { name: 'identityId_1_tieneCuenta_1' }
  );
  await User.collection.createIndex({ identityId: 1 }, { name: 'identityId_1' });
};

module.exports = { migrateEmployeeIdentities };
