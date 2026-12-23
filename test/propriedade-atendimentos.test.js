'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { app, pool } = require('../server');

const originais = { execute: pool.execute, query: pool.query, getConnection: pool.getConnection };
let servidor;
let base;
const usuario = tipo => ({ id: tipo === 'cliente' ? 31 : 1, nome: 'Pessoa de teste', email: 'mesmo@email.local', tipo, auth_version: 1 });
function headers(tipo = 'cliente') {
  const atual = usuario(tipo);
  const payload = Buffer.from(JSON.stringify({ aud: 'autoassis', sub: atual.id, tipo,
    ver: 1, exp: Math.floor(Date.now() / 1000) + 300 })).toString('base64url');
  const assinatura = crypto.createHmac('sha256', process.env.AUTH_SECRET).update(payload).digest('base64url');
  return { Authorization: `Bearer ${payload}.${assinatura}`, 'Content-Type': 'application/json' };
}
function autenticar(tipo = 'cliente', executar) {
  pool.execute = async (sql, parametros) => {
    if (sql.includes('auth_version FROM usuarios WHERE id')) return [[usuario(tipo)], []];
    if (executar) return executar(sql, parametros);
    throw new Error(`Consulta inesperada: ${sql}`);
  };
}
test.before(async () => {
  servidor = app.listen(0, '127.0.0.1');
  await new Promise(resolve => servidor.once('listening', resolve));
  base = `http://127.0.0.1:${servidor.address().port}`;
});
test.afterEach(() => Object.assign(pool, originais));
test.after(async () => { await new Promise(resolve => servidor.close(resolve)); await pool.end(); });

test('cadastro com o mesmo e-mail não adquire atendimentos de outro ID', async () => {
  autenticar('cliente', async (sql, parametros) => {
    assert.match(sql, /WHERE s\.clienteUsuarioId = \?/);
    assert.doesNotMatch(sql, /WHERE emailCliente/);
    assert.deepEqual(parametros, [31]);
    // A OS anterior pertence ao ID 12. O e-mail igual não participa da seleção.
    return [[{ id: 80, clienteUsuarioId: 12, emailCliente: usuario('cliente').email }]
      .filter(item => item.clienteUsuarioId === parametros[0]), []];
  });
  const resposta = await fetch(`${base}/api/solicitacoes`, { headers: headers() });
  assert.equal(resposta.status, 200);
  assert.deepEqual(await resposta.json(), []);
});

test('cliente não aprova orçamento vinculado a outra conta, mesmo com e-mail igual', async () => {
  autenticar();
  let rollback = false;
  pool.getConnection = async () => ({
    beginTransaction: async () => {}, commit: async () => assert.fail('Não deve confirmar'),
    rollback: async () => { rollback = true; }, release() {},
    execute: async (sql, parametros) => {
      assert.match(sql, /clienteUsuarioId = \?/);
      if (sql.startsWith('SELECT id FROM solicitacoes')) return [[], []];
      assert.equal(parametros[4], 31);
      return [{ affectedRows: 0 }, []];
    }
  });
  const resposta = await fetch(`${base}/api/solicitacoes/80`, {
    method: 'PUT', headers: headers(), body: JSON.stringify({ status: 'Aprovado', orcamentoVersao: 1, orcamentoHash: 'a'.repeat(64) })
  });
  assert.equal(resposta.status, 404);
  assert.equal(rollback, true);
});

test('solicitação nova usa o ID da sessão e confirma criação com sua auditoria', async () => {
  autenticar();
  const eventos = [];
  pool.getConnection = async () => ({
    beginTransaction: async () => eventos.push('begin'),
    commit: async () => eventos.push('commit'), rollback: async () => eventos.push('rollback'), release() {},
    execute: async (sql, parametros) => {
      if (sql.includes('INSERT INTO solicitacoes')) {
        assert.equal(parametros.at(-1), 31);
        eventos.push('solicitacao');
        return [{ insertId: 81 }, []];
      }
      assert.match(sql, /INSERT INTO auditoria/);
      eventos.push('auditoria');
      return [{ insertId: 1 }, []];
    }
  });
  const resposta = await fetch(`${base}/api/solicitacoes`, { method: 'POST', headers: headers(),
    body: JSON.stringify({ clienteUsuarioId: 12, telefone: '11999999999', veiculo: 'Carro Teste',
      placa: 'ABC1D23', problema: 'Ruído no freio' }) });
  assert.equal(resposta.status, 201);
  assert.deepEqual(eventos, ['begin', 'solicitacao', 'auditoria', 'commit']);
});

