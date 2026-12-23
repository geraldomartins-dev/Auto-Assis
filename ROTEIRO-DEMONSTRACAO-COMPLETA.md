# Roteiro de demonstração completa — Auto+Assis

Projeto: C:\Users\Gege\Documents\projeto oficina  
Referência: documentação final 1001754 (4).PDF, RF01–RF16 e RNF01–RNF04.  
Roteiro preparado em 17/11/2026 com base nas telas desta pasta e no relatório de homologação.  
Duração sugerida: 30–40 minutos para o roteiro completo. Ensaie uma vez antes da apresentação.

## 1. Preparação antes da apresentação

- Use dados fictícios identificados como DEMO. Separe as contas de gerente, mecânico e dois clientes. Não exponha senhas, .env, backups ou dados pessoais reais no projetor.
- Inicie o MySQL no XAMPP. No PowerShell, entre na pasta oficial e inicie a aplicação:

```powershell
Set-Location -LiteralPath 'C:\Users\Gege\Documents\projeto oficina'
npm start
```

- Acesse http://localhost:3000 pelo navegador; não abra os arquivos HTML diretamente pelo Explorer.
- Use abas independentes abertas do zero para cada perfil, faça login em cada uma e identifique-as. A sessão desta versão pertence à aba. Uma aba duplicada pode copiar a sessão inicial; confira o usuário antes de apresentar.
- Permita pop-ups de localhost para gerar o contrato e escolha “Salvar como PDF” na impressão.
- Confira os dados completos da oficina em Acessos → Identidade da oficina. Use informações autorizadas e consistentes: nome, documento, telefone, e-mail e endereço.
- Para recuperar senha ao vivo, use uma conta de demonstração com e-mail que você realmente consiga acessar. Há parâmetros SMTP preenchidos, mas isso não comprova que o provedor entregará a mensagem: ensaie o recebimento antes.

**Atualização conferida em 30/11/2026:** a migração da instalação normal foi aplicada com backup prévio. Os gatilhos `auditoria_impedir_update` e `auditoria_impedir_delete` estão presentes em `autoassis_novo`. Tentativas de UPDATE e DELETE foram bloqueadas usando registros sintéticos dentro de transações desfeitas; os dados anteriores foram conferidos e preservados.

A execução repetida de `npm run migrate` confirmou que não há migrações pendentes. Não é necessário executar a migração durante a apresentação. Para mostrar a evidência técnica, use `RELATORIO-TESTES-DEFESA-20261130.txt` e `output/validacao-pos-migracao-20261130/validacao-banco-real.json`. Não tente adulterar registros reais durante a demonstração.

## 2. Abertura e autenticação — RF01, RF04, RF16

**Fala:** “Vou acompanhar um atendimento do começo ao fim, alternando entre cliente, mecânico e gerente. Cada perfil tem acesso às funções previstas na documentação.”

1. Mostre a tela de login e os links de cadastro, recuperação, Termos de Uso e Política de Privacidade.
2. Abra os dois documentos legais e volte ao cadastro.
3. Cadastre Cliente DEMO A, com e-mail exclusivo e senha forte: pelo menos 10 caracteres, maiúscula, minúscula, número e símbolo. Não projete a senha.
4. Entre como cliente e mostre “Meus atendimentos”. Entre como mecânico e gerente nas outras abas para mostrar os destinos por perfil.
5. Se quiser demonstrar erro de login, faça apenas uma tentativa incorreta. O bloqueio por repetição fica para as evidências técnicas, evitando bloquear o apresentador.

**Resultado esperado:** cadastro confirmado, autenticação funcionando e navegação própria de cada perfil.

## 3. Gerente: equipe e identidade da oficina — RF03, RF11

1. Em Acessos, abra “Equipe e permissões”. Mostre a busca e a atualização da lista.
2. Cadastre um membro temporário, com nome DEMO Mecânico, e-mail exclusivo, perfil Mecânico — operação e senha forte.
3. Edite o nome e salve. Reserve a mudança de perfil e exclusão para o final.
4. Abra “Identidade da oficina”, confira os campos e o estado “Cadastro documental completo”. Salve se precisar corrigir os dados.

**Fala:** “O gerente administra a equipe e os dados que identificam a oficina nos documentos.”

**Resultado esperado:** membro cadastrado e editável; identidade documental completa. Nunca remova ou rebaixe o gerente que conduz a apresentação.

## 4. Estoque: cadastro, consulta, edição e exclusão — RF05, RF06, RF13

