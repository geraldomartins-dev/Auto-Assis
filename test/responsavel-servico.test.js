'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { app, pool } = require('../server');
const originais = { execute: pool.execute, getConnection: pool.getConnection };
const usuarios = {
  1: { id: 1, nome: 'Gerente Teste', tipo: 'gerente', email: 'gerente@teste.local', auth_version: 1 },
  2: { id: 2, nome: 'Carlos Mecânico', tipo: 'mecanico', email: 'carlos@teste.local', auth_version: 1 },
  9: { id: 9, nome: 'Ana Mecânica', tipo: 'mecanico', email: 'ana@teste.local', auth_version: 1 },
  4: { id: 4, nome: 'Cliente Teste', tipo: 'cliente', email: 'cliente@teste.local', auth_version: 1 }
};
let server, base;
function headers(id = 2) {
  const u = usuarios[id];
  const payload = Buffer.from(JSON.stringify({ aud: 'autoassis', sub: id, tipo: u.tipo, nome: 'Nome falso do token', ver: 1, exp: Math.floor(Date.now() / 1000) + 300 })).toString('base64url');
  const assinatura = crypto.createHmac('sha256', process.env.AUTH_SECRET).update(payload).digest('base64url');
  return { Authorization: `Bearer ${payload}.${assinatura}`, 'Content-Type': 'application/json' };
}
function fixture(inicial = {}, opcoes = {}) {
  let state = { status: 'Aprovado', responsavel: null, dataInicio: null, ...inicial };
  const audits = [], events = [];
  pool.execute = async (sql, params) => {
    assert.match(sql, /auth_version FROM usuarios WHERE id/);
    return [[usuarios[params[0]]].filter(Boolean), []];
  };
  pool.getConnection = async () => {
    let pending, pendingAudits;
    return {
      beginTransaction: async () => { pending = structuredClone(state); pendingAudits = []; events.push('begin'); },
      commit: async () => { state = pending; audits.push(...pendingAudits); events.push('commit'); },
      rollback: async () => { events.push('rollback'); },
      release() { events.push('release'); },
      execute: async (sql, params) => {
        if (sql.includes('FROM solicitacoes')) {
          assert.match(sql, /FOR UPDATE/);
          return [[{ ...pending }], []];
        }
        if (sql.startsWith('UPDATE solicitacoes')) {
          if (opcoes.conflito) return [{ affectedRows: 0 }, []];
          assert.equal(params.at(-1), pending.status);
          pending.status = params[0];
          if (sql.includes('responsavel = ?')) { pending.responsavel = params[1]; pending.dataInicio = params[2]; }
          events.push('update');
          return [{ affectedRows: 1 }, []];
        }
        assert.match(sql, /INSERT INTO auditoria/);
        if (opcoes.falhaAuditoria) throw new Error('Falha de auditoria simulada');
        pendingAudits.push({ autorId: params[0], autorNome: params[1], antes: JSON.parse(params[8]), depois: JSON.parse(params[9]) });
        events.push('audit');
        return [{ insertId: 1 }, []];
      }
    };
  };
  return { state: () => state, audits, events };
}
const update = (status, id = 2, extras = {}) => fetch(`${base}/api/solicitacoes/70`, { method: 'PUT', headers: headers(id), body: JSON.stringify({ status, ...extras }) });
test.before(async () => { server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve)); base = `http://127.0.0.1:${server.address().port}`; });
test.afterEach(() => Object.assign(pool, originais));
test.after(async () => { await new Promise(resolve => server.close(resolve)); await pool.end(); });

test('início sem responsável usa a identidade autenticada e audita nome e data na mesma transação', async () => {
  for (const vazio of [null, '', '   ']) {
    const f = fixture({ responsavel: vazio });
    const response = await update('Em Andamento', 2, { responsavel: 'Nome injetado', dataInicio: '2000-01-01' });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).responsavel, usuarios[2].nome);
    assert.equal(f.state().responsavel, usuarios[2].nome);
    const agora = new Date();
    const hoje = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`;
    assert.equal(f.state().dataInicio, hoje);
    assert.equal(f.audits[0].autorId, 2);
    assert.deepEqual(f.audits[0].depois, { status: 'Em Andamento', responsavel: usuarios[2].nome, dataInicio: hoje });
    assert.equal(f.audits[0].antes.responsavel, vazio || null);
    assert.deepEqual(f.events, ['begin', 'update', 'audit', 'commit', 'release']);
  }
});

test('OS presencial preserva responsável e data já indicados, inclusive na conclusão por outra pessoa', async () => {
  const f = fixture({ responsavel: 'Mecânico designado na OS', dataInicio: '2026-11-30' });
  assert.equal((await update('Em Andamento', 2)).status, 200);
  assert.equal((await update('Concluído', 9)).status, 200);
  assert.equal(f.state().responsavel, 'Mecânico designado na OS');
  assert.equal(f.state().dataInicio, '2026-11-30');
  assert.equal(f.audits.length, 2);
});

test('a análise não atribui responsável e o início preserva uma data já registrada', async () => {
  const f = fixture({ status: 'Pendente' });
  assert.equal((await update('Em Análise')).status, 200);
  assert.equal(f.state().responsavel, null);
  assert.equal(f.state().dataInicio, null);
  const g = fixture({ dataInicio: '2026-11-30' });
  assert.equal((await update('Em Andamento')).status, 200);
  assert.equal(g.state().dataInicio, '2026-11-30');
});

test('um segundo início ou uma transição inválida não troca a atribuição', async () => {
  const f = fixture();
  assert.equal((await update('Em Andamento', 2)).status, 200);
  assert.equal((await update('Em Andamento', 9)).status, 409);
  assert.equal(f.state().responsavel, usuarios[2].nome);
  assert.equal(f.audits.length, 1);
  const g = fixture({ status: 'Pendente' });
  assert.equal((await update('Em Andamento')).status, 409);
  assert.equal(g.state().responsavel, null);
  assert.equal(g.audits.length, 0);
});

test('falha da auditoria desfaz também status, responsável e data do início', async () => {
  const f = fixture({}, { falhaAuditoria: true });
  assert.equal((await update('Em Andamento')).status, 500);
  assert.deepEqual(f.state(), { status: 'Aprovado', responsavel: null, dataInicio: null });
  assert.equal(f.audits.length, 0);
  assert.deepEqual(f.events, ['begin', 'update', 'rollback', 'release']);
});

test('gerente mantém acesso operacional e cliente continua impedido de iniciar o serviço', async () => {
  const f = fixture();
  assert.equal((await update('Em Andamento', 1)).status, 200);
  assert.equal(f.state().responsavel, usuarios[1].nome);
  const g = fixture();
  assert.equal((await update('Em Andamento', 4)).status, 403);
  assert.equal(g.state().responsavel, null);
  assert.deepEqual(g.events, []);
});

test('conflito ao atualizar impede confirmar a atribuição e criar uma auditoria de sucesso', async () => {
  const f = fixture({}, { conflito: true });
  assert.equal((await update('Em Andamento')).status, 409);
  assert.equal(f.state().responsavel, null);
  assert.equal(f.audits.length, 0);
  assert.deepEqual(f.events, ['begin', 'rollback', 'release']);
});
