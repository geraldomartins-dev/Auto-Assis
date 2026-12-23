'use strict';
require('dotenv').config({ quiet: true });
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const mysql = require('mysql2/promise');
const { chromium } = require('@playwright/test');
const root = path.join(__dirname, '..');
const output = path.join(root, 'output', 'revisao-completa-20261201');
const hom = JSON.parse(fs.readFileSync(path.join(output, 'homologacao', 'homologacao-resultados.json'), 'utf8'));
if (!/^autoassis_homologacao_\d+$/.test(hom.database)) throw new Error('Base fora do escopo de teste');
const secret = crypto.randomBytes(48).toString('hex');
Object.assign(process.env, { NODE_ENV: 'test', DB_HOST: '127.0.0.1', DB_PORT: '3306', DB_USER: 'root', DB_PASSWORD: '', DB_NAME: hom.database, AUTH_SECRET: secret, SMTP_USER: '', SMTP_PASSWORD: '' });
let db, pool, server, browser;
const results = [], failures = [], network = [];
function inspectPage() {
  const visible = el => { const s = getComputedStyle(el), r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const sig = selector => { const el = document.querySelector(selector); if (!el) return null; const s = getComputedStyle(el); return [s.backgroundColor,s.color,s.fontFamily,s.fontSize,s.padding,s.borderRightWidth,s.textTransform,s.transform]; };
  const labels = [];
  for (const el of document.querySelectorAll('input:not([type=hidden]),select,textarea')) {
    if (!visible(el)) continue;
    if (!el.labels?.length && !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby') && !el.getAttribute('title') && !['submit','button','checkbox','radio'].includes(el.type)) labels.push(el.id || el.name || el.tagName);
  }
  const rgba = value => { const m = value.match(/[\d.]+/g); if(!m)return [0,0,0,0]; const c=m.map(Number); if(value.startsWith('color(srgb'))for(let i=0;i<3;i++)c[i]*=255; return c; };
  const composite = (fg,bg) => { const a = fg[3] ?? 1; return [0,1,2].map(i => fg[i] * a + bg[i] * (1-a)); };
  const lum = c => c.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
  const contrast = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.children.length || !el.textContent.trim() || /^(SCRIPT|STYLE|OPTION|SVG|PATH)$/.test(el.tagName) || !visible(el) || el.closest('svg,[aria-hidden=true],button:disabled')) continue;
    const s = getComputedStyle(el);
    const chain = []; let opacity = 1;
    for (let node=el;node;node=node.parentElement) { const cs=getComputedStyle(node); opacity *= Number(cs.opacity); chain.push(rgba(cs.backgroundColor)); }
    if (opacity < .95) continue;
    let bg=[255,255,255]; for (const c of chain.reverse()) bg=composite(c,bg);
    const color=rgba(s.color), fg=composite(color,bg), a=lum(fg), b=lum(bg), ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    const large=parseFloat(s.fontSize)>=24 || (parseFloat(s.fontSize)>=18.66 && Number(s.fontWeight)>=700);
    if (ratio+.02 < (large?3:4.5)) contrast.push({ tag: el.tagName, class: el.className, text: el.textContent.trim().slice(0,80), color:s.color, background:bg.map(Math.round), ratio:Math.round(ratio*100)/100 });
  }
  const overflowElements=[...document.querySelectorAll('body *')].filter(el=>visible(el)&&!el.closest('aside,.skip-link,.nav-backdrop')).map(el=>({tag:el.tagName,class:el.className,id:el.id,left:Math.round(el.getBoundingClientRect().left),right:Math.round(el.getBoundingClientRect().right),text:el.textContent.trim().slice(0,45)})).filter(el=>el.right>innerWidth+1||el.left < -1).slice(0,20);
  return { overflowElements, overflow: document.documentElement.scrollWidth > innerWidth+1, documentWidth:document.documentElement.scrollWidth, title:document.title, missingLabels:labels, contrast:contrast.slice(0,35), sidebar:{ aside:sig('aside'),logo:sig('aside .logo'),active:sig('aside nav a.active'),avatarCount:document.querySelectorAll('aside .profile-avatar').length }, active:document.querySelector('aside nav a.active')?.getAttribute('href') };
}
(async()=>{
  db = await mysql.createConnection({ host:'127.0.0.1',port:3306,user:'root',password:'',database:hom.database });
  const [people] = await db.execute('SELECT id,nome,email,tipo,auth_version FROM usuarios ORDER BY id');
  const users = Object.fromEntries(['gerente','mecanico','cliente'].map(role=>[role,people.find(u=>u.tipo===role)]));
  const [parts] = await db.execute('SELECT id FROM pecas LIMIT 1');
  const reset = crypto.randomBytes(32).toString('hex');
  await db.execute('UPDATE usuarios SET reset_token=?,reset_token_expira=DATE_ADD(NOW(),INTERVAL 1 HOUR) WHERE id=?',[crypto.createHash('sha256').update(reset).digest('hex'),users.cliente.id]);
  const states=['Pendente','Em Análise','Aguardando Aprovação','Aprovado','Em Andamento','Concluído','Rejeitado'];
  const services=[];
  for (const status of states) {
    const [existing] = await db.execute('SELECT id FROM solicitacoes WHERE nomeCliente=? AND status=? LIMIT 1',['Cliente Revisão Completa',status]);
    if(existing.length){services.push({id:Number(existing[0].id),status});continue;}
    const [r]=await db.execute('INSERT INTO solicitacoes(clienteUsuarioId,nomeCliente,emailCliente,telefone,veiculo,ano,placa,problema,status,custoSugerido,responsavel,dataInicio,orcamentoVersao) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',[users.cliente.id,'Cliente Revisão Completa',users.cliente.email,'11999999999','Veículo '+status,'2022','ABC1D23','Verificar ruído e funcionamento do veículo; descrição de teste para conferência das telas.',status,350,status==='Em Andamento'||status==='Concluído'?users.mecanico.nome:null,status==='Em Andamento'||status==='Concluído'?'2026-12-01':null,['Pendente','Em Análise'].includes(status)?0:1]);
    const id=Number(r.insertId), osNumero=`OS-2026-${String(id).padStart(6,'0')}`;
    await db.execute('UPDATE solicitacoes SET osNumero=?,orcamentoHash=? WHERE id=?',[osNumero,['Pendente','Em Análise'].includes(status)?null:crypto.createHash('sha256').update(JSON.stringify({id,osNumero,custoSugerido:'350.00',versao:1})).digest('hex'),id]);
    services.push({id,status});
  }
  const {app,pool:p}=require('../server'); pool=p;
  server=app.listen(0,'127.0.0.1'); await new Promise(resolve=>server.once('listening',resolve));
  const base=`http://127.0.0.1:${server.address().port}`;
  browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  const appPages=['dashboard','estoque','criarpeca','movimentacao','novamovimentacao','servicos','consultas'];
  const parent={criarpeca:'estoque',novamovimentacao:'movimentacao',novaos:'servicos',gerenciar_solicitacao:'servicos'};
  for(const role of (process.env.VISUAL_ROLES?.split(',') || ['publico','gerente','mecanico','cliente']))for(const theme of (process.env.VISUAL_THEMES?.split(',') || ['light','dark'])) {
    const u=users[role];
    let token=''; if(u){const payload=Buffer.from(JSON.stringify({aud:'autoassis',sub:u.id,tipo:u.tipo,ver:u.auth_version,exp:Math.floor(Date.now()/1000)+3600})).toString('base64url');token=payload+'.'+crypto.createHmac('sha256',secret).update(payload).digest('base64url');}
    const context=await browser.newContext({viewport:{width:1366,height:900},timezoneId:'America/Sao_Paulo',serviceWorkers:'block'});
    await context.addInitScript(({u,token,theme})=>{localStorage.setItem('autoassis:theme',theme);if(u){sessionStorage.setItem('authToken',token);sessionStorage.setItem('authUsuario',JSON.stringify(u));}},{u,token,theme});
    await context.route('**/*',route=>{if(new URL(route.request().url()).origin===base)return route.continue();network.push(route.request().url());return route.abort('internetdisconnected');});
    const page=await context.newPage();page.setDefaultTimeout(10000);
    let errors=[];page.on('pageerror',e=>errors.push(e.message));
    const routes=role==='publico'?['login','cadastro','recuperar','nova-senha','termos-uso','politica-privacidade'].map(name=>({name,query:name==='nova-senha'?`?token=${reset}`:''}))
      :role==='cliente'?['cliente','novasoli'].map(name=>({name,query:''}))
      :[...(role==='gerente'?[...appPages,'novaos','relatorio','gerentes','auditoria']:appPages).map(name=>({name,query:''})),{name:'criarpeca',query:`?id=${parts[0].id}`,label:'editarpeca'},...services.filter(s=>['Pendente','Aguardando Aprovação','Aprovado','Em Andamento','Concluído'].includes(s.status)).map(s=>({name:'gerenciar_solicitacao',query:`?id=${s.id}`,label:'atendimento-'+states.indexOf(s.status)}))];
    for(const width of (process.env.VISUAL_WIDTHS?.split(',').map(Number) || [1366,1024,768,390,320])) {
      await page.setViewportSize({width,height:900});
      let reference=null;
      for(const route of routes.filter(route=>!process.env.VISUAL_PAGES||process.env.VISUAL_PAGES.split(',').includes(route.label||route.name))){
        errors=[];
        const response=await page.goto(`${base}/${route.name}.html${route.query}`,{waitUntil:'networkidle',timeout:20000});
        await page.waitForFunction(()=>!document.documentElement.classList.contains('aa-booting')||document.documentElement.classList.contains('aa-ready'));
        const info=await page.evaluate(inspectPage), expected=`/${route.name}.html`, problems=[];
        if(response.status()!==200)problems.push('HTTP '+response.status());
        if(new URL(page.url()).pathname!==expected)problems.push('Redirecionamento indevido: '+new URL(page.url()).pathname);
        if(info.overflow)problems.push('Rolagem horizontal do documento');
        if(errors.length)problems.push('Erro JavaScript: '+errors.join('; '));
        if(info.missingLabels.length)problems.push('Campos sem rótulo: '+info.missingLabels.join(', '));
        if(route.name==='dashboard')reference=info.sidebar;
        if(reference&&width>=1024&&JSON.stringify(reference)!==JSON.stringify(info.sidebar))problems.push('Menu/identidade visual diferentes do dashboard');
        const target=parent[route.name]||route.name;
        if(u&&role!=='cliente'&&info.active!==target+'.html')problems.push('Módulo ativo incorreto: '+info.active);
        const record={role,theme,width,page:route.label||route.name,...info,problems};
        if(process.env.VISUAL_CAPTURE_ALL==='1'||[1366,390].includes(width)){
          const dir=path.join(output,'visual',`${role}-${theme}-${width}`);fs.mkdirSync(dir,{recursive:true});
          record.screenshot=path.join(dir,(route.label||route.name)+'.png');
          await page.screenshot({path:record.screenshot,fullPage:true,animations:'disabled'});
        }
        results.push(record);if(problems.length)failures.push({role,theme,width,page:record.page,problems});
        if(width<=768&&u&&await page.locator('.mobile-menu').isVisible().catch(()=>false)){
          await page.locator('.mobile-menu').click();
          if(await page.locator('.mobile-menu').getAttribute('aria-expanded')!=='true')failures.push({role,theme,width,page:record.page,problems:['Menu não abriu']});
          await page.keyboard.press('Escape');
          if(await page.locator('.mobile-menu').getAttribute('aria-expanded')!=='false')failures.push({role,theme,width,page:record.page,problems:['Escape não fechou o menu']});
        }
      }
      fs.writeFileSync(path.join(output,process.env.VISUAL_REPORT || 'visual-resultados.json'),JSON.stringify({total:results.length,failures,network,results},null,2),'utf8');
      console.log(`${role} / ${theme} / ${width}px: ${routes.length} telas conferidas; ${failures.length} ocorrências acumuladas.`);
    }
    await context.close();
  }
  console.log(`TOTAL: ${results.length} combinações, ${failures.length} ocorrências estruturais.`);
})().catch(e=>{console.error(e.stack);process.exitCode=1;}).finally(async()=>{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));await pool?.end();await db?.end();});
