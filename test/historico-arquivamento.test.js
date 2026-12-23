'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { app, pool } = require('../server');

const originais = { execute: pool.execute, query: pool.query };
let servidor;
let baseUrl;

function usuario(tipo) {
  return { id: tipo === 'gerente' ? 1 : tipo === 'mecanico' ? 2 : 3,
    nome: `Usuário ${tipo}`, email: `${tipo}@teste.local`, tipo, auth_version: 1 };
}

function cabecalhos(tipo) {
  const atual = usuario(tipo);
  const payload = { aud: 'autoassis', sub: atual.id, nome: atual.nome, email: atual.email,
    tipo, ver: atual.auth_version, exp: Math.floor(Date.now() / 1000) + 300 };
  const codificado = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const assinatura = crypto.createHmac('sha256', process.env.AUTH_SECRET)
    .update(codificado).digest('base64url');
  return { Authorization: `Bearer ${codificado}.${assinatura}` };
}

test.before(async () => {
  servidor = app.listen(0, '127.0.0.1');
  await new Promise(resolve => servidor.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${servidor.address().port}`;
});

test.afterEach(() => {
  pool.execute = originais.execute;
  pool.query = originais.query;
});

test.after(async () => {
  await new Promise((resolve, reject) => servidor.close(error => error ? reject(error) : resolve()));
  await pool.end();
});

test('cliente continua vendo atendimentos finalizados após arquivamento', async () => {
  let consulta;
  pool.execute = async (sql, parametros) => {
    if (/SELECT id, nome, email, tipo, auth_version FROM usuarios WHERE id = \? LIMIT 1/.test(sql)) {
      return [[usuario('cliente')], []];
    }
    consulta = { sql, parametros };
    return [[{ id: 12, status: 'Concluído', arquivado: 1, emailCliente: 'cliente@teste.local' }], []];
  };
  const resposta = await fetch(`${baseUrl}/api/solicitacoes`, { headers: cabecalhos('cliente') });
  assert.equal(resposta.status, 200);
  assert.equal((await resposta.json())[0].arquivado, 1);
  assert.deepEqual(consulta.parametros, [3]);
  assert.match(consulta.sql, /WHERE s\.clienteUsuarioId = \?/);
  assert.doesNotMatch(consulta.sql, /arquivado\s*=\s*0/);
});

test('gerente inclui arquivadas apenas no relatório solicitado', async () => {
  const consultas = [];
  pool.execute = async (sql) => {
    assert.match(sql, /SELECT id, nome, email, tipo, auth_version FROM usuarios WHERE id = \? LIMIT 1/);
    return [[usuario('gerente')], []];
  };
  pool.query = async (sql) => {
    consultas.push(sql);
    return [[], []];
  };
  for (const rota of ['/api/solicitacoes', '/api/solicitacoes?incluirArquivadas=1']) {
    const resposta = await fetch(`${baseUrl}${rota}`, { headers: cabecalhos('gerente') });
    assert.equal(resposta.status, 200);
  }
  assert.match(consultas[0], /arquivado\s*=\s*0/);
  assert.doesNotMatch(consultas[1], /arquivado\s*=\s*0/);
  const relatorio = fs.readFileSync(path.join(__dirname, '..', 'relatorio.html'), 'utf8');
  assert.match(relatorio, /buscarLista\('\/api\/solicitacoes\?incluirArquivadas=1'\)/);
});

test('mecânico não recebe dados arquivados nem financeiros com o parâmetro do relatório', async () => {
  let consulta;
  pool.execute = async (sql) => {
    assert.match(sql, /SELECT id, nome, email, tipo, auth_version FROM usuarios WHERE id = \? LIMIT 1/);
    return [[usuario('mecanico')], []];
  };
  pool.query = async (sql) => {
    consulta = sql;
    return [[], []];
  };
  const resposta = await fetch(`${baseUrl}/api/solicitacoes?incluirArquivadas=1`, {
    headers: cabecalhos('mecanico')
  });
  assert.equal(resposta.status, 200);
  assert.match(consulta, /arquivado\s*=\s*0/);
  assert.doesNotMatch(consulta.replace(/\([^)]*\) AS contratoDisponivel/, ''), /custoSugerido/);
});


test('histórico do cliente usa collation explícita na junção', async () => {
  pool.execute = async (sql, parametros) => {
    if (/SELECT id, nome, email, tipo, auth_version FROM usuarios WHERE id = \? LIMIT 1/.test(sql)) {
      return [[usuario('cliente')], []];
    }
    assert.match(sql, /CAST\(s\.id AS CHAR CHARACTER SET utf8mb4\) COLLATE utf8mb4_unicode_ci = a\.entidadeId/);
    assert.deepEqual(parametros, [3]);
    return [[{ id: 1, solicitacaoId: '12', acao: 'STATUS', resumo: 'Atualizado',
      dadosAntes: null, dadosDepois: '{"status":"Concluído"}', criadoEm: '2026-09-22', autor: 'Oficina' }], []];
  };
  const resposta = await fetch(`${baseUrl}/api/auditoria/meus-atendimentos`, {
    headers: cabecalhos('cliente')
  });
  assert.equal(resposta.status, 200);
  assert.equal((await resposta.json())[0].statusAtual, 'Concluído');
});
