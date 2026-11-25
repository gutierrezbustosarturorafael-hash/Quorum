const { test, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const express = require('express');
const EmpresaModel = require('../src/models/empresaModel');
const { companyUpdateValidation } = require('../src/middleware/validation');

afterEach(() => mock.restoreAll());

test('company updates persist legal and contact details', async () => {
  const companyId = new mongoose.Types.ObjectId();
  const company = {
    tipoPersona: 'fisica',
    razonSocial: 'Nombre anterior',
    rfc: 'AAA010101AAA',
    domicilioFiscal: 'Domicilio anterior',
    regimenFiscal: 'Régimen anterior',
    representanteLegal: 'Representante anterior',
    telefonoContacto: '4491234567',
    async save() {}
  };
  mock.method(mongoose.model('Empresa'), 'findById', async id => {
    assert.equal(String(id), String(companyId));
    return company;
  });

  const updated = await EmpresaModel.updateEmpresa(companyId, {
    tipoPersona: 'moral',
    razonSocial: 'Empresa Actualizada, S.A. de C.V.',
    rfc: 'AAA010101BBB',
    domicilioFiscal: 'Calle Nueva 123, Aguascalientes',
    regimenFiscal: 'Régimen actualizado',
    representanteLegal: 'Nueva Representante',
    telefonoContacto: '4499876543'
  });

  assert.equal(updated, company);
  assert.equal(company.tipoPersona, 'moral');
  assert.equal(company.razonSocial, 'Empresa Actualizada, S.A. de C.V.');
  assert.equal(company.rfc, 'AAA010101BBB');
  assert.equal(company.domicilioFiscal, 'Calle Nueva 123, Aguascalientes');
  assert.equal(company.regimenFiscal, 'Régimen actualizado');
  assert.equal(company.representanteLegal, 'Nueva Representante');
  assert.equal(company.telefonoContacto, '4499876543');
});

test('company update validation rejects invalid legal data', async t => {
  const app = express();
  app.use(express.json());
  app.put('/company', companyUpdateValidation, (req, res) => res.status(204).end());
  const server = app.listen(0);
  t.after(() => new Promise(resolve => server.close(resolve)));
  await new Promise(resolve => server.once('listening', resolve));

  const response = await fetch(`http://127.0.0.1:${server.address().port}/company`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rfc: 'RFC inválido' })
  });

  assert.equal(response.status, 400);
  assert.match((await response.json()).message, /RFC/);
});
