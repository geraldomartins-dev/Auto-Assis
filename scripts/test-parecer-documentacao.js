'use strict';
// Complemento experimental da documentação: somente base exclusiva, dados fictícios e loopback.
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const assert=require('node:assert/strict'), {performance}=require('node:perf_hooks');
const mysql=require('mysql2/promise'), bcrypt=require('bcrypt');
const database=`autoassis_parecer_${Date.now()}`;
Object.assign(process.env,{NODE_ENV:'test',DB_HOST:'127.0.0.1',DB_PORT:'43306',DB_USER:'root',DB_PASSWORD:'',DB_NAME:database,AUTH_SECRET:crypto.randomBytes(48).toString('hex'),FRONTEND_URL:'http://127.0.0.1:43874',CORS_ORIGIN:'http://127.0.0.1:43874'});
const {app,pool}=require('../server');
const output=path.resolve('output/documentacao-corrigida-20261209/evidencias');fs.mkdirSync(output,{recursive:true});
const result={data:'2026-12-09',executadoEm:new Date().toISOString(),database,node:process.version,plataforma:process.platform,concorrencia:[],seguranca:[]};
let db,server; const tokens={};
async function api(role,route,method='GET',body){const start=performance.now();const r=await fetch('http://127.0.0.1:43874'+route,{method,headers:{'Content-Type':'application/json',...(tokens[role]?{Authorization:`Bearer ${tokens[role]}`}:{})},body:body===undefined?undefined:JSON.stringify(body)});const raw=await r.text();let data;try{data=JSON.parse(raw)}catch{data=raw}return {status:r.status,data,ms:+(performance.now()-start).toFixed(3)}}
function security(id,observado,esperado,ok){result.seguranca.push({id,observado,esperado,passou:ok});assert.ok(ok,id)}
(async()=>{try{
 db=await mysql.createConnection({host:'127.0.0.1',port:43306,user:'root',password:'',multipleStatements:true});
 await db.query(fs.readFileSync('autoassis_db.sql','utf8').replaceAll('autoassis_novo',database));await db.query(`USE \`${database}\``);
 const [[v]]=await db.query('SELECT VERSION() versao');result.banco=v.versao;
 const senha='Documentacao@2026!';const hash=await bcrypt.hash(senha,12);
 for(const role of ['gerente','mecanico','cliente'])await db.execute('INSERT INTO usuarios(nome,email,senha,tipo) VALUES(?,?,?,?)',[`Teste ${role}`,`${role}@parecer.local`,hash,role]);
 server=await new Promise(r=>{const s=app.listen(43874,'127.0.0.1',()=>r(s))});
 for(const role of ['gerente','mecanico','cliente']){const r=await api('', '/api/login','POST',{email:`${role}@parecer.local`,senha});assert.equal(r.status,200);tokens[role]=r.data.token}
 const configs=[{id:'C1',saldo:10,n:2,q:7,ok:1,final:3},{id:'C2',saldo:10,n:5,q:2,ok:5,final:0},{id:'C3',saldo:0,n:2,q:1,ok:0,final:0}];
 for(const c of configs)for(let rodada=1;rodada<=10;rodada++){
  const p=await api('gerente','/api/pecas','POST',{nome:`${c.id} rodada ${rodada}`,categoria:'Teste',quantidade:c.saldo,min:0,preco:5});assert.equal(p.status,201);
  const id=p.data.id;const inicio=performance.now();
  const responses=await Promise.all(Array.from({length:c.n},(_,i)=>api(i%2?'mecanico':'gerente','/api/movimentacoes','POST',{pecaId:id,tipo:'Saída',quantidade:c.q,obs:`Ensaio ${c.id} rodada ${rodada}`})));
  const [[saldo]]=await db.execute('SELECT quantidade FROM pecas WHERE id=?',[id]);
  const [[mov]]=await db.execute("SELECT COUNT(*) n FROM movimentacoes WHERE pecaId=? AND tipo='Saída'",[id]);
  const [[audit]]=await db.execute("SELECT COUNT(*) n FROM auditoria WHERE entidade='estoque' AND entidadeId=?",[String(id)]);
  const ok=responses.filter(r=>r.status===201).length,conf=responses.filter(r=>r.status===409).length;
  const passou=ok===c.ok&&conf===c.n-c.ok&&saldo.quantidade===c.final&&mov.n===c.ok&&audit.n===c.ok;
  result.concorrencia.push({...c,rodada,pecaId:id,codigos:responses.map(r=>r.status),temposMs:responses.map(r=>r.ms),loteMs:+(performance.now()-inicio).toFixed(3),saldoFinal:saldo.quantidade,movimentacoes:mov.n,auditorias:audit.n,passou});assert.ok(passou,`${c.id} ${rodada}`);
 }
 for(const [id,role,route,status] of [['S1','mecanico','/api/relatorios/faturamento',403],['S2','mecanico','/api/equipe',403],['S3','cliente','/api/pecas',403],['S4','','/api/pecas',401]]){const r=await api(role,route);security(id,{status:r.status},status,r.status===status)}
 const r=await api('mecanico','/api/pecas');security('S5',{itens:r.data.length,comPreco:r.data.filter(p=>'preco'in p).length},'nenhum campo preco',r.status===200&&r.data.every(p=>!('preco'in p)));
 const inj=await api('','/api/login','POST',{email:"' OR 1=1 -- ",senha:'qualquer'});security('S6',{status:inj.status,tokenEmitido:!!inj.data.token},'sem token; 400 ou 401',[400,401].includes(inj.status)&&!inj.data.token);
 const literal="Filtro '; DROP TABLE pecas; --";
 const created=await api('gerente','/api/pecas','POST',{nome:literal,categoria:'Teste',quantidade:0,min:0,preco:0});assert.equal(created.status,201);
 const [[registro]]=await db.execute('SELECT nome FROM pecas WHERE id=?',[created.data.id]);const [[cont]]=await db.query('SELECT COUNT(*) n FROM pecas');security('S7',{nome:registro.nome,total:cont.n},'texto literal preservado; tabela existente',registro.nome===literal&&cont.n===31);
 for(const [id,sql]of [['S8','UPDATE auditoria SET resumo=? WHERE id=(SELECT x.id FROM (SELECT MIN(id) id FROM auditoria) x)'],['S9','DELETE FROM auditoria LIMIT 1']]){let erro;try{await db.execute(sql,id==='S8'?['adulterado']:[])}catch(e){erro=e}security(id,{codigo:erro?.code,sqlState:erro?.sqlState},'SQLSTATE 45000',erro?.sqlState==='45000')}
 result.sucesso=true;console.log(JSON.stringify({rodadas:result.concorrencia.length,requisicoes:result.concorrencia.reduce((s,x)=>s+x.n,0),seguranca:result.seguranca.length,sucesso:true}));
 }catch(e){result.sucesso=false;result.erro=e.stack;process.exitCode=1;console.error(e)}finally{
 fs.writeFileSync(path.join(output,'experimento-parecer.json'),JSON.stringify(result,null,2));
 const rows=['cenario;rodada;saldo_inicial;requisicoes;quantidade_por_saida;codigos_http;saldo_final;movimentacoes;auditorias;lote_ms;passou',...result.concorrencia.map(x=>[x.id,x.rodada,x.saldo,x.n,x.q,x.codigos.join(','),x.saldoFinal,x.movimentacoes,x.auditorias,x.loteMs,x.passou].join(';'))];fs.writeFileSync(path.join(output,'concorrencia.csv'),'\ufeff'+rows.join('\n'));
 await new Promise(r=>server?server.close(r):r());await pool.end();await db?.end();
 }
})();

