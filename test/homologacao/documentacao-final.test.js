'use strict';

// Integração real: servidor Express, MariaDB, autenticação, SMTP local e Chromium.
// Nunca utiliza a base configurada no .env nem envia e-mail para a Internet.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const net = require('node:net');
const { spawnSync } = require('node:child_process');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
const { chromium } = require('@playwright/test');

const database = `autoassis_homologacao_${Date.now()}`;
const output = path.resolve(process.env.TEST_OUTPUT_DIR || 'output/testes');
Object.assign(process.env, {
  NODE_ENV: 'test', DB_HOST: '127.0.0.1', DB_PORT: process.env.TEST_DB_PORT || '43306',
  FRONTEND_URL: 'http://127.0.0.1:43873', CORS_ORIGIN: 'http://127.0.0.1:43873',
  DB_USER: 'root', DB_PASSWORD: '', DB_NAME: database,
  AUTH_SECRET: crypto.randomBytes(48).toString('hex'),
  SMTP_HOST: '127.0.0.1', SMTP_PORT: '44587', SMTP_SECURE: 'false',
  SMTP_USER: 'teste@homologacao.local', SMTP_PASSWORD: crypto.randomBytes(24).toString('hex'),
  SMTP_FROM: 'AutoAssis <teste@homologacao.local>', SMTP_REPLY_TO: '',
  OFICINA_NOME: '', OFICINA_DOCUMENTO: '', OFICINA_TELEFONE: '', OFICINA_EMAIL: '', OFICINA_ENDERECO: ''
});
const { app, pool } = require('../../server');
const senha = 'Homologacao@2026!';
const users = {};
let server, smtp, browser, base, db;
const emails = [];
const resultados = [];
const clientesHttp = [];

async function sessao(email, password = senha) {
  let token = '';
  const client = async (url, method = 'GET', body, expected = 200) => {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(base + url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    const raw = await res.text();
    let data; try { data = JSON.parse(raw); } catch { data = raw; }
    if (expected !== null) assert.equal(res.status, expected, `${method} ${url}: ${JSON.stringify(data)}`);
    if (url === '/api/login' && res.ok) token = data.token;
    return { status: res.status, data, headers: res.headers };
  };
  if (email) await client('/api/login', 'POST', { email, senha: password });
  clientesHttp.push(client);
  return client;
}

const osPayload = (extra = {}) => ({ clienteUsuarioId: users.cliente, nomeCliente: 'Cliente Homologação', emailCliente: 'cliente@homologacao.local', telefone: '(18) 99999-0000', veiculo: 'Honda Civic', ano: '2022', placa: 'ABC1D23', problema: 'Ruído ao frear em baixa velocidade.', urgencia: 'Alta', ...extra });
let gerente, mecanico, cliente, outro;

before(async () => {
  fs.mkdirSync(output, { recursive: true });
  db = await mysql.createConnection({ host: '127.0.0.1', port: Number(process.env.DB_PORT), user: 'root', password: '', multipleStatements: true });
  await db.query(fs.readFileSync(path.resolve('autoassis_db.sql'), 'utf8').replaceAll('autoassis_novo', database));
  await db.query(`USE \`${database}\``);
  const hash = await bcrypt.hash(senha, 12);
  for (const tipo of ['gerente','mecanico','cliente','outro']) {
    const [r] = await db.execute('INSERT INTO usuarios (nome,email,senha,tipo) VALUES (?,?,?,?)', [`Pessoa ${tipo}`, `${tipo}@homologacao.local`, hash, tipo === 'outro' ? 'cliente' : tipo]);
    users[tipo] = r.insertId;
  }
  smtp = net.createServer(socket => {
    socket.write('220 localhost ESMTP\r\n');
    let buffer = '', data = false, message = [];
    socket.on('data', chunk => {
      buffer += chunk.toString();
      let index;
      while ((index = buffer.indexOf('\r\n')) >= 0) {
        const line = buffer.slice(0,index); buffer = buffer.slice(index+2);
        if (data) {
          if (line === '.') { emails.push(message.join('\r\n')); data = false; message = []; socket.write('250 accepted\r\n'); }
          else message.push(line);
        } else if (/^EHLO|^HELO/i.test(line)) socket.write('250-localhost\r\n250 AUTH PLAIN LOGIN\r\n');
        else if (/^AUTH/i.test(line)) socket.write('235 authenticated\r\n');
        else if (/^DATA/i.test(line)) { data = true; socket.write('354 send message\r\n'); }
        else if (/^QUIT/i.test(line)) socket.end('221 bye\r\n');
        else socket.write('250 ok\r\n');
      }
    });
  });
  await new Promise((resolve,reject) => { smtp.listen(44587,'127.0.0.1',resolve); smtp.once('error',reject); });
  server = await new Promise((resolve,reject) => { const s = app.listen(43873,'127.0.0.1',()=>resolve(s)); s.once('error',reject); });
  base = `http://127.0.0.1:${server.address().port}`;
  gerente = await sessao('gerente@homologacao.local');
  mecanico = await sessao('mecanico@homologacao.local');
  cliente = await sessao('cliente@homologacao.local');
  outro = await sessao('outro@homologacao.local');
}, { timeout: 60000 });

after(async () => {
  fs.writeFileSync(path.join(output,'homologacao-resultados.json'), JSON.stringify({ database, base, data: new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }), executadoEm: new Date().toISOString(), resultados }, null, 2));
  await browser?.close();
  await new Promise(resolve => server ? server.close(resolve) : resolve());
  await new Promise(resolve => smtp ? smtp.close(resolve) : resolve());
  await pool.end();
  await db?.end();
});

