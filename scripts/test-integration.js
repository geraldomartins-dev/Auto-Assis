'use strict';

// Requer permissão para criar/remover um banco de teste. Nunca usa dados reais.
require('dotenv').config({ quiet: true });
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');

const database = `autoassis_test_${crypto.randomBytes(8).toString('hex')}`;
const configuration = {
  host: process.env.DB_HOST || 'localhost', port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD || '', charset: 'utf8mb4'
};
const password = `Teste@Aa1${crypto.randomBytes(12).toString('hex')}`;
let admin, connection, server, pool, browser, base, checks = 0;
const tokens = {};

async function api(label, method, route, body, role, status = 200) {
  const response = await fetch(`${base}${route}`, {
    method,
    headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(role ? { Authorization: `Bearer ${tokens[role]}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const raw = await response.text();
  let data; try { data = JSON.parse(raw); } catch { data = raw; }
  assert.equal(response.status, status, `${label}: ${response.status} ${JSON.stringify(data)}`);
  checks += 1;
  console.log(`OK ${label}`);
  return data;
}

const part = { nome: 'Filtro de teste', descricao: 'Aplicação de teste', categoria: 'Filtros',
  localizacao: 'Prateleira A', quantidade: 10, min: 2, preco: 25.50 };
const request = { nomeCliente: 'Cliente de teste', emailCliente: 'cliente@teste.invalid',
  telefone: '11999999999', veiculo: 'Veículo de teste', ano: '2022', placa: 'ABC1D23',
  problema: 'Ruído ao frear para verificar o atendimento.', urgencia: 'Alta' };


async function estadoResponsavel(id) {
  const [rows] = await connection.execute("SELECT status, responsavel, DATE_FORMAT(dataInicio, '%Y-%m-%d') AS dataInicio FROM solicitacoes WHERE id=?", [id]);
  return rows[0];
}

async function servicoAprovado(rotulo) {
  const criado = await api(`${rotulo}: solicitação`, 'POST', '/api/solicitacoes', request, 'cliente', 201);
  await api(`${rotulo}: análise`, 'PUT', `/api/solicitacoes/${criado.id}`, { status: 'Em Análise' }, 'mecanico');
  await api(`${rotulo}: orçamento`, 'PUT', `/api/solicitacoes/${criado.id}`, { status: 'Aguardando Aprovação', custoSugerido: 100 }, 'gerente');
  const proposta = (await api(`${rotulo}: proposta`, 'GET', '/api/solicitacoes', undefined, 'cliente')).find(s => s.id === criado.id);
  await api(`${rotulo}: aprovação`, 'PUT', `/api/solicitacoes/${criado.id}`, { status: 'Aprovado', orcamentoVersao: proposta.orcamentoVersao, orcamentoHash: proposta.orcamentoHash }, 'cliente');
  return criado;
}

async function run() {
  admin = await mysql.createConnection({ ...configuration, multipleStatements: true });
  const schema = fs.readFileSync(path.join(__dirname, '..', 'autoassis_db.sql'), 'utf8')
    .replaceAll('autoassis_novo', database);
  await admin.query(schema);
  connection = await mysql.createConnection({ ...configuration, database });
  await connection.execute("INSERT INTO usuarios(nome,email,senha,tipo) VALUES(?,?,?,'gerente')",
    ['Gerente Teste', 'gerente@teste.invalid', await bcrypt.hash(password, 12)]);

  const probe = net.createServer();
  await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  base = `http://127.0.0.1:${port}`;
  Object.assign(process.env, { DB_NAME: database, NODE_ENV: 'development', FRONTEND_URL: base,
    CORS_ORIGIN: base, SMTP_USER: '', SMTP_PASSWORD: '' });
  const application = require('../server'); pool = application.pool;
  server = application.app.listen(port, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));

  for (const route of ['/api/pecas', '/api/solicitacoes', '/api/equipe'])
    await api(`autenticação ${route}`, 'GET', route, undefined, undefined, 401);
  for (const route of ['/.env', '/server.js', '/autoassis_db.sql', '/backups/arquivo.sql.bak'])
    await api(`arquivo privado ${route}`, 'GET', route, undefined, undefined, 404);
  await api('saúde com banco', 'GET', '/api/saude');

  tokens.gerente = (await api('login gerente', 'POST', '/api/login',
    { email: 'gerente@teste.invalid', senha: password })).token;
  for (const role of ['cliente', 'outro']) {
    await api(`cadastro ${role}`, 'POST', '/api/cadastro',
      { nome: `Pessoa ${role}`, email: `${role}@teste.invalid`, senha: password }, undefined, 201);
    tokens[role] = (await api(`login ${role}`, 'POST', '/api/login',
      { email: `${role}@teste.invalid`, senha: password })).token;
  }
  const mechanic = await api('cadastro mecânico', 'POST', '/api/equipe',
    { nome: 'Mecânico Teste', email: 'mecanico@teste.invalid', senha: password, tipo: 'mecanico' }, 'gerente', 201);
  tokens.mecanico = (await api('login mecânico', 'POST', '/api/login',
    { email: 'mecanico@teste.invalid', senha: password })).token;
  await api('cliente sem acesso à equipe', 'GET', '/api/equipe', undefined, 'cliente', 403);
  await api('mecânico sem acesso à configuração', 'PUT', '/api/configuracao-oficina', {}, 'mecanico', 403);
  await api('configuração oficina', 'PUT', '/api/configuracao-oficina',
    { nome: 'Oficina de teste', documento: '12345678901', telefone: '11999999999',
      email: 'oficina@teste.invalid', endereco: 'Rua Teste, 100' }, 'gerente');
  await api('leitura configuração', 'GET', '/api/configuracao-oficina', undefined, 'mecanico');

  const created = await api('cadastro peça', 'POST', '/api/pecas', part, 'gerente', 201);
  const metadata = { ...part, nome: 'Filtro revisado pelo mecânico' };
  delete metadata.preco; delete metadata.quantidade;
  await api('mecânico edita dados da peça', 'PUT', `/api/pecas/${created.id}`, metadata, 'mecanico');
  await api('mecânico não altera preço', 'PUT', `/api/pecas/${created.id}`, { ...metadata, preco: 1 }, 'mecanico', 403);
  const visible = await api('estoque mecânico sem preços', 'GET', '/api/pecas', undefined, 'mecanico');
  assert(visible.every(p => !('preco' in p)));
  const quantityRoute = `/api/pecas/${created.id}/quantidade`;
  await api('ajuste de saldo mecânico', 'PATCH', quantityRoute,
    { quantidade: 8, quantidadeAnterior: 10, motivo: 'Contagem física da prateleira' }, 'mecanico');
  await api('conflito de saldo', 'PATCH', quantityRoute,
    { quantidade: 7, quantidadeAnterior: 10, motivo: 'Contagem antiga' }, 'mecanico', 409);
  await api('saldo negativo rejeitado', 'PATCH', quantityRoute,
    { quantidade: -1, quantidadeAnterior: 8, motivo: 'Contagem inválida' }, 'mecanico', 400);
  await api('saldo fracionado rejeitado', 'PATCH', quantityRoute,
    { quantidade: 1.5, quantidadeAnterior: 8, motivo: 'Contagem inválida' }, 'mecanico', 400);
  await api('motivo obrigatório', 'PATCH', quantityRoute,
    { quantidade: 9, quantidadeAnterior: 8, motivo: '' }, 'mecanico', 400);
  await api('cliente não altera estoque', 'PATCH', quantityRoute,
    { quantidade: 9, quantidadeAnterior: 8, motivo: 'Contagem física' }, 'cliente', 403);
  const unchanged = await api('mesmo saldo não cria movimentação', 'PATCH', quantityRoute,
    { quantidade: 8, quantidadeAnterior: 8, motivo: 'Conferência física' }, 'mecanico');
  assert.equal(unchanged.alterado, false);
  const competing = await Promise.all([11, 12].map(quantidade => fetch(`${base}${quantityRoute}`, {
    method: 'PATCH', headers: { Authorization: `Bearer ${tokens.mecanico}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ quantidade, quantidadeAnterior: 8, motivo: 'Conferência simultânea' })
  })));
  assert.deepEqual(competing.map(r => r.status).sort(), [200, 409]);
  checks += 1; console.log('OK concorrência preserva o saldo');
  await api('movimentação normal', 'POST', '/api/movimentacoes',
    { pecaId: created.id, tipo: 'Entrada', quantidade: 2, obs: 'Compra de teste' }, 'mecanico', 201);
  await api('saída sem saldo', 'POST', '/api/movimentacoes',
    { pecaId: created.id, tipo: 'Saída', quantidade: 99999, obs: 'Teste de saldo insuficiente' }, 'mecanico', 409);
  await api('exclusão preserva histórico', 'DELETE', `/api/pecas/${created.id}`, undefined, 'gerente', 409);
  const empty = await api('peça sem movimentações', 'POST', '/api/pecas', { ...part, quantidade: 0 }, 'gerente', 201);
  await api('excluir peça sem histórico', 'DELETE', `/api/pecas/${empty.id}`, undefined, 'gerente', 204);

  const service = await api('solicitação do cliente', 'POST', '/api/solicitacoes', request, 'cliente', 201);
  const [owner] = await connection.execute('SELECT clienteUsuarioId FROM solicitacoes WHERE id=?', [service.id]);
  assert(owner[0].clienteUsuarioId > 0);
  const clientId = Number(owner[0].clienteUsuarioId);
  await api('análise do serviço', 'PUT', `/api/solicitacoes/${service.id}`, { status: 'Em Análise' }, 'mecanico');
  await api('orçamento rejeita precisão incompatível com o banco', 'PUT', `/api/solicitacoes/${service.id}`,
    { status: 'Aguardando Aprovação', custoSugerido: 1.005 }, 'gerente', 400);
  await api('orçamento versionado', 'PUT', `/api/solicitacoes/${service.id}`,
    { status: 'Aguardando Aprovação', custoSugerido: 250 }, 'gerente');
  const proposta = (await api('orçamento exibido ao cliente', 'GET', '/api/solicitacoes', undefined, 'cliente')).find(s => s.id === service.id);
  const decisao = { orcamentoVersao: proposta.orcamentoVersao, orcamentoHash: proposta.orcamentoHash };
  await api('outro cliente não aprova', 'PUT', `/api/solicitacoes/${service.id}`, { status: 'Aprovado', ...decisao }, 'outro', 404);
  await api('aprovação pelo cliente', 'PUT', `/api/solicitacoes/${service.id}`, { status: 'Aprovado', ...decisao }, 'cliente');
  await api('contrato versionado', 'GET', `/api/solicitacoes/${service.id}/contrato`, undefined, 'gerente');
  assert.equal((await estadoResponsavel(service.id)).responsavel, null);
  await api('iniciar serviço', 'PUT', `/api/solicitacoes/${service.id}`, { status: 'Em Andamento', responsavel: 'Nome injetado' }, 'mecanico');
  const iniciado = await estadoResponsavel(service.id);
  assert.equal(iniciado.responsavel, 'Mecânico Teste');
  assert.match(iniciado.dataInicio, /^\d{4}-\d{2}-\d{2}$/);
  const [atribuicoes] = await connection.execute("SELECT usuarioId,dadosAntes,dadosDepois FROM auditoria WHERE entidade='servico' AND entidadeId=? AND acao='STATUS' ORDER BY id DESC LIMIT 1", [String(service.id)]);
  const lerJson = valor => typeof valor === 'string' ? JSON.parse(valor) : valor;
  assert.equal(Number(atribuicoes[0].usuarioId), mechanic.membro.id);
  assert.equal(lerJson(atribuicoes[0].dadosAntes).responsavel, null);
  assert.equal(lerJson(atribuicoes[0].dadosDepois).responsavel, 'Mecânico Teste');
  checks++; console.log('OK responsável autenticado, data e auditoria persistidos no banco');
  await api('concluir serviço', 'PUT', `/api/solicitacoes/${service.id}`, { status: 'Concluído' }, 'gerente');
  assert.equal((await estadoResponsavel(service.id)).responsavel, 'Mecânico Teste');
  await api('arquivar serviço', 'PATCH', `/api/solicitacoes/${service.id}/arquivar`, undefined, 'gerente');
  const history = await api('histórico próprio inclui arquivadas', 'GET', '/api/solicitacoes', undefined, 'cliente');
  assert(history.some(s => s.id === service.id));
  assert(!(await api('histórico alheio vazio', 'GET', '/api/solicitacoes', undefined, 'outro')).length);

  const manual = await api('OS presencial sem conta vinculada', 'POST', '/api/ordens-servico',
    { ...request, emailCliente: 'antigo@teste.invalid', status: 'Em Análise', responsavel: 'Mecânico designado', dataInicio: '2026-11-30' }, 'gerente', 201);
  await api('orçamento da OS presencial', 'PUT', `/api/solicitacoes/${manual.id}`, { status: 'Aguardando Aprovação', custoSugerido: 100 }, 'gerente');
  await api('aprovação presencial', 'PUT', `/api/solicitacoes/${manual.id}`, { status: 'Aprovado' }, 'gerente');
  await api('início preserva indicação presencial', 'PUT', `/api/solicitacoes/${manual.id}`, { status: 'Em Andamento' }, 'mecanico');
  assert.deepEqual(await estadoResponsavel(manual.id), { status: 'Em Andamento', responsavel: 'Mecânico designado', dataInicio: '2026-11-30' });
  checks++; console.log('OK responsável e data da OS presencial preservados');
  await api('cadastro posterior com mesmo e-mail', 'POST', '/api/cadastro',
    { nome: 'Cadastro Posterior', email: 'antigo@teste.invalid', senha: password }, undefined, 201);
  tokens.posterior = (await api('login posterior', 'POST', '/api/login',
    { email: 'antigo@teste.invalid', senha: password })).token;
  const claimed = await api('e-mail não apropria OS antiga', 'GET', '/api/solicitacoes', undefined, 'posterior');
  assert(!claimed.some(s => s.id === manual.id));
  const future = await api('OS com e-mail já cadastrado exige escolha explícita', 'POST', '/api/ordens-servico',
    { ...request, emailCliente: 'outro@teste.invalid', status: 'Em Análise' }, 'gerente', 201);
  const beforeClaim = await api('pré-cadastro não apropria OS futura', 'GET', '/api/solicitacoes', undefined, 'outro');
  assert(!beforeClaim.some(s => s.id === future.id));
  const clients = await api('contas disponíveis para vínculo conferido', 'GET', '/api/clientes', undefined, 'gerente');
  assert(clients.some(c => Number(c.id) === clientId));
  await api('vínculos de clientes exclusivos do gerente', 'GET', '/api/clientes', undefined, 'mecanico', 403);

  const legacy = await api('criação para orçamento legado', 'POST', '/api/ordens-servico',
    { ...request, clienteUsuarioId: clientId, status: 'Em Análise' }, 'gerente', 201);
  await connection.execute("UPDATE solicitacoes SET status='Aguardando Aprovação', custoSugerido=100, orcamentoVersao=0, orcamentoHash=NULL WHERE id=?", [legacy.id]);
  await api('mecânico não regulariza contrato', 'POST', `/api/solicitacoes/${legacy.id}/revisar-orcamento`, {}, 'mecanico', 403);
  await api('gerente devolve legado à análise', 'POST', `/api/solicitacoes/${legacy.id}/revisar-orcamento`, {}, 'gerente');
  await api('legado recebe orçamento atual', 'PUT', `/api/solicitacoes/${legacy.id}`,
    { status: 'Aguardando Aprovação', custoSugerido: 120 }, 'gerente');
  const propostaLegada = (await api('orçamento revisado exibido', 'GET', '/api/solicitacoes', undefined, 'cliente')).find(s => s.id === legacy.id);
  await api('cliente rejeita orçamento', 'PUT', `/api/solicitacoes/${legacy.id}`, { status: 'Rejeitado', orcamentoVersao: propostaLegada.orcamentoVersao, orcamentoHash: propostaLegada.orcamentoHash }, 'cliente');

  await api('auditoria gerente', 'GET', '/api/auditoria', undefined, 'gerente');
  await api('auditoria cliente', 'GET', '/api/auditoria/meus-atendimentos', undefined, 'cliente');
  await api('consultas operacionais', 'GET', '/api/consultas/resumo-operacional', undefined, 'mecanico');
  await api('movimentações', 'GET', '/api/movimentacoes', undefined, 'mecanico');
  await api('lista equipe', 'GET', '/api/equipe', undefined, 'gerente');

  await api('segundo mecânico para concorrência', 'POST', '/api/equipe', { nome: 'Mecânico Concorrente', email: 'concorrente@teste.invalid', senha: password, tipo: 'mecanico' }, 'gerente', 201);
  tokens.concorrente = (await api('login segundo mecânico', 'POST', '/api/login', { email: 'concorrente@teste.invalid', senha: password })).token;
  const disputa = await servicoAprovado('Concorrência de início');
  const roles = ['mecanico', 'concorrente'];
  const starts = await Promise.all(roles.map(role => fetch(`${base}/api/solicitacoes/${disputa.id}`, { method: 'PUT', headers: { Authorization: `Bearer ${tokens[role]}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'Em Andamento' }) })));
  assert.deepEqual(starts.map(r => r.status).sort(), [200, 409]);
  const vencedor = starts.findIndex(r => r.status === 200);
  const nomeVencedor = ['Mecânico Teste', 'Mecânico Concorrente'][vencedor];
  assert.equal((await estadoResponsavel(disputa.id)).responsavel, nomeVencedor);
  await api('perdedor não troca responsável', 'PUT', `/api/solicitacoes/${disputa.id}`, { status: 'Em Andamento' }, roles[1 - vencedor], 409);
  assert.equal((await estadoResponsavel(disputa.id)).responsavel, nomeVencedor);
  const [auditsDisputa] = await connection.execute("SELECT dadosDepois FROM auditoria WHERE entidade='servico' AND entidadeId=? AND acao='STATUS'", [String(disputa.id)]);
  assert.equal(auditsDisputa.map(a => lerJson(a.dadosDepois)).filter(a => a.status === 'Em Andamento').length, 1);
  checks++; console.log('OK dois mecânicos concorrentes: apenas um início e uma atribuição');
  const rollbackInicio = await servicoAprovado('Rollback da atribuição');
  const rollbackService = await api('atendimento para verificar rollback', 'POST', '/api/solicitacoes', request, 'cliente', 201);
  await connection.query("CREATE TRIGGER falha_auditoria BEFORE INSERT ON auditoria FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Falha de auditoria de teste'");
  const [before] = await connection.execute('SELECT quantidade,nome FROM pecas WHERE id=?', [created.id]);
  await api('falha de auditoria reverte ajuste', 'PATCH', quantityRoute,
    { quantidade: 0, quantidadeAnterior: before[0].quantidade, motivo: 'Teste de rollback' }, 'mecanico', 500);
  await api('falha de auditoria reverte edição', 'PUT', `/api/pecas/${created.id}`,
    { ...metadata, nome: 'Não deve persistir' }, 'mecanico', 500);
  const [after] = await connection.execute('SELECT quantidade,nome FROM pecas WHERE id=?', [created.id]);
  assert.deepEqual(after, before);
  await api('falha de auditoria reverte andamento', 'PUT', `/api/solicitacoes/${rollbackService.id}`,
    { status: 'Em Análise' }, 'mecanico', 500);
  const [statusAfter] = await connection.execute('SELECT status FROM solicitacoes WHERE id=?', [rollbackService.id]);
  assert.equal(statusAfter[0].status, 'Pendente');
  await api('falha de auditoria reverte início e responsável', 'PUT', `/api/solicitacoes/${rollbackInicio.id}`, { status: 'Em Andamento' }, 'mecanico', 500);
  assert.deepEqual(await estadoResponsavel(rollbackInicio.id), { status: 'Aprovado', responsavel: null, dataInicio: null });
  checks++; console.log('OK falha real de auditoria desfaz status, responsável e data');
  await connection.query('DROP TRIGGER falha_auditoria');

  await api('recuperação sem envio externo', 'POST', '/api/recuperar-senha', { email: 'outro@teste.invalid' });
  const reset = crypto.randomBytes(32).toString('hex');
  await connection.execute('UPDATE usuarios SET reset_token=?, reset_token_expira=DATE_ADD(NOW(),INTERVAL 1 HOUR) WHERE email=?',
    [crypto.createHash('sha256').update(reset).digest('hex'), 'outro@teste.invalid']);
  await api('redefinição de senha', 'POST', '/api/resetar-senha', { token: reset, novaSenha: password });
  await api('redefinição revoga sessão antiga', 'GET', '/api/solicitacoes', undefined, 'outro', 401);
  await api('remover mecânico', 'DELETE', `/api/equipe/${mechanic.membro.id}`, undefined, 'gerente');
  await api('remoção revoga acesso', 'GET', '/api/pecas', undefined, 'mecanico', 401);

  await verifyBackupAndMigration();

  if (process.argv.includes('--browser')) await verifyBrowser();
  console.log(`\n${checks} verificações reais concluídas.`);
}

async function verifyBackupAndMigration() {
  const { backupDatabase } = require('./backup-database');
  const { migrate, MIGRATION_ID } = require('./migrate');
  const backupDirectory = path.join(__dirname, '..', 'backups');
  const previous = new Set(fs.existsSync(backupDirectory) ? fs.readdirSync(backupDirectory) : []);
  const restore = `${database}_restore`;
  try {
    await migrate(); await migrate();
    const [migrations] = await connection.execute('SELECT COUNT(*) n FROM schema_migrations WHERE id=?', [MIGRATION_ID]);
    assert.equal(Number(migrations[0].n), 1);
    checks += 1; console.log('OK migração idempotente');
    const output = await backupDatabase();
    const sql = fs.readFileSync(output, 'utf8').replaceAll(`\`${database}\``, `\`${restore}\``);
    await admin.query(sql);
    for (const table of ['usuarios', 'pecas', 'movimentacoes', 'solicitacoes', 'auditoria']) {
      const [source] = await connection.query(`SELECT COUNT(*) n FROM \`${table}\``);
      const [restored] = await admin.query(`SELECT COUNT(*) n FROM \`${restore}\`.\`${table}\``);
      assert.equal(Number(restored[0].n), Number(source[0].n));
    }
    const [audit] = await admin.query(`SELECT dadosDepois FROM \`${restore}\`.auditoria WHERE dadosDepois IS NOT NULL LIMIT 1`);
    assert(audit.length > 0); assert.doesNotThrow(() => typeof audit[0].dadosDepois === 'object' ? audit[0].dadosDepois : JSON.parse(audit[0].dadosDepois));
    checks += 1; console.log('OK restauração do backup com dados e JSON');
  } finally {
    await admin.query(`DROP DATABASE IF EXISTS \`${restore}\``);
    if (fs.existsSync(backupDirectory)) for (const file of fs.readdirSync(backupDirectory)) {
      if (!previous.has(file) && /^autoassis-.*\.sql\.bak$/.test(file)) fs.unlinkSync(path.join(backupDirectory, file));
    }
  }
}

async function verifyBrowser() {
  const { chromium } = require('@playwright/test');
  const localChrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  browser = await chromium.launch({ headless: true, args: ['--no-proxy-server'],
    ...(fs.existsSync(localChrome) ? { executablePath: localChrome } : {}) });
  // Recria um mecânico de teste para verificar as permissões pela interface.
  await api('mecânico para navegador', 'POST', '/api/equipe',
    { nome: 'Mecânico Navegador', email: 'mecanico@teste.invalid', senha: password, tipo: 'mecanico' }, 'gerente', 201);
  tokens.mecanico = (await api('login mecânico navegador', 'POST', '/api/login', { email: 'mecanico@teste.invalid', senha: password })).token;
  const servicoNavegador = await servicoAprovado('Início pelo navegador');
  const errors = [];
  for (const role of ['gerente', 'mecanico', 'cliente']) {
    const context = await browser.newContext(); const page = await context.newPage();
    page.on('pageerror', error => errors.push(`${role}: ${error.message}`));
    await page.goto(`${base}/login.html`);
    await page.locator('#email').fill(`${role}@teste.invalid`);
    await page.locator('#password').fill(password);
    await page.locator('#submitBtn').click();
    await page.waitForURL(role === 'cliente' ? '**/cliente.html' : '**/dashboard.html');
    const pages = role === 'gerente' ? ['dashboard','estoque','criarpeca','movimentacao','novamovimentacao','servicos','novaos','consultas','relatorio','gerentes','auditoria']
      : role === 'mecanico' ? ['dashboard','estoque','criarpeca','movimentacao','novamovimentacao','servicos','consultas'] : ['cliente','novasoli'];
    for (const file of pages) {
      const response = await page.goto(`${base}/${file}.html`);
      assert.equal(response.status(), 200); assert(page.url().endsWith(`${file}.html`));
    }
    if (role === 'gerente') {
      await page.goto(`${base}/servicos.html`);
      const popupPromise = context.waitForEvent('page');
      await page.getByRole('button', { name: 'Gerar contrato', exact: true }).first().click();
      const documentPage = await popupPromise;
      await documentPage.locator('.document').waitFor();
      assert((await documentPage.locator('body').innerText()).includes('Oficina de teste'));
      await documentPage.getByRole('button', { name: 'Imprimir / salvar PDF' }).waitFor();
      await documentPage.close(); checks += 1;
    }
    if (role !== 'cliente') await page.goto(`${base}/estoque.html`);
    if (role === 'mecanico') {
      await page.goto(`${base}/gerenciar_solicitacao.html?id=${servicoNavegador.id}`);
      assert.equal(await page.locator('#responsavelAtual').textContent(), 'A definir');
      await page.getByRole('button', { name: 'Iniciar serviço', exact: true }).click();
      await page.waitForURL('**/servicos.html');
      assert.equal((await estadoResponsavel(servicoNavegador.id)).responsavel, 'Mecânico Navegador');
      await page.goto(`${base}/gerenciar_solicitacao.html?id=${servicoNavegador.id}`);
      await page.getByRole('button', { name: 'Finalizar serviço', exact: true }).waitFor();
      assert.equal(await page.locator('#responsavelAtual').textContent(), 'Mecânico Navegador');
      await page.locator('details.request-surface summary').click();
      const outputResponsavel = path.resolve(process.env.TEST_OUTPUT_DIR || path.join(__dirname, '..', 'test-results')); fs.mkdirSync(outputResponsavel, { recursive: true });
      await page.screenshot({ path: path.join(outputResponsavel, 'responsavel-tecnico-iniciado.png'), fullPage: true });
      checks++; console.log('OK navegador real: mecânico assume e o atendimento exibe o responsável salvo');
      await page.goto(`${base}/estoque.html`);
      await page.getByRole('button', { name: /^Editar peça / }).first().click();
      await page.waitForURL('**/criarpeca.html*');
      await page.locator('#nome').fill('Filtro editado no navegador');
      await page.locator('button[type=submit]').click();
      await page.waitForURL('**/estoque.html');
      await page.getByRole('button', { name: /^Ajustar quantidade de / }).first().click();
      // Seletores estáveis do formulário de conferência.
      await page.locator('#novaQuantidade').fill('6');
      await page.locator('#motivoAjuste').fill('Conferência pelo navegador');
      await page.getByRole('button', { name: 'Salvar quantidade', exact: true }).click();
      await page.waitForFunction(() => !document.querySelector('#ajusteQuantidadeDialog')?.open);
      checks += 2;
    }
    const output = path.resolve(process.env.TEST_OUTPUT_DIR || path.join(__dirname, '..', 'test-results')); fs.mkdirSync(output, { recursive: true });
    await page.screenshot({ path: path.join(output, `${role}-desktop.png`), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(350); // Aguarda a transição do menu responsivo.
    await page.screenshot({ path: path.join(output, `${role}-mobile.png`), fullPage: true });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${role}: rolagem horizontal`);
    await context.close(); checks += pages.length + 1;
  }
  assert.deepEqual(errors, [], 'Erros JavaScript no navegador');
}

run().catch(error => { console.error(error.stack); process.exitCode = 1; }).finally(async () => {
  if (browser) await browser.close();
  if (server) await new Promise(resolve => server.close(resolve));
  if (pool) await pool.end();
  if (connection) await connection.end();
  if (admin) {
    // O único banco removido é o nome aleatório criado por este processo.
    if (!/^autoassis_test_[a-f0-9]{16}$/.test(database)) throw new Error('Nome de banco de teste inesperado.');
    await admin.query(`DROP DATABASE IF EXISTS \`${database}\``);
    await admin.end(); console.log('Banco isolado de teste removido.');
  }
});
