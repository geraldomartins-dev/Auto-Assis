'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { comparar } = require('../auditoria-apresentacao');

test('auditoria compara o estoque com nomes legíveis e omite códigos internos', () => {
  const linhas = comparar({ entidade: 'estoque', dadosAntes: { pecaId: 5, nome: 'Correia dentada', quantidade: 2 }, dadosDepois: { pecaId: 5, nome: 'Correia dentada', quantidade: 3, movimentacaoId: 8, quantidadeMovimentada: 1 } });
  assert.deepEqual(linhas.find(l => l.rotulo === 'Quantidade em estoque'), { rotulo: 'Quantidade em estoque', anterior: '2 unidades', posterior: '3 unidades', alterado: true });
  assert.equal(linhas.find(l => l.rotulo === 'Peça').posterior, 'Correia dentada');
  assert.equal(linhas.find(l => l.rotulo === 'Quantidade movimentada').anterior, 'Não registrado');
  assert.equal(linhas.length, 3);
});
test('cadastro, exclusão e valores vazios não viram alterações inventadas', () => {
  assert.equal(comparar({ dadosDepois: { nome: 'Peça' } })[0].anterior, 'Não se aplica');
  assert.equal(comparar({ dadosAntes: { nome: 'Peça' } })[0].posterior, 'Não se aplica');
  assert.equal(comparar({ dadosDepois: { obs: '', senha: 'sigilo', auth_version: 2 } })[0].posterior, 'Não informado');
  assert.equal(comparar({ dadosDepois: { preco: 12.5 } })[0].posterior.replace(/\s/g, ' '), 'R$ 12,50');
  assert.equal(comparar({ entidade: 'equipe', dadosDepois: { tipo: 'mecanico' } })[0].posterior, 'Mecânico');
});


test('auditoria apresenta a atribuição do responsável técnico e a data de início', () => {
  const linhas = comparar({ entidade: 'servico', dadosAntes: { status: 'Aprovado', responsavel: null, dataInicio: null }, dadosDepois: { status: 'Em Andamento', responsavel: 'Carlos Mecânico', dataInicio: '2026-12-01' } });
  assert.deepEqual(linhas.find(l => l.rotulo === 'Responsável técnico'), { rotulo: 'Responsável técnico', anterior: 'Não informado', posterior: 'Carlos Mecânico', alterado: true });
  assert.equal(linhas.find(l => l.rotulo === 'Data de início').posterior, '01/12/2026');
});