function caso(nome, fn, timeout = 60000) {
  test(nome, { timeout }, async () => {
    try { await fn(); resultados.push({ nome, resultado: 'PASSOU' }); }
    catch (e) { resultados.push({ nome, resultado: 'FALHOU', erro: e.message }); throw e; }
  });
}

caso('RF01/RF04: cadastro público, bcrypt 12, login e isolamento de clientes', async () => {
  const anon = await sessao();
  await anon('/api/cadastro','POST',{nome:'Nova Pessoa',email:'nova@homologacao.local',senha,tipo:'gerente'},201);
  const [rows] = await db.execute('SELECT tipo,senha FROM usuarios WHERE email=?',['nova@homologacao.local']);
  assert.equal(rows[0].tipo,'cliente');
  assert.match(rows[0].senha,/^\$2[aby]\$12\$/);
  assert.equal(await bcrypt.compare(senha,rows[0].senha),true);
  await anon('/api/login','POST',{email:'nova@homologacao.local',senha:'Errada@2026'},401);
  await anon('/api/pecas','GET',undefined,401);
  const criada = (await cliente('/api/solicitacoes','POST',osPayload({emailCliente:'outro@homologacao.local',nomeCliente:'Falso'}),201)).data;
  const propria = (await cliente('/api/solicitacoes')).data.find(s=>s.id===criada.id);
  const [[dono]] = await db.execute('SELECT clienteUsuarioId FROM solicitacoes WHERE id=?',[criada.id]);
  assert.equal(dono.clienteUsuarioId,users.cliente);
  assert.equal(propria.emailCliente,'cliente@homologacao.local');
  assert.equal((await outro('/api/solicitacoes')).data.some(s=>s.id===criada.id),false);
  await outro(`/api/solicitacoes/${criada.id}`,'PUT',{status:'Aprovado',orcamentoVersao:1,orcamentoHash:'a'.repeat(64)},404);
});

caso('RF03: CRUD da equipe, revogação imediata e proteção do administrador', async () => {
  for (const c of [cliente,mecanico]) await c('/api/equipe','GET',undefined,403);
  const membro = (await gerente('/api/equipe','POST',{nome:'Membro Temporário',email:'membro@homologacao.local',senha,tipo:'mecanico'},201)).data.membro;
  const acesso = await sessao('membro@homologacao.local');
  await gerente(`/api/equipe/${membro.id}`,'PUT',{nome:'Membro Atualizado',email:'membro@homologacao.local',tipo:'gerente'});
  await acesso('/api/pecas','GET',undefined,401);
  await gerente(`/api/equipe/${users.gerente}`,'DELETE',undefined,409);
  await gerente(`/api/equipe/${users.gerente}`,'PUT',{nome:'Pessoa gerente',email:'gerente@homologacao.local',tipo:'mecanico'},409);
  await gerente(`/api/equipe/${membro.id}`,'DELETE');
  assert.equal((await gerente('/api/equipe')).data.some(m=>m.id===membro.id),false);
});

