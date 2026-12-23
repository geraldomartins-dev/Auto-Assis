(function (root) {
  'use strict';
  const acoes = { CRIAR: 'Cadastro realizado', EDITAR: 'Cadastro atualizado', EXCLUIR: 'Cadastro excluído', MOVIMENTAR: 'Movimentação de estoque', STATUS: 'Situação atualizada', ARQUIVAR: 'Atendimento arquivado', CONFIGURAR: 'Dados da oficina atualizados', AJUSTAR: 'Estoque ajustado', REVISAR: 'Orçamento em revisão' };
  const modulos = { estoque: 'Estoque', peca: 'Peças', equipe: 'Equipe', servico: 'Atendimentos', oficina: 'Oficina' };
  const perfis = { gerente: 'Gerente', mecanico: 'Mecânico', cliente: 'Cliente' };
  // Lista explícita: códigos internos, senhas e hashes não pertencem à consulta operacional.
  const campos = {
    nome: 'Nome', descricao: 'Descrição', categoria: 'Categoria', localizacao: 'Localização na oficina',
    quantidade: 'Quantidade em estoque', min: 'Estoque mínimo', preco: 'Preço unitário',
    quantidadeMovimentada: 'Quantidade movimentada', tipo: 'Tipo', data: 'Data da movimentação',
    obs: 'Observações', motivo: 'Motivo do ajuste', diferenca: 'Variação do estoque',
    status: 'Situação do atendimento', responsavel: 'Responsável técnico', dataInicio: 'Data de início', arquivado: 'Arquivado', osNumero: 'Ordem de serviço',
    orcamentoVersao: 'Versão do orçamento', custoSugerido: 'Valor do orçamento',
    nomeCliente: 'Cliente', emailCliente: 'E-mail do cliente', telefone: 'Telefone',
    veiculo: 'Veículo', ano: 'Ano do veículo', placa: 'Placa', problema: 'Problema relatado',
    urgencia: 'Urgência', email: 'E-mail', senhaAlterada: 'Senha alterada',
    nomeFantasia: 'Nome da oficina', razaoSocial: 'Razão social', cnpj: 'CNPJ', documento: 'Documento da oficina', endereco: 'Endereço'
  };
  function formatar(chave, valor, entidade) {
    if (valor == null || valor === '') return 'Não informado';
    if (['arquivado', 'senhaAlterada'].includes(chave)) return valor === true || valor === 1 || valor === '1' ? 'Sim' : 'Não';
    if (chave === 'tipo') return perfis[valor] || String(valor);
    if (['preco', 'custoSugerido'].includes(chave) && Number.isFinite(Number(valor))) return Number(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    if (['data', 'dataInicio'].includes(chave) && /^\d{4}-\d{2}-\d{2}/.test(String(valor))) return String(valor).slice(0, 10).split('-').reverse().join('/');
    if (['quantidade', 'min', 'quantidadeMovimentada', 'diferenca'].includes(chave) && Number.isFinite(Number(valor))) return `${Number(valor).toLocaleString('pt-BR')} ${Math.abs(Number(valor)) === 1 ? 'unidade' : 'unidades'}`;
    return String(valor);
  }
  function comparar(registro) {
    const antes = registro.dadosAntes || {};
    const depois = registro.dadosDepois || {};
    return Object.entries(campos).filter(([chave]) => Object.hasOwn(antes, chave) || Object.hasOwn(depois, chave)).map(([chave, rotulo]) => {
      if (chave === 'tipo' && registro.entidade === 'equipe') rotulo = 'Perfil de acesso';
      if (chave === 'nome' && ['peca', 'estoque'].includes(registro.entidade)) rotulo = 'Peça';
      const anterior = !registro.dadosAntes ? 'Não se aplica' : !Object.hasOwn(antes, chave) ? 'Não registrado' : formatar(chave, antes[chave], registro.entidade);
      const posterior = !registro.dadosDepois ? 'Não se aplica' : !Object.hasOwn(depois, chave) ? 'Não registrado' : formatar(chave, depois[chave], registro.entidade);
      return { rotulo, anterior, posterior, alterado: Object.hasOwn(antes, chave) && Object.hasOwn(depois, chave) && anterior !== posterior };
    });
  }
  root.auditoriaApresentacao = { acoes, modulos, perfis, comparar };
  if (typeof module !== 'undefined') module.exports = root.auditoriaApresentacao;
})(typeof window === 'undefined' ? globalThis : window);