1. Como gerente, abra Estoque → “+ Nova peça”.
2. Cadastre “Filtro de óleo DEMO”, categoria Filtros, descrição técnica, endereço físico “Prateleira A1”, quantidade inicial 5, estoque mínimo 6 e preço unitário R$ 25,00.
3. Busque pelo nome, filtre a categoria, abra “Ver detalhes” e mostre o alerta de estoque baixo.
4. Edite a descrição e, como gerente, o preço. Salve e reabra para comprovar a persistência.
5. Na aba do mecânico, abra a mesma peça: mostre os dados operacionais e a ausência dos valores financeiros.
6. Como mecânico, cadastre uma segunda peça DEMO, sem preço, e edite seus metadados operacionais.
7. Para demonstrar exclusão, o gerente deve cadastrar uma terceira peça descartável, com quantidade zero e sem movimentações, e excluí-la. Não utilize o filtro principal nesta etapa: ele terá histórico.

**Resultado esperado:** catálogo pesquisável; alterações persistidas; preço restrito ao gerente; exclusão respeitando as regras do estoque.

## 5. Movimentações e ajuste de saldo — RF07, RF14

Use o filtro principal, inicialmente com 5 unidades:

| Ação | Quantidade/motivo | Saldo esperado |
| --- | --- | --- |
| Entrada | 3 / Compra DEMO para reposição | 8 |
| Saída | 2 / Consumo DEMO na oficina | 6 |
| Ajustar quantidade | Nova quantidade 5 / Conferência física DEMO | 5 |

1. Registre entrada e saída com “Registrar movimentação”.
2. Use “Ajustar quantidade” na peça para a conferência física. O ajuste tem justificativa e histórico próprios.
3. Tente registrar uma saída de 99 unidades: deve ser recusada sem mudar o saldo.
4. Tente enviar uma movimentação sem motivo: deve ser recusada.
5. Abra o histórico de movimentações e confira os registros válidos, o responsável e os saldos. Consulte também o dashboard e as consultas rápidas após atualizar.

**Fala:** “O saldo muda por operações justificadas. O sistema impede uma saída acima do disponível e registra as alterações.”

## 6. Cliente: solicitação remota e privacidade — RF04, RF08

1. Na aba do Cliente DEMO A, clique em “Novo atendimento”.
2. Preencha nome, telefone fictício em formato válido, marca/modelo “Honda Civic DEMO”, ano 2020, placa ABC1D23, relato “Ruído ao frear — demonstração” e urgência média.
3. Clique em “Registrar solicitação”. Anote o protocolo SOL e acompanhe o estado Pendente em “Meus atendimentos”.
4. Entre como Cliente DEMO B em outra aba independente: o atendimento de A não deve aparecer.
5. Volte ao cliente A e confira que o pedido continua disponível.

**Fala:** “Cada cliente acompanha os próprios atendimentos. A identificação da conta controla esse vínculo.”

## 7. Mecânico: análise operacional — RF05, RF09, RF13

1. Abra Serviços na aba do mecânico, localize o protocolo e clique em “Gerenciar”.
2. Confira veículo e relato; clique em “Colocar em análise”.
3. Mostre que emitir orçamento financeiro é função do gerente.
4. Mostre Estoque, Movimentações e Consultas rápidas, com informações operacionais. Compare o dashboard com a visão do gerente: o mecânico não deve receber valores financeiros.

**Resultado esperado:** atendimento Em Análise, com andamento visível ao cliente após atualizar.

## 8. Gerente e cliente: orçamento e autorização — RF09, RF10

1. No gerente, abra o mesmo atendimento → “Gerenciar” → “Enviar orçamento”.
2. Informe R$ 450,00 em “Valor do orçamento (R$)” e clique em “Confirmar orçamento”.
3. Confirme o estado Aguardando Aprovação e anote o número de OS atribuído pelo servidor.
4. Atualize a aba do cliente A. Mostre a proposta, o valor e a versão apresentada.
5. Clique em “Aceitar” e confirme o estado Aprovado.
6. Atualize a visão da equipe para mostrar a mesma decisão.

**Fala:** “A decisão pertence ao cliente e é vinculada à versão e ao hash do orçamento. A equipe só inicia o trabalho após a autorização.”

Não tente pular etapas para o caso principal. A rejeição de versões divergentes e de transições inválidas é comprovada nos testes técnicos.

## 9. Mecânico: execução e conclusão — RF07, RF09

1. No atendimento aprovado, clique em “Iniciar serviço”: o estado deve mudar para Em Andamento.
2. Registre uma saída de 1 filtro, com motivo “Consumo na OS [número] — DEMO”. O saldo do exemplo passa de 5 para 4.
3. Consulte o estoque e o histórico para conferir a saída.
4. Volte ao atendimento e clique em “Finalizar serviço”: o estado deve mudar para Concluído.