caso('RF05/RF06/RF13: estoque detalhado e consultas sem valores para mecânico', async () => {
  const p = (await mecanico('/api/pecas','POST',{nome:'Filtro homologação',descricao:'Filtro detalhado',categoria:'Filtros',localizacao:'A1',quantidade:10,min:3,preco:999},201)).data;
  const item = (await gerente('/api/pecas')).data.find(i=>i.id===p.id);
  assert.equal(Number(item.preco),0);
  assert.equal(item.localizacao,'A1');
  for (const i of (await mecanico('/api/pecas')).data) assert.equal('preco' in i,false);
  await mecanico(`/api/pecas/${p.id}`,'PUT',{...item,preco:99},403);
  await gerente(`/api/pecas/${p.id}`,'PUT',{...item,preco:45});
  await gerente(`/api/pecas/${p.id}`,'PUT',{...item,quantidade:100},409);
  await cliente('/api/pecas','GET',undefined,403);
  await mecanico('/api/relatorios/faturamento','GET',undefined,403);
  const resumo = (await mecanico('/api/consultas/resumo-operacional')).data;
  assert.equal(Object.keys(resumo).some(k=>/valor|custo|preco|email|telefone|faturamento/i.test(k)),false);
});

caso('RF07/RNF02: justificativa, concorrência real e rollback de estoque', async () => {
  const p = (await gerente('/api/pecas','POST',{nome:'Concorrência real',categoria:'Teste',quantidade:10,min:1,preco:5},201)).data;
  const payload = {pecaId:p.id,tipo:'Saída',quantidade:7,obs:'Aplicação em serviço'};
  await mecanico('/api/movimentacoes','POST',{...payload,obs:'   '},400);
  const respostas = await Promise.all([mecanico('/api/movimentacoes','POST',payload,null),gerente('/api/movimentacoes','POST',payload,null)]);
  assert.deepEqual(respostas.map(r=>r.status).sort(),[201,409]);
  const [rows] = await db.execute('SELECT quantidade FROM pecas WHERE id=?',[p.id]);
  assert.equal(rows[0].quantidade,3);
  await mecanico('/api/movimentacoes','POST',{...payload,tipo:'Entrada',quantidade:2},201);
  await gerente(`/api/pecas/${p.id}`,'DELETE',undefined,409);
  const [audits] = await db.execute("SELECT * FROM auditoria WHERE entidade='estoque' AND entidadeId=?",[String(p.id)]);
  assert.equal(audits.length,2);
  assert.ok(audits.every(a=>a.usuarioId && a.ip && /^[0-9a-f-]{36}$/i.test(a.requisicaoId)));
});

let servico;
caso('RF08/RF09/RF10: solicitação, orçamento SHA-256 e ciclo completo dos três perfis', async () => {
  servico = (await cliente('/api/solicitacoes','POST',osPayload(),201)).data.id;
  await mecanico(`/api/solicitacoes/${servico}`,'PUT',{status:'Concluído'},409);
  await mecanico(`/api/solicitacoes/${servico}`,'PUT',{status:'Em Análise'});
  await mecanico(`/api/solicitacoes/${servico}`,'PUT',{status:'Aguardando Aprovação',custoSugerido:500},403);
  await gerente(`/api/solicitacoes/${servico}`,'PUT',{status:'Aguardando Aprovação',custoSugerido:0},400);
  await gerente(`/api/solicitacoes/${servico}`,'PUT',{status:'Aguardando Aprovação',custoSugerido:850.50});
  const atual = (await cliente('/api/solicitacoes')).data.find(s=>s.id===servico);
  const hash = crypto.createHash('sha256').update(JSON.stringify({id:servico,osNumero:atual.osNumero,custoSugerido:'850.50',versao:1})).digest('hex');
  assert.equal(atual.orcamentoHash,hash);
  await cliente(`/api/solicitacoes/${servico}`,'PUT',{status:'Aprovado',orcamentoVersao:1,orcamentoHash:hash});
  await cliente(`/api/solicitacoes/${servico}`,'PUT',{status:'Rejeitado',orcamentoVersao:1,orcamentoHash:hash},404);
  await mecanico(`/api/solicitacoes/${servico}`,'PUT',{status:'Em Andamento'});
  await mecanico(`/api/solicitacoes/${servico}`,'PUT',{status:'Concluído'});
  await gerente(`/api/solicitacoes/${servico}`,'PUT',{status:'Em Análise'},409);
  const [rows] = await db.execute('SELECT * FROM solicitacoes WHERE id=?',[servico]);
  assert.equal(rows[0].decisaoUsuarioId,users.cliente);
  assert.equal(rows[0].decisaoOrigem,'cliente');
  assert.ok(rows[0].decisaoEm);
  assert.equal((await outro('/api/auditoria/meus-atendimentos')).data.some(a=>a.solicitacaoId===servico),false);
});

