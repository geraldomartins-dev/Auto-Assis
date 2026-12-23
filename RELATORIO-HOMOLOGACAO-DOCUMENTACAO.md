# Revisão da pasta oficial - Auto+Assis

Data: 17/11/2026. Projeto analisado e alterado: `C:/Users/Gege/Documents/projeto oficina`, versão 1.6.0 revisada.

Referência funcional: documentação final fornecida pelo usuário, `C:/Users/Gege/Downloads/1001754 (4).PDF`, Tabela 1 e requisitos não funcionais das páginas 8 a 12; divisão de responsabilidades entre cliente, mecânico e gerente na página 25; telas de Termos de Uso e Política de Privacidade nas páginas 22 e 23.

## Resultado desta pasta

| Verificação | Resultado | Evidência |
| --- | --- | --- |
| Regressão de unidade/API e scripts de 20 páginas | 112 testes aprovados | `output/testes/verify-final.log` |
| Homologação RF01 a RF16 e RNF01 a RNF04 com integrações reais | 17 cenários aprovados | `output/testes/homologacao.log` e `homologacao-resultados.json` |
| Suíte própria da versão 1.6, com SQL e Chrome | 106 verificações aprovadas | `output/testes/integracao-final.log` |
| Dependências de produção | Zero vulnerabilidades reportadas pelo npm na consulta final | `output/testes/npm-audit-final.json` |
| PDF de OS e autorização | Gerado e duas páginas inspecionadas visualmente | `output/testes/ordem-termo-homologacao.pdf` |
| Excel e os dois CSVs | Baixados pela interface; planilha reaberta e CSVs conferidos | `output/testes/movimentacoes-reais.xlsx`, `movimentacoes-reais.csv`, `faturamento-real.csv` |
| Backup e migração | Restauração com gatilhos protegidos e migração repetida | Suítes reais acima |

Os 112 testes e os 17 cenários correspondem a 129 casos reportados pelo executor de testes. As 106 verificações da suíte própria são outra medida, com sobreposição de funcionalidades; não são mais 106 funcionalidades distintas. Os resultados anteriores obtidos em `Documents/ChatGPT/New project` não foram usados como comprovação desta pasta.

Antes desta revisão, a pasta oficial passou em seus 107 testes e 104 verificações reais. Mesmo assim, faltavam verificações de várias exigências da documentação. Foram ampliados os testes e atualizadas expectativas que antes permitiam ao mecânico acessar dados financeiros.

## Divergências encontradas e corrigidas nesta pasta