**Resultado esperado:** equipe e cliente veem a conclusão; o consumo aparece no histórico do estoque.

A movimentação desta demonstração é registrada explicitamente. Não apresente o vínculo escrito no motivo como baixa automática de peças pela OS.

## 10. Cliente: histórico e avaliação — RF14, RF15

1. No cliente A, atualize “Meus atendimentos” e abra “Histórico”.
2. Localize a OS concluída e abra “Histórico do atendimento”. Mostre os eventos disponíveis ao cliente.
3. Selecione 5 estrelas, escreva “Atendimento DEMO concluído e acompanhado pelo portal” e clique em “Enviar avaliação”.
4. Atualize a página: a nota e o comentário devem permanecer, sem permitir uma segunda avaliação do mesmo atendimento.

**Fala:** “O cliente consulta o histórico e avalia somente depois da conclusão. Detalhes internos de auditoria ficam com a gestão.”

## 11. Gerente: OS presencial, recusa e arquivamento — RF09, RF10

### Atendimento presencial

1. Em Serviços, clique em “+ Nova OS presencial”.
2. No campo “Conta no portal”, selecione explicitamente Cliente DEMO A após conferir sua identidade. Preencha os demais dados obrigatórios e o mecânico responsável.
3. Emita a OS com estado inicial Em Análise e confira o número atribuído pelo servidor.
4. Atualize o portal do cliente A: o novo atendimento deve aparecer.

**Explique:** preencher apenas um e-mail coincidente não concede acesso. A escolha da conta é explícita; “Sem vínculo com portal” atende uma abertura sem conta associada.

### Recusa do orçamento

1. Use essa segunda OS para enviar um orçamento de R$ 200,00.
2. No portal do cliente A, clique em “Recusar”.
3. Atualize a equipe: a recusa deve aparecer e o serviço não deve oferecer início de execução.

### Rejeição e arquivamento

1. Se precisar demonstrar a rejeição pela oficina, abra um terceiro pedido DEMO separado e, como gerente, use “Rejeitar solicitação” antes de executar o serviço.
2. Como gerente, arquive o atendimento principal concluído com “Arquivar”.
3. Mostre que ele sai da fila padrão da oficina e continua no histórico do cliente e nos relatórios aplicáveis.

Não use a OS principal concluída para mostrar novas etapas ou novo orçamento. Revisão de orçamento legado é uma regularização específica para registros antigos incompletos, não um retorno geral de qualquer OS.

## 12. Gerente: contrato/PDF e relatórios — RF11, RF12

### Documento

1. Antes de arquivar, ou localizando o atendimento entre os arquivados quando disponível, use “Gerar contrato” na OS principal com orçamento aprovado.
2. Mostre a identidade completa da oficina, cliente, veículo, OS, valor, versão do orçamento e SHA-256 completo.
3. Confira as informações da autorização e os campos de assinatura.
4. Clique em “Imprimir / salvar PDF” e salve um PDF DEMO. Reabra-o para mostrar o documento efetivamente gerado.

Se preferir, execute esta etapa imediatamente após a aprovação para evitar procurar a OS arquivada. A geração é exclusiva do gerente. O hash identifica a proposta; não o descreva como certificado digital ICP-Brasil.

### Exportações

1. Em Relatórios, escolha um período que inclua o dia da demonstração.
2. Exporte Movimentações em CSV e abra o arquivo: confira entrada, saídas, datas e motivos.
3. Exporte Movimentações em Excel (.xlsx) e abra a planilha.
4. Exporte “Valores dos serviços concluídos” em CSV e confira a OS de R$ 450,00, inclusive se estiver arquivada.
5. Tente um período invertido para mostrar a validação e depois restaure o período correto.

O total pode incluir outras OS já existentes. Compare a linha da OS DEMO, sem prometer que o total geral será R$ 450,00. Esse relatório mostra valores de serviços concluídos; não representa comprovação de pagamento, caixa ou lucro.

## 13. Auditoria, consultas e permissões — RF03, RF13, RF14

1. No gerente, abra Auditoria e filtre os registros da demonstração.
2. Mostre autor, data, ação e alterações antes/depois. Abra os detalhes técnicos para identificar requisição e IP quando exibidos.
3. Relacione eventos do roteiro: cadastro/edição de peça, ajuste de estoque, orçamento, decisão do cliente e conclusão.
4. Em Consultas rápidas, mostre estoque baixo/zerado, movimentos do dia, serviços ativos e aprovações pendentes. No gerente, mostre também os indicadores financeiros disponíveis.
5. Na aba do mecânico, tente abrir http://localhost:3000/relatorio.html e http://localhost:3000/gerentes.html: o acesso deve ser impedido ou redirecionado.
6. No cliente, tente http://localhost:3000/estoque.html: ele deve voltar à área permitida.
7. Em uma aba sem login, abra uma tela protegida: deve ser solicitado login.