caso('RF10: decisão não pode aceitar hash ou versão diferentes do orçamento exibido', async () => {
  const id = (await gerente('/api/ordens-servico','POST',osPayload({status:'Aguardando Aprovação',custoSugerido:300}),201)).data.id;
  await cliente(`/api/solicitacoes/${id}`,'PUT',{status:'Aprovado',orcamentoVersao:99,orcamentoHash:'a'.repeat(64)},409);
  const atual = (await cliente('/api/solicitacoes')).data.find(s=>s.id===id);
  assert.equal(atual.status,'Aguardando Aprovação');
  await cliente(`/api/solicitacoes/${id}`,'PUT',{status:'Rejeitado',orcamentoVersao:atual.orcamentoVersao,orcamentoHash:atual.orcamentoHash});
});

caso('RF09/RF14: abertura presencial é exclusiva do gerente e deixa auditoria', async () => {
  for (const c of [cliente,mecanico]) await c('/api/ordens-servico','POST',osPayload(),403);
  const id = (await gerente('/api/ordens-servico','POST',osPayload(),201)).data.id;
  const [rows] = await db.execute("SELECT * FROM auditoria WHERE entidade='servico' AND entidadeId=? AND acao='CRIAR'",[String(id)]);
  assert.equal(rows.length,1,'OS presencial precisa registrar criação e autor');
});

caso('RF15/RF12: avaliação, arquivamento e faturamento preservado', async () => {
  await outro(`/api/solicitacoes/${servico}/avaliacao`,'POST',{nota:5},404);
  await cliente(`/api/solicitacoes/${servico}/avaliacao`,'POST',{nota:6},400);
  await cliente(`/api/solicitacoes/${servico}/avaliacao`,'POST',{nota:5,comentario:'Atendimento claro e pontual.'},201);
  await cliente(`/api/solicitacoes/${servico}/avaliacao`,'POST',{nota:4},409);
  await mecanico(`/api/solicitacoes/${servico}/avaliacao`,'POST',{nota:4},403);
  await mecanico(`/api/solicitacoes/${servico}/arquivar`,'PATCH');
  assert.equal((await gerente('/api/solicitacoes')).data.some(s=>s.id===servico),false);
  assert.equal((await cliente('/api/solicitacoes')).data.some(s=>s.id===servico),true);
  assert.ok((await gerente('/api/relatorios/faturamento')).data.some(s=>Number(s.valor)===850.5));
});

caso('RF14: banco impede alteração e exclusão de registros de auditoria', async () => {
  const [[row]] = await db.query('SELECT id FROM auditoria LIMIT 1');
  await assert.rejects(db.execute('UPDATE auditoria SET resumo=? WHERE id=?',['adulterado',row.id]),/imut|auditoria/i);
  await assert.rejects(db.execute('DELETE FROM auditoria WHERE id=?',[row.id]),/imut|auditoria/i);
});

caso('RF14/RNF02: falha da auditoria desfaz estoque, OS, equipe e decisões', async () => {
  const p = (await gerente('/api/pecas','POST',{nome:'Peça rollback',categoria:'Outros',quantidade:0,min:1,preco:20},201)).data;
  const pendente = (await cliente('/api/solicitacoes','POST',osPayload(),201)).data.id;
  const aprovavel = (await gerente('/api/ordens-servico','POST',osPayload({status:'Aguardando Aprovação',custoSugerido:200}),201)).data.id;
  const orcamento = (await cliente('/api/solicitacoes')).data.find(s=>s.id===aprovavel);
  await db.query("CREATE TRIGGER homologacao_falha_auditoria BEFORE INSERT ON auditoria FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Falha simulada de auditoria'");
  try {
    await gerente(`/api/pecas/${p.id}`,'PUT',{nome:'Peça alterada',categoria:'Outros',quantidade:0,min:1,preco:99},500);
    assert.equal((await gerente('/api/pecas')).data.find(i=>i.id===p.id).nome,'Peça rollback');
    await gerente(`/api/pecas/${p.id}`,'DELETE',undefined,500);
    assert.ok((await gerente('/api/pecas')).data.some(i=>i.id===p.id));
    await gerente('/api/equipe','POST',{nome:'Equipe Rollback',email:'rollback@homologacao.local',senha,tipo:'mecanico'},500);
    const [[contagem]] = await db.execute('SELECT COUNT(*) total FROM usuarios WHERE email=?',['rollback@homologacao.local']);
    assert.equal(contagem.total,0);
    await mecanico(`/api/solicitacoes/${pendente}`,'PUT',{status:'Em Análise'},500);
    await cliente(`/api/solicitacoes/${aprovavel}`,'PUT',{status:'Aprovado',orcamentoVersao:orcamento.orcamentoVersao,orcamentoHash:orcamento.orcamentoHash},500);
    const [rows] = await db.query('SELECT id,status FROM solicitacoes WHERE id IN (?,?)',[pendente,aprovavel]);
    assert.equal(rows.find(s=>s.id===pendente).status,'Pendente');
    assert.equal(rows.find(s=>s.id===aprovavel).status,'Aguardando Aprovação');
    const [[antes]] = await db.query('SELECT COUNT(*) total FROM solicitacoes');
    await gerente('/api/ordens-servico','POST',osPayload(),500);
    await cliente('/api/solicitacoes','POST',osPayload(),500);
    const [[depois]] = await db.query('SELECT COUNT(*) total FROM solicitacoes');
    assert.equal(depois.total,antes.total);
    await mecanico('/api/movimentacoes','POST',{pecaId:p.id,tipo:'Entrada',quantidade:3,obs:'Reposição rollback'},500);
    assert.equal((await gerente('/api/pecas')).data.find(i=>i.id===p.id).quantidade,0);
  } finally {
    await db.query('DROP TRIGGER homologacao_falha_auditoria');
  }
});

