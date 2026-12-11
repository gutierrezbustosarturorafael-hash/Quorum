const { test, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const EmpresaModel = require('../src/models/empresaModel');

const Empresa = mongoose.model('Empresa');
const Empleado = mongoose.model('Empleado');
const IndicadorPersonalEmpleado = mongoose.model('IndicadorPersonalEmpleado');

afterEach(() => mock.restoreAll());

const queryResult = value => ({
  select: () => Promise.resolve(value)
});

test('directivos without legacy leadership flags can see and manage indicators in assigned areas', async () => {
  const company = {
    departamentos: ['Producción'],
    directivos: [],
    subareasRegistradas: [{ area: 'Producción', subareas: ['Empaque'] }],
    objetivos: [
      { nombre: 'Meta de área', tipoArea: 'especifico', areasInvolucradas: ['Producción'], toObject() { return { ...this }; } },
      { nombre: 'Meta de subárea', tipoArea: 'especifico', areasInvolucradas: ['Empaque'], toObject() { return { ...this }; } },
      { nombre: 'Otra área', tipoArea: 'especifico', areasInvolucradas: ['Finanzas'], toObject() { return { ...this }; } },
      { nombre: 'Meta general', tipoArea: 'general', areasInvolucradas: [], toObject() { return { ...this }; } }
    ]
  };
  mock.method(Empresa, 'findById', () => ({
    select: fields => {
      assert.match(fields, /\bdepartamentos\b/);
      return Promise.resolve(company);
    }
  }));
  mock.method(Empleado, 'find', () => ({
    select: () => ({ lean: async () => [] })
  }));
  const manager = {
    rol: 'directivo',
    area: 'Producción',
    areasACargo: [],
    asignacionConfirmada: true,
    esJefeDepartamento: false,
    esJefeEmpresa: false,
    dirigeSubareas: false
  };

  const objectives = await EmpresaModel.getEmployeeAreaObjectives(new mongoose.Types.ObjectId(), manager);

  assert.deepEqual(objectives.map(objective => objective.nombre), ['Meta de área', 'Meta de subárea']);
  assert.equal(objectives.every(objective => objective.canAdministrar), true);
});

test('collaborators can view only indicators matching their area or subarea', async () => {
  const company = {
    objetivos: [
      { nombre: 'Meta de área', tipoArea: 'especifico', areasInvolucradas: ['Producción'], toObject() { return { ...this }; } },
      { nombre: 'Meta de subárea', tipoArea: 'especifico', areasInvolucradas: ['Empaque'], toObject() { return { ...this }; } },
      { nombre: 'Otra área', tipoArea: 'especifico', areasInvolucradas: ['Finanzas'], toObject() { return { ...this }; } },
      { nombre: 'Meta general', tipoArea: 'general', areasInvolucradas: [], toObject() { return { ...this }; } }
    ]
  };
  mock.method(Empresa, 'findById', () => queryResult(company));
  const collaborator = {
    rol: 'trabajador',
    area: 'Producción',
    subarea: 'Empaque',
    asignacionConfirmada: true
  };

  const objectives = await EmpresaModel.getEmployeeAreaObjectives(new mongoose.Types.ObjectId(), collaborator);

  assert.deepEqual(objectives.map(objective => objective.nombre), ['Meta de área', 'Meta de subárea']);
  assert.equal(objectives.some(objective => objective.canAdministrar), false);
});

test('area managers cannot create a shared indicator outside their assigned area', async () => {
  const company = {
    departamentos: ['Producción'],
    directivos: [],
    subareasRegistradas: [],
    objetivos: [],
    save: async () => {}
  };
  mock.method(Empresa, 'findById', () => queryResult(company));
  mock.method(Empleado, 'find', () => ({
    select: () => ({ lean: async () => [] })
  }));

  await assert.rejects(
    EmpresaModel.createEmployeeAreaObjective(
      new mongoose.Types.ObjectId(),
      { rol: 'directivo', area: 'Producción', asignacionConfirmada: true },
      { nombre: 'Indicador ajeno', tipoArea: 'especifico', areasInvolucradas: ['Finanzas'] }
    ),
    error => error.statusCode === 403
  );
  assert.equal(company.objetivos.length, 0);
});
