'use strict';
require('dotenv').config({quiet:true});
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),net=require('node:net'),assert=require('node:assert/strict');
const mysql=require('mysql2/promise');const {chromium}=require('@playwright/test');
const root=path.join(__dirname,'..'),out=path.join(root,'output/revisao-completa-20261201');
const hom=JSON.parse(fs.readFileSync(path.join(out,'homologacao/homologacao-resultados.json'),'utf8'));
assert(/^autoassis_homologacao_\d+$/.test(hom.database));
const secret=crypto.randomBytes(48).toString('hex'),results=[];let db,pool,server,browser,base;
function ok(message){results.push(message);console.log('OK '+message);}
(async()=>{
  db=await mysql.createConnection({host:'127.0.0.1',port:3306,user:'root',password:'',database:hom.database});
  const [users]=await db.execute('SELECT id,nome,email,tipo,auth_version FROM usuarios ORDER BY id');
  const [parts]=await db.execute('SELECT id,quantidade FROM pecas WHERE quantidade>0 ORDER BY id LIMIT 1');
  const probe=net.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));base=`http://127.0.0.1:${port}`;
  Object.assign(process.env,{NODE_ENV:'test',DB_HOST:'127.0.0.1',DB_PORT:'3306',DB_USER:'root',DB_PASSWORD:'',DB_NAME:hom.database,AUTH_SECRET:secret,FRONTEND_URL:base,CORS_ORIGIN:base,SMTP_USER:'',SMTP_PASSWORD:''});
  const app=require('../server');pool=app.pool;server=app.app.listen(port,'127.0.0.1');await new Promise(r=>server.once('listening',r));
  browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  async function make(role,theme='light',width=1366){
    const u=users.find(u=>u.tipo===role);let token='';if(u){const payload=Buffer.from(JSON.stringify({aud:'autoassis',sub:u.id,tipo:u.tipo,ver:u.auth_version,exp:Math.floor(Date.now()/1000)+3600})).toString('base64url');token=payload+'.'+crypto.createHmac('sha256',secret).update(payload).digest('base64url');}
    const context=await browser.newContext({viewport:{width,height:900},timezoneId:'America/Sao_Paulo'});
    await context.addInitScript(({u,token,theme})=>{localStorage.setItem('autoassis:theme',theme);if(u&&!sessionStorage.getItem('revisaoInicializada')){sessionStorage.setItem('revisaoInicializada','1');sessionStorage.setItem('authToken',token);sessionStorage.setItem('authUsuario',JSON.stringify(u));}},{u,token,theme});
    const page=await context.newPage();page.setDefaultTimeout(12000);return {context,page};
  }
  for(const role of ['gerente','mecanico'])for(const theme of ['light','dark'])for(const width of [1366,390]){
    const {context,page}=await make(role,theme,width);const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(base+'/consultas.html');await page.locator('.question-btn').first().waitFor();
    const count=await page.locator('.question-btn:visible').count();assert.equal(count,role==='gerente'?8:6);
    for(let i=0;i<count;i++){
      const button=page.locator('.question-btn:visible').nth(i),label=(await button.innerText()).trim();await button.click();await page.waitForFunction(()=>{const t=document.getElementById('answerContent').textContent;return t.trim()&&!t.includes('Consultando dados...');});
      const answer=await page.locator('#answerContent').innerText();assert(!/NaN|undefined|Não foi possível carregar|Consultando dados/.test(answer),answer);if(role==='mecanico')assert(!/R\$/.test(answer));ok(`${role}/${theme}/${width}px: consulta ${label}`);
    }
    assert.deepEqual(errors,[]);await context.close();
  }
  const {context,page}=await make('mecanico');
  await page.goto(base+'/dashboard.html');await page.waitForSelector('html.aa-ready .skip-link',{state:'attached'});await page.waitForSelector('html.aa-ready body',{state:'visible'});await page.keyboard.press('Tab');assert.equal(await page.locator(':focus').getAttribute('class'),'skip-link');await page.keyboard.press('Enter');assert.equal(await page.locator(':focus').getAttribute('id'),'conteudo-principal');ok('atalho de teclado leva ao conteúdo principal');
  await page.goto(base+'/estoque.html');await page.locator('#searchInput').fill('ZZZ-sem-resultado-123');await page.waitForTimeout(150);assert.equal(await page.locator('.inventory-grid .card').count(),0);await page.locator('#searchInput').fill('');
  await page.getByRole('button',{name:/^Ajustar quantidade de/}).first().click();assert.equal(await page.locator('#ajusteQuantidadeDialog').isVisible(),true);await page.locator('#cancelarAjuste').click();assert.equal(await page.locator('#ajusteQuantidadeDialog').isVisible(),false);ok('busca sem resultados e cancelamento do ajuste de estoque');
  await page.goto(base+'/criarpeca.html');await page.locator('#nome').fill('Peça mantida após falha');await page.locator('#categoria').selectOption('Outros');
  const route=base+'/api/pecas';await page.route(route,r=>r.request().method()==='POST'?r.fulfill({status:503,json:{erro:'Falha simulada de disponibilidade'}}):r.continue());
  await page.locator('#submitBtn').click();await page.locator('#pecaStatus').filter({hasText:'Falha simulada'}).waitFor();assert.equal(await page.locator('#nome').inputValue(),'Peça mantida após falha');assert.equal(await page.locator('#submitBtn').isEnabled(),true);await page.unroute(route);ok('falha do servidor preserva o formulário e permite tentar novamente');
  page.once('dialog',d=>d.dismiss());await page.locator('aside nav a[href="estoque.html"]').click();assert(new URL(page.url()).pathname.endsWith('/criarpeca.html'));assert.equal(await page.locator('#nome').inputValue(),'Peça mantida após falha');
  page.once('dialog',d=>d.accept());await page.locator('aside nav a[href="estoque.html"]').click();await page.waitForURL('**/estoque.html');ok('proteção contra perda de dados permite permanecer ou descartar alterações');
  await page.goto(base+'/novamovimentacao.html');await page.locator('#pecaSelect').selectOption(String(parts[0].id));
  await page.locator('.tipo-btn.saida').focus();await page.keyboard.press('Space');assert.equal(await page.locator('.tipo-btn.saida').getAttribute('aria-pressed'),'true');await page.locator('.tipo-btn.entrada').focus();await page.keyboard.press('Enter');assert.equal(await page.locator('.tipo-btn.entrada').getAttribute('aria-pressed'),'true');await page.locator('.tipo-btn.saida').click();ok('tipo de movimentação pode ser selecionado com Enter e Espaço');
  await page.locator('#quantidade').fill(String(Number(parts[0].quantidade)+1));assert.equal(await page.locator('#movForm').evaluate(el=>el.checkValidity()),false);await page.locator('#obs').fill('Teste de saldo insuficiente pela interface');
  const response=page.waitForResponse(r=>r.url().endsWith('/api/movimentacoes')&&r.request().method()==='POST');await page.locator('button[type=submit]').click();assert.equal((await response).status(),409);assert(new URL(page.url()).pathname.endsWith('/novamovimentacao.html'));assert.equal(await page.locator('#quantidade').inputValue(),String(Number(parts[0].quantidade)+1));await page.evaluate(()=>window.productUI.markSaved(document.getElementById('movForm')));ok('movimentação exige motivo e recusa saída acima do saldo mantendo os dados');
  await page.locator('#quantidade').fill('1');await page.locator('#obs').fill('Saída válida na revisão completa');await page.locator('button[type=submit]').click();await page.waitForURL('**/movimentacao.html');const [[saldoDepois]]=await db.execute('SELECT quantidade FROM pecas WHERE id=?',[parts[0].id]);assert.equal(Number(saldoDepois.quantidade),Number(parts[0].quantidade)-1);ok('saída válida pelo formulário atualizado persiste o saldo e volta ao histórico');
  for(const name of ['gerentes','auditoria','relatorio']){await page.goto(`${base}/${name}.html`);await page.waitForURL('**/dashboard.html');}ok('mecânico não abre telas gerenciais por endereço direto');
  await page.goto(base+'/dashboard.html');await page.locator('aside > button').filter({hasText:'Sair da conta'}).click();await page.waitForURL('**/login.html');assert.equal(await page.evaluate(()=>sessionStorage.getItem('authToken')),null);ok('logout encerra a sessão da aba');await context.close();
  const manager=await make('gerente');await manager.page.goto(base+'/auditoria.html');const options=await manager.page.locator('#acao option').evaluateAll(items=>items.map(o=>o.value));assert.equal(new Set(options).size,options.length);await manager.page.locator('#acao').selectOption('STATUS');await manager.page.locator('#entidade').selectOption('servico');await manager.page.getByRole('button',{name:'Aplicar filtros'}).click();await manager.page.waitForLoadState('networkidle');assert((await manager.page.locator('.audit-entry').count())>0);ok('filtros de auditoria funcionam sem opções duplicadas');await manager.context.close();
  const customer=await make('cliente');for(const name of ['estoque','movimentacao','servicos','gerentes','auditoria','relatorio']){await customer.page.goto(`${base}/${name}.html`);await customer.page.waitForURL('**/cliente.html');}ok('cliente não abre telas internas por endereço direto');await customer.context.close();
  const anon=await make('publico');await anon.page.goto(base+'/login.html');const show=anon.page.locator('#password').locator('..').getByRole('button');await show.click();assert.equal(await anon.page.locator('#password').getAttribute('type'),'text');await show.click();assert.equal(await anon.page.locator('#password').getAttribute('type'),'password');ok('mostrar e ocultar senha funciona no login');await anon.context.close();
  fs.writeFileSync(path.join(out,'interacoes-resultados.json'),JSON.stringify({total:results.length,resultados:results},null,2),'utf8');console.log(`${results.length} interações adicionais verificadas.`);
})().catch(e=>{console.error(e.stack);process.exitCode=1;}).finally(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r));await pool?.end();await db?.end();});