caso('RF02: SMTP local entrega link; token hash expira em 1h e senha revoga sessões', async () => {
  const antiga = await sessao('outro@homologacao.local');
  await outro('/api/recuperar-senha','POST',{email:'outro@homologacao.local'});
  assert.equal(emails.length,1);
  const expirado = emails[0].replace(/=\r\n/g,'').replace(/=3D/g,'=').match(/token=([a-f0-9]{64})/)?.[1];
  assert.ok(expirado);
  await db.execute('UPDATE usuarios SET reset_token_expira=DATE_SUB(NOW(), INTERVAL 1 MINUTE) WHERE id=?',[users.outro]);
  await outro('/api/resetar-senha','POST',{token:expirado,novaSenha:'SenhaExpirada@2026!'},400);
  await outro('/api/recuperar-senha','POST',{email:'outro@homologacao.local'});
  assert.equal(emails.length,2);
  const mensagem = emails[1].replace(/=\r\n/g,'').replace(/=3D/g,'=');
  const token = mensagem.match(/token=([a-f0-9]{64})/)?.[1];
  assert.ok(token,'SMTP deve entregar o link com token');
  const [[registro]] = await db.execute('SELECT reset_token,reset_token_expira FROM usuarios WHERE id=?',[users.outro]);
  assert.equal(registro.reset_token,crypto.createHash('sha256').update(token).digest('hex'));
  assert.ok(registro.reset_token_expira.getTime()-Date.now()>3500000);
  await outro('/api/resetar-senha','POST',{token,novaSenha:'SenhaNova@2026!'});
  await antiga('/api/solicitacoes','GET',undefined,401);
  await outro('/api/resetar-senha','POST',{token,novaSenha:'SenhaOutra@2026!'},400);
  await sessao('outro@homologacao.local','SenhaNova@2026!');
});

caso('RNF03: CORS, CSP e arquivos privados com autenticação real', async () => {
  const res = await fetch(base+'/login.html');
  assert.ok(res.headers.get('content-security-policy'));
  for (const p of ['/server.js','/.env','/autoassis_db.sql','/package.json']) assert.equal((await fetch(base+p)).status,404);
  assert.equal((await fetch(base+'/api/saude',{headers:{Origin:'https://origem-indevida.example'}})).status,403);
  const anon = await sessao();
  await anon('/api/pecas','POST',{},401);
});

