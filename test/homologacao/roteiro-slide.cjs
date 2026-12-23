'use strict';

// Reprodução dos cinco passos do slide 12 em Chrome, com conta criada pela interface.
// Executado pela homologação exclusivamente na base autoassis_homologacao_*.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');

module.exports = ({ caso, contexto }) => {
  caso('Slide 12: cadastro, solicitação, orçamento, aprovação, saída de peças, PDF e auditoria pela interface', async () => {
    const { base, gerente, mecanico, senha, db, output } = contexto();
    const etapas = [];
    const erros = [];
    const contexts = [];
    const email = `cliente.slide.${Date.now()}@homologacao.local`;
    const veiculo = 'Honda Civic DEMO slide 12';
    await gerente('/api/configuracao-oficina', 'PUT', {
      nome: 'Oficina DEMO Defesa', documento: '12.345.678/0001-90', telefone: '(18) 3333-4444',
      email: 'oficina@homologacao.local', endereco: 'Rua dos Testes, 100 - Assis/SP'
    });
    const peca = (await gerente('/api/pecas', 'POST', {
      nome: 'Filtro DEMO slide 12', descricao: 'Peça para ensaio da defesa',
      categoria: 'Filtros', localizacao: 'Prateleira DEMO', quantidade: 5, min: 2, preco: 25
    }, 201)).data;
    const browser = await chromium.launch({
      executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
      args: ['--no-proxy-server']
    });
    let id, proposta, popup;
    async function pagina() {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, timezoneId: 'America/Sao_Paulo' });
      contexts.push(ctx);
      ctx.setDefaultTimeout(15000);
      const page = await ctx.newPage();
      page.on('pageerror', e => erros.push(e.message));
      page.on('dialog', dialog => dialog.accept());
      return page;
    }
    async function login(page, conta, destino) {
      await page.goto(base + '/login.html');
      await page.locator('#email').fill(conta);
      await page.locator('#password').fill(senha);
      await page.locator('#submitBtn').click();
      await page.waitForURL('**/' + destino);
    }
    async function registrar(numero, descricao, page) {
      etapas.push({ numero, descricao, resultado: 'PASSOU' });
      await page.screenshot({ path: path.join(output, `slide12-passo${numero}.png`), fullPage: true });
    }
    try {
      const c = await pagina(), g = await pagina(), m = await pagina();
      await c.goto(base + '/cadastro.html');
      await c.locator('#name').fill('Cliente DEMO Defesa');
      await c.locator('#email').fill(email);
      await c.locator('#password').fill(senha);
      await c.locator('#confirm').fill(senha);
      const cadastroResponse = c.waitForResponse(r => r.url().endsWith('/api/cadastro') && r.request().method() === 'POST');
      await c.locator('#submitBtn').click();
      assert.equal((await cadastroResponse).status(), 201);
      await c.waitForURL('**/login.html');
      await login(c, email, 'cliente.html');
      await c.goto(base + '/novasoli.html');
      await c.locator('#telefone').fill('(18) 99999-1234');
      await c.locator('#veiculo').fill(veiculo);
      await c.locator('#placa').fill('DEM1A23');
      await c.locator('#problema').fill('Revisão e troca de filtro - demonstração da defesa.');
      const pedidoResponse = c.waitForResponse(r => r.url().endsWith('/api/solicitacoes') && r.request().method() === 'POST');
      await c.locator('#btnSubmit').click();
      const pedido = await pedidoResponse;
      assert.equal(pedido.status(), 201);
      id = (await pedido.json()).id;
      assert.ok(id);
      await c.waitForURL('**/cliente.html');
      await c.locator('article').filter({ hasText: veiculo }).getByText('Pendente', { exact: true }).waitFor();
      await registrar(1, 'Cliente cadastrou conta e abriu solicitação pelo portal', c);

      await login(g, 'gerente@homologacao.local', 'dashboard.html');
      await g.goto(`${base}/gerenciar_solicitacao.html?id=${id}`);
      await g.getByRole('button', { name: 'Colocar em análise', exact: true }).click();
      await g.waitForURL('**/servicos.html');
      await g.goto(`${base}/gerenciar_solicitacao.html?id=${id}`);
      await g.getByRole('button', { name: 'Enviar orçamento', exact: true }).click();
      await g.locator('#valorOrcamento').fill('450.00');
      await g.getByRole('button', { name: 'Confirmar orçamento', exact: true }).click();
      await g.waitForURL('**/servicos.html');
      proposta = (await gerente('/api/solicitacoes')).data.find(s => s.id === id);
      assert.equal(proposta.status, 'Aguardando Aprovação');
      assert.equal(Number(proposta.custoSugerido), 450);
      assert.equal(proposta.orcamentoVersao, 1);
      assert.match(proposta.orcamentoHash, /^[a-f0-9]{64}$/);
      assert.match(proposta.osNumero, /^OS-/);
      await registrar(2, 'Gerente analisou a solicitação e enviou orçamento de R$ 450 com OS, versão e hash', g);

      await c.reload();
      const card = c.locator('article').filter({ hasText: veiculo });
      await card.getByRole('button', { name: 'Aceitar', exact: true }).click();
      await card.getByText('Aprovado', { exact: true }).waitFor();
      const [[aprovacao]] = await db.execute('SELECT status,decisao,decisaoOrigem,decisaoUsuarioId FROM solicitacoes WHERE id=?', [id]);
      assert.equal(aprovacao.status, 'Aprovado');
      assert.equal(aprovacao.decisaoOrigem, 'cliente');
      assert.ok(aprovacao.decisaoUsuarioId);
      await registrar(3, 'Cliente aprovou a versão apresentada no portal, com autoria registrada', c);

      await login(m, 'mecanico@homologacao.local', 'dashboard.html');
      await m.goto(`${base}/gerenciar_solicitacao.html?id=${id}`);
      await m.getByRole('button', { name: 'Iniciar serviço', exact: true }).click();
      await m.waitForURL('**/servicos.html');
      await m.goto(base + '/estoque.html');
      await m.locator('#searchInput').fill('Filtro DEMO slide 12');
      assert.equal(/R\$/.test(await m.locator('main').innerText()), false);
      assert.ok((await mecanico('/api/pecas')).data.every(p => !('preco' in p)));
      await m.goto(base + '/novamovimentacao.html');
      await m.getByRole('button', { name: /Saída de material/ }).click();
      await m.locator('#pecaSelect').selectOption(String(peca.id));
      await m.locator('#quantidade').fill('1');
      await m.locator('#obs').fill('Aplicação na ' + proposta.osNumero + ' - DEMO slide 12');
      await m.getByRole('button', { name: 'Registrar movimentação', exact: true }).click();
      await m.waitForURL('**/movimentacao.html');
      assert.equal((await gerente('/api/pecas')).data.find(p => p.id === peca.id).quantidade, 4);
      await registrar(4, 'Mecânico iniciou a execução e registrou saída de uma peça: saldo 5 para 4, sem acesso aos preços', m);

      await g.goto(base + '/servicos.html');
      const popupPromise = g.waitForEvent('popup');
      await g.locator(`button[onclick="gerarPDF(${id})"]`).click();
      popup = await popupPromise;
      await popup.locator('.document').waitFor();
      const texto = await popup.locator('body').innerText();
      assert.ok(texto.includes(proposta.osNumero));
      assert.ok(texto.includes(proposta.orcamentoHash));
      assert.match(texto, /450,00/);
      assert.match(texto, /autoriza/i);
      assert.match(texto, /assinatura/i);
      await popup.getByRole('button', { name: 'Imprimir / salvar PDF', exact: true }).waitFor();
      await popup.pdf({ path: path.join(output, 'slide12-os-termo.pdf'), format: 'A4', printBackground: true });
      fs.writeFileSync(path.join(output, 'slide12-documento.txt'), texto);
      await popup.close();
      await g.goto(base + '/auditoria.html');
      await g.locator('#lista article').first().waitFor();
      await g.locator('#entidade').selectOption('estoque');
      await g.getByRole('button', { name: 'Aplicar filtros', exact: true }).click();
      await g.locator('#lista article').filter({ hasText: 'Filtro DEMO slide 12' }).first().waitFor();
      const [audits] = await db.execute("SELECT acao,usuarioTipo,entidadeId FROM auditoria WHERE (entidade='servico' AND entidadeId=?) OR (entidade='estoque' AND entidadeId=?)", [String(id), String(peca.id)]);
      assert.ok(audits.some(a => a.acao === 'STATUS' && a.usuarioTipo === 'gerente'));
      assert.ok(audits.some(a => a.acao === 'STATUS' && a.usuarioTipo === 'cliente'));
      assert.ok(audits.some(a => a.acao === 'MOVIMENTAR' && a.usuarioTipo === 'mecanico'));
      await registrar(5, 'Gerente gerou OS e termo em PDF e consultou a movimentação na auditoria', g);
      assert.deepEqual(erros, [], 'Erros JavaScript no fluxo do slide');
    } catch (e) {
      etapas.push({ resultado: 'FALHOU', erro: e.message });
      for (let i = 0; i < contexts.length; i++) {
        for (const p of contexts[i].pages()) if (!p.isClosed()) await p.screenshot({ path: path.join(output, `slide12-falha-${i}.png`), fullPage: true }).catch(() => {});
      }
      throw e;
    } finally {
      fs.writeFileSync(path.join(output, 'slide12-resultados.json'), JSON.stringify({
        executadoEm: new Date().toISOString(), base, id, osNumero: proposta?.osNumero, etapas, errosJavaScript: erros
      }, null, 2));
      await browser.close();
    }
  }, 150000);
};