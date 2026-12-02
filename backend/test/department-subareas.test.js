const { test } = require('node:test');
const assert = require('node:assert/strict');
const EmpresaModel = require('../src/models/empresaModel');

test('department-owned subareas merge with director subareas without duplicates', () => {
  const result = EmpresaModel.getSubareasPorDepartamento(
    [{ area: 'Producción', subareas: ['Empaque'] }],
    [{ area: 'produccion', subareas: ['empaque', 'Calidad'] }]
  );

  assert.deepEqual(result, { 'Producción': ['Empaque', 'Calidad'] });
});