caso('RF11/RF16/RNF04: navegador real, documento PDF, temas, celular e isolamento visual', async () => {
  browser = await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--no-proxy-server']});
  const context = await browser.newContext({viewport:{width:1366,height:900},timezoneId:'America/Sao_Paulo'});
  context.setDefaultTimeout(10000);
  context.setDefaultNavigationTimeout(15000);
  const page = await context.newPage();
  const erros = [];
  page.on('pageerror',e=>erros.push(e.message));
  async function login(tipo) {
    await page.goto(base+'/login.html');
    await page.locator('#email').fill(`${tipo}@homologacao.local`);
    await page.locator('#password').fill(senha);
    await page.locator('#submitBtn').click();
    await page.waitForURL(tipo==='cliente'?'**/cliente.html':'**/dashboard.html');
  }
  await login('gerente');
  await page.screenshot({path:path.join(output,'gerente-dashboard.png'),fullPage:true});
  for (const tela of ['dashboard','estoque','movimentacao','servicos','relatorio','consultas','gerentes','auditoria']) {
    await page.goto(`${base}/${tela}.html`);
    await page.locator('main').waitFor({state:'visible'});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,tela);
  }
  await page.goto(base+'/servicos.html');
  const bloqueado = page.waitForEvent('popup');
  await page.getByRole('button',{name:'Gerar contrato',exact:true}).first().click();
  const incompleto = await bloqueado;
  if (!incompleto.isClosed()) await incompleto.waitForEvent('close');
  await page.getByText('Complete os dados da oficina em Acessos antes de emitir contratos.',{exact:true}).waitFor();
  await gerente('/api/configuracao-oficina','PUT',{nome:'Oficina Homologação',documento:'12.345.678/0001-90',telefone:'(18) 3333-4444',email:'oficina@homologacao.local',endereco:'Rua dos Testes, 100 - Assis/SP'});
  await gerente('/api/ordens-servico','POST',osPayload({status:'Aguardando Aprovação',custoSugerido:420}),201);
  await page.goto(base+'/servicos.html');
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button',{name:'Gerar contrato',exact:true}).first().click();
  const popup = await popupPromise;
  await popup.waitForLoadState('domcontentloaded');
  await popup.locator('body').filter({hasText:'Oficina Homologação'}).waitFor();
  const texto = await popup.locator('body').innerText();
  assert.match(texto,/SHA-256|[a-f0-9]{64}/i);
  assert.match(texto,/assinatura/i);
  await popup.pdf({path:path.join(output,'ordem-termo-homologacao.pdf'),format:'A4',printBackground:true});
  await popup.close();
  await login('mecanico');
  await page.goto(base+'/estoque.html');
  await page.locator('main').waitFor({state:'visible'});
  assert.equal(await page.locator('main').innerText().then(t=>/R\$/.test(t)),false);
  await page.goto(base+'/relatorio.html');
  await page.waitForURL('**/dashboard.html');
  await page.screenshot({path:path.join(output,'mecanico-dashboard.png'),fullPage:true});
  await login('cliente');
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:path.join(output,'cliente-celular.png'),fullPage:true});
  for (const tema of ['light','dark']) {
    await page.evaluate(tema=>{localStorage.setItem('autoassis:theme',tema);},tema);
    await page.reload();
    assert.equal(await page.locator('html').getAttribute('data-theme'),tema);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
  assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k!=='autoassis:theme')),[]);
  assert.deepEqual(erros,[]);
  await context.close();
});

