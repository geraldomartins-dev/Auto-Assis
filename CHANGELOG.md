## Revisão de conformidade - 17/11/2026

- Revisão feita diretamente em Documents/projeto oficina, usando a documentação final como referência.
- Contrato e envio de orçamento exclusivos do gerente; decisão do cliente vinculada ao hash e à versão exibida.
- Movimentação com motivo obrigatório, CSV operacional/financeiro, auditoria imutável e backup com gatilhos.
- Orçamentos legados incompletos aguardam revisão antes de oferecer decisão ao cliente.
- Documentos legais, e-mail lembrado na sessão da aba e hash completo no PDF.
- Excel, edição e ajuste de estoque e proteção por ID da versão 1.6 preservados.
- 112 testes de regressão, 17 cenários de homologação e 106 verificações reais aprovados.

# Histórico de versões

## 1.6.0 - 2026-10-21

- mecânico edita os dados cadastrais das peças e confere a quantidade em uma ação própria;
- ajuste registra motivo, diferença, autoria e movimentação; alterações simultâneas exigem nova conferência;
- vínculo dos atendimentos por ID corrige acesso indevido por coincidência de e-mail;
- gerente pode devolver orçamento legado incompleto à análise para propor uma nova versão;
- alterações de peças, equipe, configuração e decisões são confirmadas junto com a auditoria;
- telas de estoque, atendimento, auditoria e relatórios simplificadas; preço continua exclusivo do gerente;
- relatório identifica corretamente o valor de serviços concluídos, sem tratá-lo como pagamento recebido;
- login leve com SVG local, sem Three.js/CDN e sem gravações legadas de dados pessoais;
- dependências corrigidas e testes reais de API, concorrência, rollback e navegador reproduzíveis.

## 1.4.0 - 2026-08-12

- mecânico pode cadastrar peças, mas não definir preço, editar ou excluir cadastros;
- cadastro feito pelo mecânico registra sua autoria na auditoria operacional;
- portal do cliente mostra somente o histórico do próprio atendimento, sem IP, e-mails ou nomes internos;
- mudanças de status de gerente, mecânico e cliente passam a alimentar a trilha do atendimento;
- telas operacionais ficaram mais enxutas, removendo códigos e metadados decorativos repetidos.

## 1.3.0 - 2026-08-08

- mecânico autorizado a alterar quantidades somente por movimentações transacionais;
- trilha de auditoria persistente para estoque, peças, equipe e configuração da oficina;
- auditoria guarda autor, perfil, data, IP, requisição e valores anteriores/posteriores, sem senhas ou tokens;
- nova tela de auditoria exclusiva do gerente, com filtros e paginação;
- proteção contra saída acidental de formulários com alterações não salvas;
- migração versionada e backup automático para a nova tabela `auditoria`.

## 1.2.0 - 2026-08-08

### Produto

- temas claro e escuro persistentes em toda a plataforma;
- contraste revisado nos dois temas, incluindo campos, placeholders, estados e textos auxiliares;
- rolagem vertical corrigida nas telas longas do portal do cliente;
- identidade visual industrial e responsiva;
- gestão de equipe com cadastro, edição, alteração de função e exclusão;
- perfis Gerente e Mecânico com menus e permissões próprios;
- Consultas rápidas operacionais disponíveis ao mecânico, sem informações financeiras ou pessoais desnecessárias;
- cadastro da identidade documental da oficina dentro do sistema.

### Ordens de serviço

- criação presencial transacional, sem registros incompletos;
- transições aprovado → em andamento → concluído sem reenvio indevido de custo ou número da OS;
- máquina de estados estrita, sem atalhos nem reabertura de atendimentos concluídos ou rejeitados;
- número de OS único gerado pelo servidor;
- orçamento versionado e identificado por SHA-256;
- decisão do cliente registrada com data, usuário e origem;
- contrato com dados da oficina, responsável, orçamento, decisão e assinaturas;
- contrato/PDF disponível ao mecânico por uma rota dedicada para OS versionada;
- emissão bloqueada enquanto a oficina não completar seus dados documentais.

### Segurança e operação

- e-mail de recuperação redesenhado, com botão de ação, link alternativo, validade e avisos de segurança;
- sessões revogadas após troca de senha, perfil ou exclusão;
- custos e preços ocultos das listas do mecânico, com acesso pontual apenas ao contrato solicitado;
- dados pessoais e financeiros removidos do `localStorage`;
- limite de login separado por IP e conta, limpo após sucesso;
- CSV protegido contra fórmulas e campos malformados;
- backup automático antes da migração versionada;
- arquivos privados bloqueados pelo servidor web.

### Validação

- 74 testes automatizados aprovados;
- 17 páginas com scripts inline validados;
- 0 vulnerabilidades conhecidas no `npm audit --omit=dev` em 2026-08-08.
