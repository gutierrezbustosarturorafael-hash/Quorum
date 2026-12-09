const { test, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const EmpresaModel = require('../src/models/empresaModel');

const Reunion = mongoose.model('Reunion');

afterEach(() => mock.restoreAll());

test('directivo agreement ledger includes assigned areas and excludes company-wide meetings', async () => {
  const meetings = [
    {
      _id: 'company-wide-meeting',
      titulo: 'Reunión general',
      fecha: '2030-01-01',
      esParaTodos: true,
      acuerdos: [{ _id: 'company-wide-agreement', descripcion: 'Acuerdo general' }]
    },
    {
      _id: 'assigned-area-meeting',
      titulo: 'Reunión de ventas',
      fecha: '2030-01-02',
      departamentos: ['Ventas'],
      acuerdos: [{ _id: 'assigned-area-agreement', descripcion: 'Acuerdo de ventas' }]
    },
    {
      _id: 'other-area-meeting',
      titulo: 'Reunión de marketing',
      fecha: '2030-01-03',
      departamentos: ['Marketing'],
      acuerdos: [{ _id: 'other-area-agreement', descripcion: 'Acuerdo de marketing' }]
    }
  ];
  mock.method(Reunion, 'find', () => ({
    select() { return this; },
    sort() { return this; },
    lean: async () => meetings
  }));

  const agreements = await EmpresaModel.getAgreementLedger('company-id', ['Ventas']);

  assert.deepEqual(agreements.map(agreement => agreement.acuerdoId), ['assigned-area-agreement']);
});

test('directivo cannot update agreements outside assigned areas', async () => {
  const agreementId = new mongoose.Types.ObjectId().toString();
  const meeting = {
    esParaTodos: true,
    departamentos: [],
    cronograma: [],
    seguimientos: [],
    acuerdos: { id: () => ({ _id: agreementId, estado: 'pendiente', activo: true }) }
  };
  mock.method(EmpresaModel, 'findReunion', async () => meeting);
  const update = () => EmpresaModel.updateAgreementStatus(
    'company-id',
    new mongoose.Types.ObjectId().toString(),
    agreementId,
    'completado',
    { nombre: 'Directivo', email: 'directivo@example.com' },
    '',
    ['Ventas']
  );

  await assert.rejects(
    update(),
    { statusCode: 404, message: 'No se encontró el acuerdo en tus áreas asignadas.' }
  );

  meeting.esParaTodos = false;
  meeting.departamentos = ['Marketing'];
  await assert.rejects(
    update(),
    { statusCode: 404, message: 'No se encontró el acuerdo en tus áreas asignadas.' }
  );
});

test('meeting updates preserve agreement history, record status changes and archive removed agreements', async () => {
  const meeting = {
    convocatoriaImagenes: [],
    acuerdos: [
      {
        _id: 'agreement-to-update',
        descripcion: 'Acuerdo vigente',
        estado: 'pendiente',
        activo: true,
        historial: [{ accion: 'creado', estado: 'pendiente', actorNombre: 'Organizador' }]
      },
      {
        _id: 'agreement-to-remove',
        descripcion: 'Acuerdo retirado',
        estado: 'en-proceso',
        activo: true,
        historial: []
      }
    ],
    async save() {
      this.saved = true;
      return this;
    }
  };
  mock.method(EmpresaModel, 'findReunion', async () => meeting);

  const result = await EmpresaModel.updateReunion('company-id', 'meeting-id', {
    acuerdos: [
      {
        _id: 'agreement-to-update',
        descripcion: 'Acuerdo vigente',
        estado: 'completado'
      },
      {
        descripcion: 'Acuerdo nuevo',
        estado: 'pendiente'
      }
    ]
  }, {
    tipo: 'organizador',
    nombre: 'Organizador',
    email: 'organizador@example.com'
  });

  assert.equal(result.saved, true);
  assert.deepEqual(result.acuerdos.map(agreement => agreement.activo), [true, true, false]);
  assert.deepEqual(
    result.acuerdos[0].historial.map(event => [event.accion, event.estado]),
    [['creado', 'pendiente'], ['estado', 'completado']]
  );
  assert.deepEqual(
    result.acuerdos[1].historial.map(event => [event.accion, event.estado]),
    [['creado', 'pendiente']]
  );
  assert.deepEqual(
    result.acuerdos[2].historial.map(event => [event.accion, event.estado]),
    [['archivado', 'en-proceso']]
  );
});