caso('Interface real: cadastro de peça, movimentação, solicitação, orçamento, execução, avaliação e CSV', async () => {
  browser ||= await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--no-proxy-server']});
  const perfis = {};
  const contexts = [];
  for (const tipo of ['gerente','mecanico','cliente']) {
    const context = await browser.newContext({acceptDownloads:true,timezoneId:'America/Sao_Paulo'});
    contexts.push(context);
    context.setDefaultTimeout(12000);
    context.setDefaultNavigationTimeout(15000);
    const page = await context.newPage();
    page.on('dialog',dialog=>dialog.accept());
    await page.goto(base+'/login.html');
    await page.locator('#email').fill(`${tipo}@homologacao.local`);
    await page.locator('#password').fill(senha);
    await page.locator('#submitBtn').click();
    await page.waitForURL(tipo==='cliente'?'**/cliente.html':'**/dashboard.html');
    perfis[tipo] = page;
  }
  const m = perfis.mecanico, g = perfis.gerente, c = perfis.cliente;
  await m.goto(base+'/criarpeca.html');
  assert.equal(await m.locator('#preco').isVisible(),false);
  await m.locator('#nome').fill('Filtro criado pela interface');
  await m.locator('#categoria').selectOption('Filtros');
  await m.locator('#descricao').fill('Cadastro operacional de homologação');
  await m.locator('#localizacao').fill('Prateleira T1');
  await m.locator('#quantidade').fill('0');
  await m.locator('#submitBtn').click();
  await m.waitForURL('**/estoque.html');
  const p = (await gerente('/api/pecas')).data.find(p=>p.nome==='Filtro criado pela interface');
  assert.ok(p);
  await m.goto(base+'/novamovimentacao.html');
  await m.locator('#pecaSelect').selectOption(String(p.id));
  await m.locator('#quantidade').fill('4');
  await m.locator('#obs').fill('=1+1');
  await m.getByRole('button',{name:'Registrar movimentação'}).click();
  await m.waitForURL('**/movimentacao.html');
  assert.equal((await gerente('/api/pecas')).data.find(i=>i.id===p.id).quantidade,4);
  await g.goto(base+'/estoque.html');
  await g.locator('#searchInput').fill(p.nome);
  await g.getByRole('button',{name:/^Editar peça /}).click();
  await g.waitForURL('**/criarpeca.html*');
  assert.equal(await g.locator('#quantidade').isEditable(),false);
  await g.locator('#preco').fill('79.90');
  await g.locator('#submitBtn').click();
  await g.waitForURL('**/estoque.html');
  assert.equal(Number((await gerente('/api/pecas')).data.find(i=>i.id===p.id).preco),79.9);
  await c.goto(base+'/novasoli.html');
  await c.locator('#telefone').fill('(18) 99999-0000');
  await c.locator('#veiculo').fill('Veículo fluxo interface');
  await c.locator('#placa').fill('TST1A23');
  await c.locator('#problema').fill('Revisão criada e concluída pelo navegador real.');
  const created = c.waitForResponse(r=>r.url().endsWith('/api/solicitacoes')&&r.request().method()==='POST');
  await c.locator('#btnSubmit').click();
  const id = (await (await created).json()).id;
  assert.ok(id);
  await c.waitForURL('**/cliente.html');
  await m.goto(`${base}/gerenciar_solicitacao.html?id=${id}`);
  await m.getByRole('button',{name:'Colocar em análise',exact:true}).click();
  await m.waitForURL('**/servicos.html');
  await g.goto(`${base}/gerenciar_solicitacao.html?id=${id}`);
  await g.getByRole('button',{name:'Enviar orçamento',exact:true}).click();
  await g.locator('#valorOrcamento').fill('590.50');
  await g.getByRole('button',{name:'Confirmar orçamento',exact:true}).click();
  await g.waitForURL('**/servicos.html');
  await c.reload();
  const card = c.locator('article').filter({hasText:'Veículo fluxo interface'});
  await card.getByRole('button',{name:'Aceitar',exact:true}).click();
  await card.getByText('Aprovado',{exact:true}).waitFor();
  for (const acao of ['Iniciar serviço','Finalizar serviço']) {
    await m.goto(`${base}/gerenciar_solicitacao.html?id=${id}`);
    await m.getByRole('button',{name:acao,exact:true}).click();
    await m.waitForURL('**/servicos.html');
  }
  await c.reload();
  await c.getByRole('link',{name:'Histórico',exact:true}).click();
  const historico = c.locator('article').filter({hasText:'Veículo fluxo interface'});
  await historico.getByRole('radio',{name:'5 estrelas',exact:true}).click();
  await historico.getByLabel('Comentário sobre o atendimento').fill('Ciclo real concluído.');
  await historico.getByRole('button',{name:'Enviar avaliação',exact:true}).click();
  await historico.getByText('Sua avaliação: ★★★★★',{exact:true}).waitFor();
  await c.screenshot({path:path.join(output,'cliente-ciclo-completo.png'),fullPage:true});
  await g.goto(base+'/relatorio.html');
  const downloadExcel = g.waitForEvent('download');
  await g.getByRole('button',{name:'Baixar relatório',exact:true}).click();
  const excel = await downloadExcel;
  assert.match(excel.suggestedFilename(), /\.xlsx$/);
  await excel.saveAs(path.join(output,'movimentacoes-reais.xlsx'));
  const Excel = require('../../exceljs.min');
  const workbook = new Excel.Workbook();
  await workbook.xlsx.load(fs.readFileSync(path.join(output,'movimentacoes-reais.xlsx')));
  assert.ok(workbook.getWorksheet('Movimentações'));
  await g.getByLabel('Formato do arquivo').selectOption('csv');
  const download = g.waitForEvent('download');
  await g.getByRole('button',{name:'Baixar relatório',exact:true}).click();
  const arquivo = await download;
  await arquivo.saveAs(path.join(output,'movimentacoes-reais.csv'));
  assert.match(fs.readFileSync(path.join(output,'movimentacoes-reais.csv'),'utf8'),/'=1\+1/);
  await g.getByLabel('Tipo de relatório').selectOption('faturamento');
  const financeiro = g.waitForEvent('download');
  await g.getByRole('button',{name:'Baixar relatório',exact:true}).click();
  await (await financeiro).saveAs(path.join(output,'faturamento-real.csv'));
  assert.match(fs.readFileSync(path.join(output,'faturamento-real.csv'),'utf8'),/590,50/);
  for (const context of contexts) await context.close();
}, 120000);

caso('RF01: limite de oito falhas por conta/IP bloqueia a nona tentativa', async () => {
  const anon = await sessao();
  for (let i=0;i<8;i++) await anon('/api/login','POST',{email:'inexistente@homologacao.local',senha},401);
  const bloqueada = await anon('/api/login','POST',{email:'inexistente@homologacao.local',senha},429);
  assert.ok(Number(bloqueada.headers.get('retry-after'))>0);
  await sessao('gerente@homologacao.local');
});

caso('Infraestrutura: reimportação, backup, restauração com auditoria imutável e migração idempotente', async () => {
  await db.query(fs.readFileSync(path.resolve('autoassis_db.sql'),'utf8').replaceAll('autoassis_novo',database));
  const { backupDatabase } = require('../../scripts/backup-database');
  const arquivo = await backupDatabase();
  const restored = database+'_restaurado';
  const dump = fs.readFileSync(arquivo,'utf8').replaceAll(database,restored);
  const resultado = spawnSync('C:/xampp/mysql/bin/mysql.exe',[
    '--no-defaults','--host=127.0.0.1',`--port=${process.env.DB_PORT}`,'--user=root','--default-character-set=utf8mb4'
  ],{input:dump,encoding:'utf8',timeout:20000});
  assert.equal(resultado.status,0,resultado.stderr);
  const restore = await mysql.createConnection({host:'127.0.0.1',port:Number(process.env.DB_PORT),user:'root',database:restored});
  try {
    for (const table of ['usuarios','pecas','solicitacoes','movimentacoes','auditoria','pesquisas_satisfacao']) {
      const [[antes]] = await db.query(`SELECT COUNT(*) total FROM ${table}`);
      const [[depois]] = await restore.query(`SELECT COUNT(*) total FROM ${table}`);
      assert.equal(depois.total,antes.total,table);
    }
    await assert.rejects(restore.query('UPDATE auditoria SET resumo=\'adulterado\' WHERE id=(SELECT n.id FROM (SELECT id FROM auditoria LIMIT 1) n)'),/imut|auditoria/i);
  } finally { await restore.end(); }
  const env = {...process.env,DB_NAME:restored};
  const primeira = spawnSync(process.execPath,['scripts/migrate.js'],{env,encoding:'utf8',timeout:30000});
  assert.equal(primeira.status,0,primeira.stderr);
  assert.match(primeira.stdout,/aplicada com sucesso/);
  const segunda = spawnSync(process.execPath,['scripts/migrate.js'],{env,encoding:'utf8',timeout:15000});
  assert.equal(segunda.status,0,segunda.stderr);
  assert.match(segunda.stdout,/Nenhuma migração pendente/);
});

caso('RF09/RF10: orçamento legado não oferece decisão até revisão explícita do gerente', async () => {
  const id = (await gerente('/api/ordens-servico','POST',osPayload({veiculo:'Veículo orçamento legado',status:'Aguardando Aprovação',custoSugerido:180}),201)).data.id;
  await db.execute('UPDATE solicitacoes SET orcamentoVersao=0,orcamentoHash=NULL WHERE id=?',[id]);
  browser ||= await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--no-proxy-server']});
  const context = await browser.newContext(); context.setDefaultTimeout(12000);
  const page = await context.newPage();
  await page.goto(base+'/login.html');
  await page.locator('#email').fill('cliente@homologacao.local');
  await page.locator('#password').fill(senha);
  await page.locator('#submitBtn').click();
  await page.waitForURL('**/cliente.html');
  const card = page.locator('article').filter({hasText:'Veículo orçamento legado'});
  await card.getByText('A oficina está revisando este orçamento.',{exact:false}).waitFor();
  assert.equal(await card.getByRole('button',{name:'Aceitar',exact:true}).count(),0);
  await mecanico(`/api/solicitacoes/${id}/contrato`,'GET',undefined,403);
  await gerente(`/api/solicitacoes/${id}/revisar-orcamento`,'POST',{});
  await gerente(`/api/solicitacoes/${id}`,'PUT',{status:'Aguardando Aprovação',custoSugerido:220});
  await page.reload();
  await card.getByRole('button',{name:'Aceitar',exact:true}).waitFor();
  await context.close();
});

require('./roteiro-slide.cjs')({ caso, contexto: () => ({ base, gerente, mecanico, senha, db, output }) });
