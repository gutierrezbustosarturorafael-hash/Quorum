const { test, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const EmpresaModel = require('../src/models/empresaModel');

const Empleado = mongoose.model('Empleado');
const EmpleadoCuenta = mongoose.model('EmpleadoCuenta');
const Usuario = mongoose.model('Usuario');
const Empresa = mongoose.model('Empresa');
const IndicadorPersonalEmpleado = mongoose.model('IndicadorPersonalEmpleado');

afterEach(() => mock.restoreAll());

const query = value => ({
  session() { return this; },
  select() { return this; },
  lean() { return Promise.resolve(value); },
  then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); }
});

test('organizer email change synchronizes linked login identity and employee memberships', async () => {
  const identityId = new mongoose.Types.ObjectId();
  const current = {
    _id: new mongoose.Types.ObjectId(),
    empresaId: new mongoose.Types.ObjectId(),
    identityId,
    email: 'old@example.com',
    tieneCuenta: true,
    save: async () => {}
  };
  const linked = {
    _id: new mongoose.Types.ObjectId(),
    empresaId: new mongoose.Types.ObjectId(),
    identityId,
    email: 'old@example.com',
    save: async () => {}
  };
  const identity = {
    _id: identityId,
    email: 'old@example.com',
    save: async () => {}
  };
  const session = {
    withTransaction: async callback => callback(),
    endSession: async () => {}
  };
  mock.method(mongoose, 'startSession', async () => session);
  mock.method(Empleado, 'findOne', () => query(current));
  mock.method(Empleado, 'find', () => query([current, linked]));
  mock.method(Empleado, 'exists', () => query(null));
  mock.method(EmpleadoCuenta, 'findById', () => query(identity));
  mock.method(EmpleadoCuenta, 'findOne', () => query(null));
  mock.method(Usuario, 'findOne', () => query(null));
  const updateAccounts = mock.method(Usuario, 'updateMany', async () => ({ modifiedCount: 1 }));
  const syncDirector = mock.method(EmpresaModel, 'syncEmpleadoDirectivo', async () => {});

  await EmpresaModel.updateEmployeeLoginEmail(current.empresaId, current._id, ' New.Email@example.com ');

  assert.equal(identity.email, 'new.email@example.com');
  assert.equal(current.email, 'new.email@example.com');
  assert.equal(linked.email, 'new.email@example.com');
  assert.equal(updateAccounts.mock.calls[0].arguments[0].identityId, identityId);
  assert.deepEqual(updateAccounts.mock.calls[0].arguments[1], { $set: { email: 'new.email@example.com' } });
  assert.equal(syncDirector.mock.callCount(), 2);
});

test('organizer profile update keeps the new email on the edited employee record', async () => {
  const companyId = new mongoose.Types.ObjectId();
  const employeeId = new mongoose.Types.ObjectId();
  const employee = {
    _id: employeeId,
    empresaId: companyId,
    email: 'old@example.com',
    rol: 'trabajador',
    area: 'Ventas',
    areasACargo: [],
    subarea: '',
    esJefeDepartamento: false,
    esJefeEmpresa: false,
    dirigeSubareas: false,
    subareas: [],
    save: async () => {}
  };
  const company = { departamentos: ['Ventas'], directivos: [], subareasRegistradas: [] };
  mock.method(Empleado, 'findOne', () => query(employee));
  mock.method(Empresa, 'findById', () => ({
    select: () => Promise.resolve(company)
  }));
  const changeEmail = mock.method(EmpresaModel, 'updateEmployeeLoginEmail', async () => {});
  mock.method(EmpresaModel, 'syncEmpleadoDirectivo', async () => {});
  mock.method(IndicadorPersonalEmpleado, 'updateMany', async () => {});
  mock.method(EmpresaModel, 'getEmpleadoProfile', async () => ({ ...employee }));

  await EmpresaModel.updateEmpleadoProfile(companyId, employeeId, {
    nombre: 'Colaborador',
    email: 'new@example.com',
    rol: 'trabajador',
    area: 'Ventas'
  });

  assert.equal(changeEmail.mock.callCount(), 1);
  assert.equal(employee.email, 'new@example.com');
});