**Mudança e remoção de acesso:** use exclusivamente o membro temporário criado no início. Entre com ele em uma aba extra; altere seu perfil no gerente e atualize a aba antiga para comprovar revogação da sessão. Depois, remova o acesso temporário e confira que ele não consegue entrar novamente. Não altere o gerente principal.

A interface sozinha não prova bloqueio de chamadas diretas à API nem imutabilidade por SQL. Mostre essas verificações no relatório técnico. Nesta instalação, a migração e os bloqueios da auditoria foram conferidos em 30/11/2026 conforme as evidências citadas na preparação.

## 14. Recuperação, usabilidade e encerramento — RF02, RF16, RNF04

### Recuperação de senha

Com o recebimento de e-mail ensaiado e usando apenas uma conta DEMO sua:

1. Mantenha uma sessão anterior dessa conta aberta em outra aba.
2. No login, abra “Recuperar senha”, informe o e-mail e solicite as instruções.
3. Abra o link recebido e cadastre uma nova senha forte.
4. Entre com a nova senha; confira que a senha anterior não autentica.
5. Atualize a sessão antiga: deve ser exigido novo login.

O teste técnico cobre token armazenado em hash, validade de uma hora, uso único e revogação. Não espere uma hora na apresentação. Parâmetros SMTP preenchidos não garantem entrega externa; se ela não foi ensaiada, apresente a evidência do SMTP local e informe essa limitação.

### Aparência e navegação

1. Alterne tema claro/escuro e atualize a página: a preferência deve persistir.
2. Reduza a janela ou use o modo de dispositivo do navegador com largura aproximada de 390 px. Mostre o portal do cliente e a navegação.
3. Use Tab, Shift+Tab e Enter em um formulário para mostrar foco e operação pelo teclado.
4. Altere um campo sem salvar e tente navegar por um link da aplicação: o aviso de alterações deve aparecer. Cancele a saída e confira que o conteúdo permanece.
5. Saia da conta e confira a volta ao login e a proteção da área interna.

### Evidências técnicas para completar a apresentação

Abra RELATORIO-TESTES-DEFESA-20261130.txt, desta pasta. A validação repetida em 30/11/2026, após aplicar a migração no banco normal, registrou:

- 112 testes de unidade/API e validação dos scripts das páginas;
- 18 cenários de homologação, incluindo os cinco passos do slide 12;
- 106 verificações da suíte SQL/navegador própria do projeto.

As contagens se sobrepõem: não some como se fossem funcionalidades diferentes. Todos os cenários executados nessa nova rodada passaram.

Os arquivos em output/validacao-pos-migracao-20261130 sustentam verificações que a demonstração visual não prova sozinha: concorrência sem saldo negativo, rollback, hash/versão divergentes, permissões de API, recuperação por SMTP local e proteção de CSV. Também registram a restauração do backup real e o bloqueio de UPDATE/DELETE da auditoria na própria instalação, usando registros sintéticos desfeitos por rollback.

**Fala de encerramento:** “Demonstramos o fluxo entre cliente, mecânico e gerente: solicitação, análise, orçamento, autorização, execução, consumo de peças, conclusão, avaliação, documentos e relatórios. Também mostramos as validações e os limites de acesso. As verificações técnicas complementam o que foi visto nas telas.”

Não apresente esses resultados como prova de ausência de qualquer erro, certificação de acessibilidade, assinatura digital qualificada ou avaliação SUS com participantes. Essas conclusões não foram estabelecidas.

## Conferência rápida antes de apresentar

- [ ] Projeto iniciado da pasta oficial e MySQL funcionando.
- [ ] Migração aplicada/conferida se for afirmar imutabilidade da auditoria nesta instalação.
- [ ] Contas e dados DEMO prontos, sem expor credenciais reais.
- [ ] Identidade da oficina completa e pop-ups/PDF ensaiados.
- [ ] Ciclo principal: Pendente → Em Análise → Aguardando Aprovação → Aprovado → Em Andamento → Concluído.
- [ ] Estoque: 5 → entrada 3 = 8 → saída 2 = 6 → ajuste 5 → consumo 1 = 4.
- [ ] Segunda OS para recusa e terceiro pedido para rejeição pela oficina.
- [ ] PDF, CSV operacional, Excel e CSV dos serviços concluídos abrem corretamente.
- [ ] Recuperação por e-mail ensaiada ou limitação explicitada.
- [ ] Relatório de homologação disponível para a banca.
