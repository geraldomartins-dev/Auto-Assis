(function (root) {
  'use strict';
  function celula(valor) {
    let texto = String(valor ?? '');
    if (/^[\s\u0000-\u001f]*[=+\-@]/u.test(texto)) texto = "'" + texto.trimStart();
    return '"' + texto.replaceAll('"', '""') + '"';
  }
  function gerarCsv(tipo, registros) {
    const financeiro = tipo === 'faturamento';
    const linhas = [financeiro ? ['Ordem de serviço', 'Data de abertura', 'Valor dos serviços concluídos (R$)']
      : ['ID', 'Data', 'Tipo', 'Peça', 'Quantidade', 'Motivo']];
    for (const r of registros) {
      linhas.push(financeiro
        ? [r.osNumero, String(r.dataCriacao || '').slice(0, 10), Number(r.valor || 0).toFixed(2).replace('.', ',')]
        : [r.id, String(r.data || '').slice(0, 10), r.tipo, r.nome_peca, r.quantidade, r.obs]);
    }
    return '\uFEFF' + linhas.map(linha => linha.map(celula).join(';')).join('\r\n') + '\r\n';
  }
  root.autoassisCsv = { gerarCsv };
  if (typeof module !== 'undefined') module.exports = { gerarCsv };
})(typeof window === 'undefined' ? globalThis : window);
