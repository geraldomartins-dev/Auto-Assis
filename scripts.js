// -----------------------------------------------------------
// 1. BASE DE DADOS (Sincronização com MySQL)
// -----------------------------------------------------------

// Dados vindos da API permanecem apenas na memória desta página. Respostas de
// solicitações contêm PII e valores financeiros; o estoque também pode conter
// preços. Nenhuma dessas respostas deve sobreviver ao fechamento da aba.
let estoqueEmMemoria = Object.create(null);

function removerCachesPersistentesLegados() {
    try {
        [
            'estoque',
            'solicitacoes',
            'autoassis:cache:estoque',
            'autoassis:cache:solicitacoes'
        ].forEach((chave) => localStorage.removeItem(chave));
    } catch (erro) {
        console.warn('Não foi possível remover caches locais legados.');
    }
}

removerCachesPersistentesLegados();

function normalizarId(valor) {
    const id = Number(valor);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function normalizarNumero(valor, padrao = 0) {
    const numero = Number(valor);
    return Number.isFinite(numero) ? numero : padrao;
}

function normalizarTexto(valor, padrao = '', limite = 160) {
    const texto = typeof valor === 'string' ? valor.trim() : '';
    return (texto || padrao).slice(0, limite);
}

function criarNo(tag, classe, texto) {
    const elemento = document.createElement(tag);
    if (classe) elemento.className = classe;
    if (texto !== undefined) elemento.textContent = texto;
    return elemento;
}

function podeGerenciarEstoque() {
    return Boolean(window.apiAuth?.can?.('inventory.write'));
}

function podeExcluirPecas() {
    return window.apiAuth?.getUsuario?.()?.tipo === 'gerente';
}

const getEstoque = () => estoqueEmMemoria;
const setEstoque = (dados) => {
    estoqueEmMemoria = dados && typeof dados === 'object' && !Array.isArray(dados)
        ? dados
        : Object.create(null);
};

// -- SINCRONIZAR ESTOQUE --
async function sincronizarEstoqueComBanco() {
    try {
        const resposta = await fetch('/api/pecas');
        if (!resposta.ok) throw new Error('Não foi possível carregar o estoque');
        const pecas = await resposta.json();
        if (!Array.isArray(pecas)) throw new Error('Resposta de estoque inválida');
        const estoqueAtualizado = Object.create(null);
        pecas.forEach(p => {
            const id = normalizarId(p?.id);
            if (id) estoqueAtualizado[id] = p;
        });
        setEstoque(estoqueAtualizado);
        if (typeof aplicarFiltrosEstoque === 'function') aplicarFiltrosEstoque();
        document.getElementById('estoqueSyncStatus')?.classList.remove('sync-error');
        const rotulo = document.getElementById('estoqueSyncLabel');
        if (rotulo) rotulo.textContent = 'Estoque sincronizado';
    } catch (e) {
        console.error('Erro ao sincronizar estoque:', e);
        document.getElementById('estoqueSyncStatus')?.classList.add('sync-error');
        const rotulo = document.getElementById('estoqueSyncLabel');
        if (rotulo) rotulo.textContent = 'Falha na sincronização';
        const container = document.getElementById('pecasContainer');
        if (container && !Object.keys(getEstoque()).length) {
            const aviso = criarNo('div', 'cards-loading', 'Não foi possível carregar o estoque.');
            aviso.setAttribute('role', 'alert');
            const tentarNovamente = criarNo('button', 'button-secondary', 'Tentar novamente');
            tentarNovamente.type = 'button';
            tentarNovamente.addEventListener('click', () => {
                container.replaceChildren(criarNo('div', 'cards-loading', 'Carregando estoque…'));
                sincronizarEstoqueComBanco();
            });
            aviso.appendChild(tentarNovamente);
            container.replaceChildren(aviso);
        }
        window.productUI?.notify?.('Falha ao atualizar o estoque. Tente novamente.', 'error');
    }
}

// -- DELETAR PEÇA --
async function deletarPeca(id) {
    if (!podeExcluirPecas()) {
        window.productUI?.notify?.('A exclusão de peças é permitida ao gerente.', 'warning');
        return;
    }
    const pecaId = normalizarId(id);
    if (!pecaId) {
        (typeof mostrarToast === "function" ? mostrarToast : alert)("Identificador de peça inválido.");
        return;
    }
    if (!confirm("Deseja realmente excluir esta peça?")) return;
    try {
        const res = await fetch(`/api/pecas/${pecaId}`, { method: 'DELETE' });
        if (res.ok) {
            (typeof mostrarToast === "function" ? mostrarToast : alert)("Peça excluída!");
            sincronizarEstoqueComBanco();
        } else {
            const dados = await res.json().catch(() => ({}));
            window.productUI?.notify?.(dados.erro || 'Não foi possível excluir a peça.', 'error');
        }
    } catch (e) { (typeof mostrarToast === "function" ? mostrarToast : alert)("Erro ao deletar"); }
}

// -----------------------------------------------------------
// 2. RENDERIZAÇÃO DO ESTOQUE
// -----------------------------------------------------------

function aplicarFiltrosEstoque() {
    const estoque = getEstoque();
    const container = document.getElementById('pecasContainer');
    if (!container) return;

    const busca = document.getElementById('searchInput')?.value.toLowerCase() || '';
    const cat = document.getElementById('categoriaFilter')?.value || 'todas';

    let pecas = Object.values(estoque).filter(p => p && typeof p === 'object');

    if (busca) pecas = pecas.filter(p => normalizarTexto(p.nome).toLowerCase().includes(busca) || String(normalizarId(p.id) || '').includes(busca));
    if (cat !== 'todas') pecas = pecas.filter(p => normalizarTexto(p.categoria) === cat);

    container.replaceChildren();
    
    if (pecas.length === 0) {
        const vazio = criarNo('p', '', 'Nenhuma peça encontrada.');
        vazio.style.padding = '20px';
        vazio.style.color = '#888';
        container.appendChild(vazio);
        return;
    }

    pecas.forEach(p => {
        const id = normalizarId(p.id);
        const quantidade = Math.max(0, normalizarNumero(p.quantidade));
        const minimo = Math.max(0, normalizarNumero(p.min));
        const precoDisponivel = p.preco !== undefined && p.preco !== null && podeExcluirPecas();
        const preco = Math.max(0, normalizarNumero(p.preco));
        const isLow = quantidade <= minimo;
        const card = criarNo('div', 'card');
        card.style.borderLeft = `5px solid ${isLow ? 'var(--danger)' : 'var(--success)'}`;

        const titulo = criarNo('h3', '', `${normalizarTexto(p.nome, 'Peça sem nome')} `);
        const estoque = criarNo('p', 'inventory-balance', 'Disponível: ');
        const quantidadeNo = criarNo('b', '', String(quantidade));
        quantidadeNo.style.color = isLow ? 'var(--danger)' : 'var(--success)';
        estoque.append(quantidadeNo);
        const situacao = criarNo('span', `inventory-state ${isLow ? 'attention' : 'regular'}`, isLow ? 'Repor' : 'Regular');
        const resumo = criarNo('div', 'inventory-summary');
        resumo.append(estoque, situacao);

        const detalhes = criarNo('details', 'inventory-details');
        const abrirDetalhes = criarNo('summary', '', 'Ver detalhes');
        const listaDetalhes = criarNo('dl', '');
        const adicionarDetalhe = (rotulo, valor) => {
            const linha = criarNo('div', '');
            linha.append(criarNo('dt', '', rotulo), criarNo('dd', '', valor));
            listaDetalhes.appendChild(linha);
        };
        adicionarDetalhe('Código', `#${id || '—'}`);
        adicionarDetalhe('Categoria', normalizarTexto(p.categoria, 'Sem categoria'));
        adicionarDetalhe('Estoque mínimo', String(minimo));
        if (normalizarTexto(p.localizacao)) adicionarDetalhe('Localização', normalizarTexto(p.localizacao));
        const valor = precoDisponivel
            ? preco.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
            : null;
        if (valor) adicionarDetalhe('Preço', valor);
        if (normalizarTexto(p.descricao)) adicionarDetalhe('Descrição', normalizarTexto(p.descricao, '', 500));
        detalhes.append(abrirDetalhes, listaDetalhes);

        const conteudo = [titulo, resumo];

        if (podeGerenciarEstoque()) {
            const acoes = criarNo('div', 'inventory-card-actions');
            const editar = criarNo('button', '', 'Editar peça');
            editar.type = 'button';
            editar.setAttribute('aria-label', `Editar peça ${normalizarTexto(p.nome, 'sem nome')}`);
            const ajustar = criarNo('button', 'button-secondary', 'Ajustar quantidade');
            ajustar.type = 'button';
            ajustar.setAttribute('aria-label', `Ajustar quantidade de ${normalizarTexto(p.nome, 'peça sem nome')}`);

            if (id) {
                editar.addEventListener('click', () => prepararEdicao(id));
                ajustar.addEventListener('click', () => abrirAjusteQuantidade(id, ajustar));
            } else {
                editar.disabled = true;
                ajustar.disabled = true;
            }
            acoes.append(editar, ajustar);
            conteudo.push(acoes);
            if (podeExcluirPecas() && p.podeExcluir !== false) {
                const excluir = criarNo('button', 'inventory-delete', 'Excluir peça');
                excluir.type = 'button';
                excluir.setAttribute('aria-label', `Excluir peça ${normalizarTexto(p.nome, 'sem nome')}`);
                excluir.disabled = !id;
                excluir.addEventListener('click', () => deletarPeca(id));
                detalhes.appendChild(excluir);
            }
        }

        conteudo.push(detalhes);

        card.append(...conteudo);
        container.appendChild(card);
    });
}

// Função para levar o ID para a página de edição
window.prepararEdicao = function(id) {
    if (!podeGerenciarEstoque()) {
        window.productUI?.notify?.('Seu perfil não pode editar peças.', 'warning');
        return;
    }
    const pecaId = normalizarId(id);
    if (!pecaId) return;
    window.location.href = `criarpeca.html?id=${pecaId}`;
};

let ajusteAtual = null;
let ajusteDisparador = null;
let ajusteEmAndamento = false;

function abrirAjusteQuantidade(id, disparador) {
    if (!window.apiAuth?.can?.('inventory.quantity')) return;
    const peca = getEstoque()[normalizarId(id)];
    const dialog = document.getElementById('ajusteQuantidadeDialog');
    if (!peca || !dialog) return;
    ajusteAtual = { id: Number(peca.id), quantidade: Number(peca.quantidade) };
    ajusteDisparador = disparador || null;
    document.getElementById('ajusteQuantidadeForm').reset();
    document.getElementById('ajustePecaNome').textContent = peca.nome;
    document.getElementById('ajusteSaldoAtual').textContent = String(ajusteAtual.quantidade);
    document.getElementById('novaQuantidade').value = ajusteAtual.quantidade;
    document.getElementById('ajusteStatus').textContent = '';
    document.getElementById('salvarAjuste').disabled = false;
    document.getElementById('salvarAjuste').textContent = 'Salvar quantidade';
    atualizarResumoAjuste();
    dialog.showModal();
    document.getElementById('novaQuantidade').focus();
    document.getElementById('novaQuantidade').select();
}

function atualizarResumoAjuste() {
    if (!ajusteAtual) return;
    const input = document.getElementById('novaQuantidade');
    const valor = input.value === '' ? NaN : Number(input.value);
    const diferenca = valor - ajusteAtual.quantidade;
    document.getElementById('ajusteDiferenca').textContent = !Number.isSafeInteger(valor) || valor < 0
        ? 'Informe uma quantidade inteira a partir de zero.'
        : diferenca === 0 ? 'O saldo permanece igual.'
        : `${diferenca > 0 ? 'Entrada' : 'Saída'} de ${Math.abs(diferenca)} unidade(s).`;
}

function fecharAjusteQuantidade() {
    if (ajusteEmAndamento) return;
    document.getElementById('ajusteQuantidadeDialog')?.close();
    document.getElementById('ajusteQuantidadeForm')?.reset();
    ajusteAtual = null;
    ajusteDisparador?.focus();
}

async function salvarAjusteQuantidade(event) {
    event.preventDefault();
    if (!ajusteAtual || ajusteEmAndamento) return;
    const input = document.getElementById('novaQuantidade');
    const quantidade = input.value === '' ? NaN : Number(input.value);
    const motivo = document.getElementById('motivoAjuste').value.trim();
    const status = document.getElementById('ajusteStatus');
    if (!Number.isSafeInteger(quantidade) || quantidade < 0 || quantidade > 2147483647) {
        status.textContent = 'Informe uma quantidade inteira entre 0 e 2147483647.';
        input.focus();
        return;
    }
    if (motivo.length < 3 || motivo.length > 250) {
        status.textContent = 'Informe o motivo do ajuste com pelo menos 3 caracteres.';
        document.getElementById('motivoAjuste').focus();
        return;
    }
    const salvar = document.getElementById('salvarAjuste');
    ajusteEmAndamento = true;
    document.getElementById('cancelarAjuste').disabled = true;
    salvar.disabled = true;
    salvar.textContent = 'Salvando…';
    status.textContent = '';
    try {
        const resposta = await fetch(`/api/pecas/${ajusteAtual.id}/quantidade`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ quantidade, quantidadeAnterior: ajusteAtual.quantidade, motivo })
        });
        const dados = await resposta.json().catch(() => ({}));
        if (!resposta.ok) {
            if (resposta.status === 409) {
                await sincronizarEstoqueComBanco();
                const atualizada = getEstoque()[ajusteAtual.id];
                if (atualizada) {
                    ajusteAtual.quantidade = Number(atualizada.quantidade);
                    document.getElementById('ajusteSaldoAtual').textContent = String(ajusteAtual.quantidade);
                    atualizarResumoAjuste();
                }
                throw new Error('O saldo mudou enquanto você editava. Confira o saldo atual e tente novamente.');
            }
            throw new Error(dados.erro || 'Não foi possível ajustar a quantidade.');
        }
        ajusteEmAndamento = false;
        fecharAjusteQuantidade();
        await sincronizarEstoqueComBanco();
        window.productUI?.notify?.(dados.alterado === false ? 'A quantidade já estava atualizada.' : 'Quantidade atualizada.', 'success');
    } catch (erro) {
        status.textContent = erro.message || 'Não foi possível conectar ao servidor.';
    } finally {
        ajusteEmAndamento = false;
        document.getElementById('cancelarAjuste').disabled = false;
        salvar.disabled = false;
        salvar.textContent = 'Salvar quantidade';
    }
}