1. **Mecânico podia definir orçamento e consultar contrato com valores.** A API de contrato passou a exigir gerente. O envio de orçamento é recusado ao mecânico, inclusive por requisição direta. As permissões e os controles visíveis da interface foram ajustados. Análise e execução continuam disponíveis ao mecânico.
2. **Aprovação não estava vinculada ao orçamento mostrado.** A lista do cliente agora entrega hash e versão; aceitar/recusar envia ambos. A API confere os dois na atualização transacional. Versão/hash diferentes retornam conflito sem registrar decisão. A propriedade do atendimento continua sendo conferida pelo ID da conta.
3. **Orçamento legado incompleto oferecia botões de decisão sem conseguir concluir.** O cliente recebe uma mensagem de revisão e só pode decidir após o gerente regularizar a proposta pelo fluxo existente. O teste cobre orçamento legado, revisão e reaparecimento da ação correta.
4. **Movimentações aceitavam motivo vazio.** Motivo obrigatório e limite de 500 caracteres foram aplicados na API e no formulário; espaços em branco são recusados. Entradas/saídas continuam usando bloqueio de linha e transação.
5. **Não havia os dois CSVs previstos no RF12.** Foram acrescentados CSV de movimentações e CSV dos valores dos serviços concluídos, com período e proteção de fórmulas iniciadas por `=`, `+`, `-` ou `@`, inclusive após espaços/controles. A planilha Excel existente foi mantida e seu download foi validado novamente.
6. **Auditoria era modificável por SQL.** Schema e nova migração acrescentam gatilhos que bloqueiam UPDATE/DELETE. A migração preserva as versões anteriores e cria backup antes de alterar a estrutura. A conta da aplicação ainda precisa ter permissões restritas para não poder remover tabelas ou gatilhos.
7. **Backup não preservava gatilhos.** A exportação agora inclui os gatilhos simples de auditoria após a restauração dos dados. O teste compara contagens das tabelas restauradas e tenta adulterar o histórico restaurado, confirmando o bloqueio.
8. **E-mail lembrado ficava em armazenamento permanente.** A preferência passou para sessionStorage e o texto informa que vale para a aba. O login limpa dados legados de localStorage, preservando o tema. A autenticação por token da versão 1.6 continua separada por aba.
9. **O PDF mostrava apenas 16 caracteres do hash.** A referência SHA-256 completa foi incluída com quebra de linha segura. Dados da oficina, versão, valor e campos de assinatura foram conferidos no PDF real.
10. **As páginas legais exibidas na documentação estavam ausentes.** Termos, Política de Privacidade, CSS, links de acesso e endpoint de identidade pública da oficina foram integrados. `.env.example` recebeu os campos do canal de privacidade e cidade.
11. **Datas padrão de operações usavam o dia UTC.** Datas padrão de abertura e movimentação passaram a usar o dia local, mantendo validações existentes.
12. **Dependência de e-mail desatualizada.** Nodemailer atualizado de 10.2 para 10.6. A recuperação foi testada por SMTP local, incluindo token em hash, expiração, uso único e revogação de sessão. A CSP deixou de autorizar uma CDN que a aplicação não utiliza.

## Recursos próprios da versão 1.6 mantidos e verificados

A revisão foi feita por alterações pontuais nesta pasta. Não houve substituição integral pela versão 1.4 da outra cópia. Permanecem a edição de metadados da peça pelo mecânico, o ajuste auditado de quantidade, a conferência de saldo anterior para impedir sobrescrita concorrente, a escolha explícita da conta do cliente pelo gerente, a proteção de propriedade por ID, a revisão de orçamentos legados, a precisão monetária e a exportação Excel.

Também foram preservadas as transações já presentes para equipe, configuração, catálogo e estados de serviço. A injeção de falha no registro da auditoria confirmou rollback de edições, exclusões, criação de equipe/OS/solicitação, decisões e andamento de serviços. A concorrência real do estoque confirmou que não são criados saldos negativos.

## Matriz de cobertura

| Requisito | Evidência executada |
| --- | --- |
| RF01 - Autenticação | Login e navegação dos três perfis, tentativas inválidas, bloqueio da nona falha e invalidação de sessão |
| RF02 - Recuperação | SMTP local, token SHA-256, validade de uma hora, token expirado, uso único, troca de senha e sessão antiga rejeitada |
| RF03 - Equipe | Cadastro/edição/mudança de perfil/exclusão, revogação imediata, proteção de administração e rollback |
| RF04 - Cliente | Cadastro público, isolamento por ID e impossibilidade de apropriação por coincidência de e-mail |
| RF05 - Dashboard | Indicadores carregados pelo servidor real e visão sem financeiro para mecânico |
| RF06 - Estoque | Cadastro detalhado, ocultação/proteção de preço e edição de metadados; saldo ajustado com justificativa |
| RF07 - Movimentações | Motivo obrigatório, entrada/saída, bloqueio de linha, concorrência, saldo insuficiente e auditoria |
| RF08 - Solicitações | Criação pelo formulário real, persistência e acompanhamento pelo cliente |
| RF09 - OS | Abertura presencial por gerente, número do servidor, estados válidos, rejeição de saltos/retrocessos e arquivamento |
| RF10 - Orçamento | Hash recalculado no teste, versão, aprovação/rejeição com autoria e rejeição de proposta divergente/legada incompleta |
| RF11 - Documento | Gerente autorizado, mecânico bloqueado, dados completos da oficina exigidos e PDF com versão/hash/assinaturas |
| RF12 - Relatórios | CSV operacional/financeiro, período, arquivadas, centavos e neutralização de fórmulas; Excel preservado |
| RF13 - Consultas | Resumo operacional e ausência de preço, custo e relatórios gerenciais na visão do mecânico |
| RF14 - Auditoria | UUID/IP/autor/snapshots, histórico do cliente isolado, proteção de alteração/exclusão e restauração |
| RF15 - Satisfação | Nota de 1 a 5, comentário, somente após conclusão, recusa de duplicidade e de outro cliente/equipe |
| RF16 - Experiência | Claro/escuro persistidos, navegação por perfil, telas reais em desktop e celular |
| RNF01 - Segurança | bcrypt 12, política de senha com limite de bytes e requisições por SQL parametrizado |
| RNF02 - Transações | Concorrência e falha intencional da auditoria para comprovar rollback sem gravações parciais |
| RNF03 - Defesa | CORS/CSP, arquivos privados bloqueados, token em sessão da aba e tema em armazenamento permanente |
| RNF04 - Usabilidade | Responsividade, temas e proteção de formulários não salvos; inspeção de implementação e cenários de navegador |

