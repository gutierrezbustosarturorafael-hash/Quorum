const { test, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const EmpresaModel = require('../src/models/empresaModel');

const IndicadorPersonalEmpleado = mongoose.model('IndicadorPersonalEmpleado');

afterEach(() => mock.restoreAll());

test('new personal objectives start their progress history', async () => {
  mock.method(IndicadorPersonalEmpleado.prototype, 'save', async function () {
    return this;
  });

  const objective = await EmpresaModel.createEmployeePersonalObjective(
    new mongoose.Types.ObjectId(),
    new mongoose.Types.ObjectId(),
    'Producción',
    { nombre: 'Mejorar productividad', progreso: 20, notaAvance: 'Primer avance' },
    'empleado'
  );

  assert.equal(objective.historialProgreso.length, 1);
  assert.equal(objective.historialProgreso[0].progreso, 20);
  assert.equal(objective.historialProgreso[0].nota, 'Primer avance');
  assert.equal(objective.historialProgreso[0].registradoPor, 'empleado');
});

test('indicator updates append progress history only for progress changes or notes', async () => {
  const objective = {
    progreso: 40,
    historialProgreso: [],
    save: async function () { return this; }
  };
  mock.method(IndicadorPersonalEmpleado, 'findOne', async () => objective);

  await EmpresaModel.updateEmployeePersonalObjective(
    new mongoose.Types.ObjectId(),
    new mongoose.Types.ObjectId(),
    new mongoose.Types.ObjectId(),
    { progreso: 65, notaAvance: 'Se completó una mejora mensual' },
    'organizador'
  );
  assert.deepEqual(objective.historialProgreso[0], {
    progreso: 65,
    nota: 'Se completó una mejora mensual',
    registradoPor: 'organizador'
  });

  await EmpresaModel.updateEmployeePersonalObjective(
    new mongoose.Types.ObjectId(),
    new mongoose.Types.ObjectId(),
    new mongoose.Types.ObjectId(),
    { nombre: 'Mejorar productividad' },
    'empleado'
  );
  assert.equal(objective.historialProgreso.length, 1);

  await EmpresaModel.updateEmployeePersonalObjective(
    new mongoose.Types.ObjectId(),
    new mongoose.Types.ObjectId(),
    new mongoose.Types.ObjectId(),
    { notaAvance: 'Se mantuvo el avance' },
    'empleado'
  );
  assert.equal(objective.historialProgreso.length, 2);
  assert.equal(objective.historialProgreso[1].progreso, 65);
  assert.equal(objective.historialProgreso[1].registradoPor, 'empleado');
});
