const { test, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const EmpresaModel = require('../src/models/empresaModel');
const Controller = require('../src/controllers/empresaController');

const response = () => ({
  statusCode: 200,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  }
});

afterEach(() => mock.restoreAll());

test('minute update endpoint preserves model status codes', async () => {
  mock.method(EmpresaModel, 'updateReunion', async () => {
    throw Object.assign(new Error('Reunion no encontrada.'), { statusCode: 404 });
  });

  const res = response();
  await Controller.updateMinuta({
    user: { empresaId: 'company-id' },
    params: { id: 'missing-meeting-id' },
    body: { minuta: 'Minuta' }
  }, res);

  assert.equal(res.statusCode, 404);
  assert.deepEqual(res.body, { success: false, message: 'Reunion no encontrada.' });
});