A matriz registra cobertura nos cenários executados. Não representa prova de ausência de qualquer defeito possível, certificação integral de acessibilidade ou auditoria de segurança ofensiva.

## Ambiente e pendência de aplicação ao banco existente

A revisão foi executada com Node.js 24.14.0, Chrome/Playwright e uma instância MariaDB 10.4.32 isolada em `127.0.0.1:43306`, no diretório `tmp/mysql-homologacao`. As bases têm nomes próprios de teste e dados fictícios. A homologação reserva `127.0.0.1:43873` para a aplicação e `127.0.0.1:44587` para o SMTP local.

A conexão configurada no `.env` foi verificada sem alterações e retornou `ECONNREFUSED`. Por isso, a migração de auditoria foi testada em bases isoladas e **ainda precisa ser executada no banco da instalação quando ele estiver disponível**, com `npm run migrate`. Não foram iniciados ou substituídos os dados da instalação real.

Não foram homologados envio externo de e-mail, HTTPS de produção, impressora física, MySQL 8.4/MariaDB 11.4 em instalações separadas ou carga prolongada. A execução de cenários de usabilidade com participantes/SUS não foi realizada; o documento a reserva como trabalho futuro. A descrição de arquitetura MVC não foi objeto de uma refatoração/certificação arquitetural; o servidor ainda concentra controladores e consultas.

## Arquivos de evidência e cópia de segurança

- `output/testes/verify-antes.log` e `integracao-antes.log`: diagnóstico inicial desta pasta.
- `output/testes/verify-final.log`, `integracao-final.log`, `homologacao.log` e `homologacao-resultados.json`: execuções finais.
- `output/testes/npm-audit-final.json`: consulta de dependências de produção.
- `output/testes/gerente-dashboard.png`, `mecanico-dashboard.png`, `cliente-celular.png` e `cliente-ciclo-completo.png`: capturas reais.
- `output/testes/ordem-termo-homologacao.pdf`: PDF real com dados de homologação.
- `output/testes/movimentacoes-reais.xlsx`, `movimentacoes-reais.csv` e `faturamento-real.csv`: exportações reais.
- `backups/codigo-antes-homologacao-20261117-194545`: código desta pasta antes das alterações, sem copiar `.env`.

O novo `AGENTS.md` registra que `Documents/projeto oficina` é a pasta oficial. A cópia antiga também recebeu uma indicação desse destino para evitar novas entregas no local incorreto.

## Reexecutar

Com a instância exclusiva de teste disponível:

```powershell
npm run verify
npm run test:homologacao
$env:DB_HOST='127.0.0.1'
$env:DB_PORT='43306'
$env:DB_USER='root'
$env:DB_PASSWORD=''
npm run test:browser
npm audit --omit=dev
```

A suíte de homologação escolhe explicitamente o banco isolado e não usa a base do `.env`. A suíte `test:browser` exige as variáveis acima para usar a mesma instância isolada. Para a instalação de uso normal, aplique a migração com a configuração própria da instalação, sem essas substituições de teste.