// -----------------------------------------------------------
// 3. INICIALIZAÇÃO
// -----------------------------------------------------------

window.onload = async function() {
    await sincronizarEstoqueComBanco();

    document.getElementById('novaQuantidade')?.addEventListener('input', atualizarResumoAjuste);
    document.getElementById('ajusteQuantidadeForm')?.addEventListener('submit', salvarAjusteQuantidade);
    document.getElementById('cancelarAjuste')?.addEventListener('click', fecharAjusteQuantidade);
    document.getElementById('ajusteQuantidadeDialog')?.addEventListener('cancel', (event) => {
        if (ajusteEmAndamento) event.preventDefault();
        else fecharAjusteQuantidade();
    });
    const ajusteId = normalizarId(new URLSearchParams(window.location.search).get('ajustar'));
    if (ajusteId) abrirAjusteQuantidade(ajusteId);
    
    // Configura busca em tempo real
    document.getElementById('searchInput')?.addEventListener('input', aplicarFiltrosEstoque);
    document.getElementById('categoriaFilter')?.addEventListener('change', aplicarFiltrosEstoque);

    // Exporta funções para o escopo global
    window.sincronizarEstoqueComBanco = sincronizarEstoqueComBanco;
    window.deletarPeca = deletarPeca;
    window.aplicarFiltrosEstoque = aplicarFiltrosEstoque;
};