test('orçamento legado volta à análise com auditoria, sem inventar aprovação', async () => {
  autenticar('gerente');
  const eventos = [];
  pool.getConnection = async () => ({
    beginTransaction: async () => eventos.push('begin'), commit: async () => eventos.push('commit'),
    rollback: async () => eventos.push('rollback'), release() {},
    execute: async (sql, parametros) => {
      if (sql.includes('FOR UPDATE')) return [[{ status: 'Aguardando Aprovação',
        osNumero: 'OS-2026-000080', custoSugerido: '350.00', orcamentoVersao: 0, orcamentoHash: null }], []];
      if (sql.startsWith('UPDATE solicitacoes')) {
        assert.match(sql, /status = 'Em Análise'/);
        assert.doesNotMatch(sql, /custoSugerido =|osNumero =/);
        assert.deepEqual(parametros, [0, 80]);
        eventos.push('revisar');
        return [{ affectedRows: 1 }, []];
      }
      assert.match(sql, /INSERT INTO auditoria/);
      eventos.push('auditoria');
      return [{ insertId: 1 }, []];
    }
  });
  const resposta = await fetch(`${base}/api/solicitacoes/80/revisar-orcamento`, {
    method: 'POST', headers: headers('gerente'), body: '{}'
  });
  assert.equal(resposta.status, 200);
  assert.deepEqual(eventos, ['begin', 'revisar', 'auditoria', 'commit']);
});

test('mecânico não recupera orçamento legado e atendimento concluído não é reaberto', async () => {
  autenticar('mecanico');
  pool.getConnection = async () => assert.fail('Mecânico não deve abrir transação');
  const bloqueado = await fetch(`${base}/api/solicitacoes/80/revisar-orcamento`, {
    method: 'POST', headers: headers('mecanico'), body: '{}'
  });
  assert.equal(bloqueado.status, 403);
  autenticar('gerente');
  pool.getConnection = async () => ({ beginTransaction: async () => {}, commit: async () => assert.fail(),
    rollback: async () => {}, release() {}, execute: async () => [[{ status: 'Concluído',
      osNumero: null, custoSugerido: '350.00', orcamentoVersao: 0, orcamentoHash: null }], []] });
  const concluido = await fetch(`${base}/api/solicitacoes/80/revisar-orcamento`, {
    method: 'POST', headers: headers('gerente'), body: '{}'
  });
  assert.equal(concluido.status, 409);
});

const osPresencial = { nomeCliente: 'Pessoa Teste', emailCliente: 'pessoa@teste.local', telefone: '11999999999',
  veiculo: 'Carro Teste', placa: 'ABC1D23', problema: 'Ruído no freio', status: 'Em Análise' };

test('conta pré-cadastrada com o mesmo e-mail não recebe OS sem escolha explícita do gerente', async () => {
  autenticar('gerente');
  let vinculo;
  pool.getConnection = async () => ({
    beginTransaction: async () => {}, commit: async () => {}, rollback: async () => assert.fail('Não deve desfazer'), release() {},
    execute: async (sql, parametros) => {
      assert.doesNotMatch(sql, /SELECT.*FROM usuarios/);
      if (sql.includes('INSERT INTO solicitacoes')) { vinculo = parametros.at(-1); return [{ insertId: 90 }, []]; }
      if (sql.includes('UPDATE solicitacoes')) return [{ affectedRows: 1 }, []];
      assert.match(sql, /INSERT INTO auditoria/);
      return [{ insertId: 1 }, []];
    }
  });
  const resposta = await fetch(`${base}/api/ordens-servico`, {
    method: 'POST', headers: headers('gerente'), body: JSON.stringify(osPresencial)
  });
  assert.equal(resposta.status, 201);
  assert.equal(vinculo, null);
});

test('gerente vincula conta escolhida por ID depois de conferir e-mail correspondente', async () => {
  autenticar('gerente');
  let vinculo;
  const eventos = [];
  pool.getConnection = async () => ({
    beginTransaction: async () => eventos.push('begin'), commit: async () => eventos.push('commit'),
    rollback: async () => eventos.push('rollback'), release() {},
    execute: async (sql, parametros) => {
      if (sql.includes('FROM usuarios')) {
        assert.match(sql, /WHERE id = \? AND tipo = 'cliente'/);
        assert.deepEqual(parametros, [312]);
        eventos.push('conferir');
        return [[{ id: 312, email: 'PESSOA@TESTE.LOCAL' }], []];
      }
      if (sql.includes('INSERT INTO solicitacoes')) { vinculo = parametros.at(-1); return [{ insertId: 90 }, []]; }
      if (sql.includes('UPDATE solicitacoes')) return [{ affectedRows: 1 }, []];
      assert.match(sql, /INSERT INTO auditoria/);
      eventos.push('auditoria');
      return [{ insertId: 1 }, []];
    }
  });
  const resposta = await fetch(`${base}/api/ordens-servico`, {
    method: 'POST', headers: headers('gerente'), body: JSON.stringify({ ...osPresencial, clienteUsuarioId: 312 })
  });
  assert.equal(resposta.status, 201);
  assert.equal(vinculo, 312);
  assert.deepEqual(eventos, ['begin', 'conferir', 'auditoria', 'commit']);
});

