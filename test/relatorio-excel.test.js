'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Excel = require('../exceljs.min.js');
const { gerarRelatorioMovimentacoes } = require('../relatorio-excel');

test('Excel mantém datas, quantidades, filtros, resumo e texto sem executar fórmulas', async () => {
  const dados = [
    { id: 8, tipo: 'Entrada', nome_peca: 'Correia dentada', quantidade: 3, data: '2026-10-25', obs: '=HYPERLINK("teste")' },
    { id: 9, tipo: 'Saída', nome_peca: 'Filtro de óleo', quantidade: 1, data: '2026-10-26', obs: 'Aplicação no veículo' }
  ];
  const buffer = await gerarRelatorioMovimentacoes(dados, '2026-10-01', '2026-10-28', 'Gerente', Excel);
  const workbook = new Excel.Workbook(); await workbook.xlsx.load(buffer);
  const sheet = workbook.getWorksheet('Movimentações');
  assert.equal(sheet.getCell('C11').value, 'Correia dentada');
  assert.equal(sheet.getCell('D11').value, 3);
  assert.equal(sheet.getCell('A11').value.toISOString(), '2026-10-25T00:00:00.000Z');
  assert.equal(sheet.getCell('A11').numFmt, 'dd/mm/yyyy');
  assert.equal(sheet.getCell('E11').value, dados[0].obs);
  assert.equal(sheet.getCell('E11').type, Excel.ValueType.String);
  assert.equal(sheet.getCell('C6').value, 'ENTRADAS: 3 un.');
  assert.equal(sheet.getCell('E6').value, 'SAÍDAS: 1 un.');
  assert.equal(sheet.views[0].ySplit, 10);
  assert.equal(sheet.getTable('MovimentacoesEstoque').table.autoFilterRef, 'A10:F12');
  assert.ok(sheet.getColumn(3).width >= 35);
});
