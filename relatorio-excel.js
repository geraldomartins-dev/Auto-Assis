(function (root) {
  'use strict';
  const dataExibida = valor => String(valor || '').slice(0, 10).split('-').reverse().join('/');
  const tipoExibido = valor => String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() === 'entrada' ? 'Entrada' : 'Saída';
  async function gerarRelatorioMovimentacoes(movimentacoes, inicio, fim, emissor, Excel = root.ExcelJS) {
    const workbook = new Excel.Workbook();
    workbook.creator = 'Auto+Assis'; workbook.created = new Date();
    const sheet = workbook.addWorksheet('Movimentações', {
      views: [{ state: 'frozen', ySplit: 10, showGridLines: false }],
      pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.25, right: 0.25, top: 0.4, bottom: 0.4, header: 0.15, footer: 0.15 } }
    });
    sheet.columns = [{ width: 16 }, { width: 16 }, { width: 38 }, { width: 16 }, { width: 62 }, { width: 20 }];
    const escuro = 'FF182D35', destaque = 'FFE76B2E', cinza = 'FF52636B';
    function faixa(linha, inicioCol, fimCol, texto, tamanho, cor, fundo) {
      sheet.mergeCells(linha, inicioCol, linha, fimCol);
      const cell = sheet.getCell(linha, inicioCol); cell.value = texto;
      cell.font = { name: 'Calibri', size: tamanho, bold: true, color: { argb: cor } };
      cell.alignment = { vertical: 'middle', indent: 1, wrapText: true };
      if (fundo) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fundo } };
    }
    faixa(1, 1, 6, 'AUTO+ASSIS', 20, 'FFFFFFFF', escuro); sheet.getRow(1).height = 38;
    faixa(2, 1, 6, 'Relatório de movimentações de estoque', 16, escuro); sheet.getRow(2).height = 30;
    faixa(3, 1, 6, `Período: ${dataExibida(inicio)} a ${dataExibida(fim)}`, 11, cinza); sheet.getRow(3).height = 24;
    faixa(4, 1, 6, `Emitido em ${new Date().toLocaleString('pt-BR')} · Responsável: ${String(emissor || 'Gerente')}`, 10, cinza); sheet.getRow(4).height = 24;
    const linhas = [...movimentacoes].sort((a, b) => String(a.data).localeCompare(String(b.data)) || Number(a.id) - Number(b.id));
    const entradas = linhas.filter(m => tipoExibido(m.tipo) === 'Entrada').reduce((total, m) => total + Number(m.quantidade), 0);
    const saidas = linhas.filter(m => tipoExibido(m.tipo) === 'Saída').reduce((total, m) => total + Number(m.quantidade), 0);
    faixa(6, 1, 2, `LANÇAMENTOS: ${linhas.length.toLocaleString('pt-BR')}`, 12, escuro, 'FFF0F4F5');
    faixa(6, 3, 4, `ENTRADAS: ${entradas.toLocaleString('pt-BR')} un.`, 12, escuro, 'FFE8F3ED');
    faixa(6, 5, 6, `SAÍDAS: ${saidas.toLocaleString('pt-BR')} un.`, 12, escuro, 'FFFFF0E6'); sheet.getRow(6).height = 34;
    faixa(8, 1, 6, 'Entradas e saídas registradas no período. Quantidades expressas em unidades.', 10, cinza); sheet.getRow(8).height = 24;
    const rows = linhas.map(m => {
      const dia = String(m.data || '').slice(0, 10);
      const data = /^\d{4}-\d{2}-\d{2}$/.test(dia) ? new Date(`${dia}T00:00:00Z`) : null;
      // Strings explícitas são células de texto, inclusive quando começam com =, +, - ou @.
      return [data, tipoExibido(m.tipo), String(m.nome_peca || m.pecaNome || 'Peça removida'), Number(m.quantidade), String(m.obs || 'Sem observações'), String(m.id ?? '')];
    });
    sheet.addTable({ name: 'MovimentacoesEstoque', ref: 'A10', headerRow: true, style: { theme: 'TableStyleMedium2', showRowStripes: true }, columns: ['Data', 'Movimentação', 'Peça', 'Quantidade (un.)', 'Observações', 'Nº do lançamento'].map(name => ({ name, filterButton: true })), rows });
    sheet.getRow(10).height = 30;
    sheet.getRow(10).eachCell(cell => {
      cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: escuro } };
      cell.alignment = { vertical: 'middle', wrapText: true };
      cell.border = { bottom: { style: 'medium', color: { argb: destaque } } };
    });
    rows.forEach((valores, i) => {
      const row = sheet.getRow(11 + i);
      row.height = Math.max(32, Math.ceil(String(valores[4]).length / 58) * 15 + 12, Math.ceil(String(valores[2]).length / 35) * 15 + 12);
      row.eachCell(cell => { cell.font = { name: 'Calibri', size: 11, color: { argb: escuro } }; cell.alignment = { vertical: 'middle', wrapText: true }; });
      row.getCell(1).numFmt = 'dd/mm/yyyy'; row.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
      row.getCell(4).numFmt = '#,##0'; row.getCell(4).alignment = { vertical: 'middle', horizontal: 'right' };
      row.getCell(2).font = { name: 'Calibri', size: 11, bold: true, color: { argb: valores[1] === 'Entrada' ? 'FF24754B' : 'FFA9471A' } };
    });
    sheet.pageSetup.printArea = `A1:F${Math.max(11, rows.length + 10)}`;
    sheet.pageSetup.printTitlesRow = '1:10';
    sheet.headerFooter.oddFooter = '&LAuto+Assis · Movimentações de estoque&R Página &P de &N';
    return workbook.xlsx.writeBuffer();
  }
  root.gerarRelatorioMovimentacoes = gerarRelatorioMovimentacoes;
  if (typeof module !== 'undefined') module.exports = { gerarRelatorioMovimentacoes };
})(typeof window === 'undefined' ? globalThis : window);