test('vínculo explícito rejeita conta com e-mail diferente e é proibido ao mecânico', async () => {
  const eventos = [];
  autenticar('gerente');
  pool.getConnection = async () => ({
    beginTransaction: async () => eventos.push('begin'), commit: async () => assert.fail('Não deve confirmar'),
    rollback: async () => eventos.push('rollback'), release() {},
    execute: async sql => {
      assert.match(sql, /SELECT id, email FROM usuarios/);
      return [[{ id: 312, email: 'outra@teste.local' }], []];
    }
  });
  const gerente = await fetch(`${base}/api/ordens-servico`, {
    method: 'POST', headers: headers('gerente'), body: JSON.stringify({ ...osPresencial, clienteUsuarioId: 312 })
  });
  assert.equal(gerente.status, 400);
  assert.deepEqual(eventos, ['begin', 'rollback']);
  autenticar('mecanico');
  pool.getConnection = async () => ({ beginTransaction: async () => {}, commit: async () => assert.fail(),
    rollback: async () => {}, release() {}, execute: async () => assert.fail('Vínculo negado antes da consulta') });
  const mecanico = await fetch(`${base}/api/solicitacoes`, {
    method: 'POST', headers: headers('mecanico'), body: JSON.stringify({ ...osPresencial, clienteUsuarioId: 312, status: 'Pendente' })
  });
  assert.equal(mecanico.status, 403);
});

test('seleção de contas é exclusiva do gerente e devolve somente identificação pública', async () => {
  autenticar('cliente');
  assert.equal((await fetch(`${base}/api/clientes`, { headers: headers() })).status, 403);
  autenticar('mecanico');
  assert.equal((await fetch(`${base}/api/clientes`, { headers: headers('mecanico') })).status, 403);
  autenticar('gerente', async sql => {
    assert.match(sql, /SELECT id, nome, email FROM usuarios WHERE tipo = 'cliente'/);
    assert.doesNotMatch(sql, /senha|reset_token/);
    return [[{ id: 312, nome: 'Pessoa Teste', email: 'pessoa@teste.local' }], []];
  });
  const resposta = await fetch(`${base}/api/clientes`, { headers: headers('gerente') });
  assert.equal(resposta.status, 200);
  assert.deepEqual(Object.keys((await resposta.json())[0]).sort(), ['email', 'id', 'nome']);
});

test('gerente revisa orçamento válido sem reiniciar a sequência de versões', async () => {
  for (const versao of [1, 2]) {
    autenticar('gerente');
    const eventos = [];
    pool.getConnection = async () => ({
      beginTransaction: async () => eventos.push('begin'), commit: async () => eventos.push('commit'),
      rollback: async () => assert.fail('Não deve desfazer a revisão válida'), release() {},
      execute: async (sql, parametros) => {
        if (sql.includes('FOR UPDATE')) return [[{ status: 'Aguardando Aprovação', osNumero: 'OS-2026-000080', custoSugerido: '500.00', orcamentoVersao: versao, orcamentoHash: 'a'.repeat(64) }], []];
        if (sql.startsWith('UPDATE solicitacoes')) {
          assert.match(sql, /orcamentoHash = NULL/);
          assert.match(sql, /status = 'Aguardando Aprovação'/);
          assert.doesNotMatch(sql, /custoSugerido =|osNumero =/);
          assert.deepEqual(parametros, [versao, 80]);
          eventos.push('revisar');
          return [{ affectedRows: 1 }, []];
        }
        assert.match(sql, /INSERT INTO auditoria/);
        const depois = JSON.parse(parametros[9]);
        assert.equal(depois.orcamentoVersao, versao);
        eventos.push('auditoria');
        return [{ insertId: 1 }, []];
      }
    });
    const resposta = await fetch(`${base}/api/solicitacoes/80/revisar-orcamento`, { method: 'POST', headers: headers('gerente'), body: '{}' });
    assert.equal(resposta.status, 200);
    assert.deepEqual(eventos, ['begin', 'revisar', 'auditoria', 'commit']);
  }
});

test('revisão não desfaz orçamento aprovado, rejeitado ou serviço iniciado', async () => {
  autenticar('gerente');
  for (const status of ['Aprovado', 'Rejeitado', 'Em Andamento']) {
    pool.getConnection = async () => ({ beginTransaction: async () => {}, commit: async () => assert.fail(), rollback: async () => {}, release() {}, execute: async sql => {
      assert.match(sql, /FOR UPDATE/);
      return [[{ status, osNumero: 'OS-2026-000080', custoSugerido: '500.00', orcamentoVersao: 1, orcamentoHash: 'a'.repeat(64) }], []];
    } });
    const resposta = await fetch(`${base}/api/solicitacoes/80/revisar-orcamento`, { method: 'POST', headers: headers('gerente'), body: '{}' });
    assert.equal(resposta.status, 409, status);
  }
});
