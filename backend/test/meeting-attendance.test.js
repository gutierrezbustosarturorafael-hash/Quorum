const { test, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const EmpresaModel = require('../src/models/empresaModel');

afterEach(() => mock.restoreAll());

test('meeting attendance saves normalized participant records within the meeting company', async () => {
  const meeting = {
    asistencia: [],
    async save() {
      this.saved = true;
    }
  };
  mock.method(EmpresaModel, 'findReunion', async (empresaId, reunionId) => {
    assert.equal(empresaId, 'company-id');
    assert.equal(reunionId, 'meeting-id');
    return meeting;
  });

  const asistencia = await EmpresaModel.updateMeetingAttendance('company-id', 'meeting-id', [{
    personaId: 'colaborador:employee-id',
    nombre: '  Persona  ',
    area: '  Ventas  ',
    tipo: 'colaborador',
    estatus: 'retardo',
    horaLlegada: ' 09:05 '
  }]);

  assert.equal(meeting.saved, true);
  assert.deepEqual(asistencia, [{
    personaId: 'colaborador:employee-id',
    nombre: 'Persona',
    area: 'Ventas',
    tipo: 'colaborador',
    estatus: 'retardo',
    horaLlegada: '09:05'
  }]);
});

test('meeting attendance rejects duplicate identities and invalid arrival data', async () => {
  const findMeeting = mock.method(EmpresaModel, 'findReunion', async () => {
    throw new Error('Invalid attendance must not load a meeting.');
  });
  const record = {
    personaId: 'guest:one',
    nombre: 'Persona invitada',
    area: '',
    tipo: 'invitado',
    estatus: 'presente',
    horaLlegada: '09:05'
  };

  await assert.rejects(
    EmpresaModel.updateMeetingAttendance('company-id', 'meeting-id', [record, record]),
    { statusCode: 400, message: 'La lista contiene asistentes duplicados.' }
  );
  await assert.rejects(
    EmpresaModel.updateMeetingAttendance('company-id', 'meeting-id', [{
      ...record,
      estatus: 'ausente',
      horaLlegada: '09:05'
    }]),
    { statusCode: 400, message: 'Una persona ausente no puede tener hora de llegada.' }
  );
  await assert.rejects(
    EmpresaModel.updateMeetingAttendance('company-id', 'meeting-id', [{
      ...record,
      horaLlegada: ''
    }]),
    { statusCode: 400, message: 'La hora de llegada es obligatoria para personas presentes o con retardo.' }
  );
  assert.equal(findMeeting.mock.callCount(), 0);
});
