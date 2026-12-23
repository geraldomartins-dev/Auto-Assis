'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { gerarCsv } = require('../relatorio-csv');
test('CSV neutraliza formulas com espacos e controles sem perder aspas e quebras de linha', () => {
  for (const obs of ['=1+1', '  +1+1', '\t@SUM(A1)', '\r\n-1+1']) {
    const csv = gerarCsv('movimentacoes', [{id:1,data:'2026-11-17',tipo:'Entrada',nome_peca:'Filtro "A"',quantidade:2,obs}]);
    assert.ok(csv.startsWith('\uFEFF'));
    assert.ok(csv.includes('"Filtro ""A"""'));
    assert.ok(csv.includes('"\'' + obs.trimStart() + '"'));
  }
  assert.ok(gerarCsv('movimentacoes',[{obs:'Linha 1\nLinha 2'}]).includes('"Linha 1\nLinha 2"'));
});
test('CSV financeiro preserva centavos, numero de OS e data sem inventar pagamentos', () => {
  const csv = gerarCsv('faturamento',[{osNumero:'OS-2026-000001',dataCriacao:'2026-11-17',valor:'1234.50'}]);
  assert.ok(csv.includes('"OS-2026-000001";"2026-11-17";"1234,50"'));
  assert.ok(csv.includes('Valor dos serviços concluídos'));
});
