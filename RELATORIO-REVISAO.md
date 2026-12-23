> Atualização de 17/11/2026: a revisão mais recente desta pasta está em [RELATORIO-HOMOLOGACAO-DOCUMENTACAO.md](RELATORIO-HOMOLOGACAO-DOCUMENTACAO.md). O texto abaixo registra a revisão histórica de outubro.

# Relatório de revisão — Auto+Assis 1.6.0

Revisão iniciada em 21 de outubro e concluída em 25 de outubro de 2026, horário de São Paulo.

Projeto: `C:\Users\Gege\Documents\projeto oficina`.

## Resultado da revisão

A revisão corrigiu falhas de acesso aos atendimentos, inconsistências na confirmação de alterações e limitações da edição de estoque. As telas receberam ajustes para destacar as ações principais e recolher informações secundárias. O código foi preparado e testado em uma cópia de revisão antes de sua aplicação nesta pasta.

## Edição de peças pelo mecânico

O mecânico agora encontra **Editar peça** em cada item do estoque e pode alterar nome, descrição, categoria, localização e estoque mínimo. O campo de preço segue a permissão financeira do gerente, com proteção também na API.

Para corrigir o saldo, usa **Ajustar quantidade**. A janela mostra o saldo atual, recebe o novo saldo e o motivo e calcula a diferença antes de salvar. A diferença gera automaticamente uma entrada ou saída no histórico, com autoria na auditoria. Não há um segundo cadastro manual da mesma movimentação.

Se outro usuário alterar o saldo enquanto a janela estiver aberta, a aplicação mostra a quantidade atualizada e pede nova conferência. Uma conferência que mantém o mesmo saldo não cria movimentação. Quantidades negativas, fracionadas, vazias ou superiores à capacidade do banco são recusadas.

A exclusão continua reservada ao gerente e aparece somente quando o item está zerado e sem movimentações. O histórico das peças utilizadas fica preservado.

## Correções de segurança e integridade

| Problema encontrado | Correção aplicada |
| --- | --- |
| Atendimento identificado apenas pelo e-mail, permitindo apropriação por outro cadastro | Lista, decisões e histórico do cliente usam o ID da conta. Não há associação automática por coincidência de e-mail. |
| Conta pré-cadastrada com e-mail de outra pessoa poderia receber uma OS futura | Na OS presencial, o gerente escolhe explicitamente a conta após conferir o cliente; a API valida o ID, o perfil e o e-mail correspondente. |
| Alteração salva antes da auditoria, com resposta de erro em caso de falha posterior | Edição e exclusão de peças, criação de equipe, configuração, decisões e andamento de serviços são confirmados na mesma transação da auditoria. |
| Ajuste de quantidade poderia sobrescrever uma alteração simultânea | Bloqueio de linha no banco e conferência do saldo anterior antes da gravação. |
| Orçamento antigo aguardando aprovação sem versão contratual completa | Ação **Revisar orçamento**, exclusiva do gerente, devolve o atendimento à análise para uma nova proposta explícita. |
| Valores com mais de duas casas poderiam divergir entre hash e DECIMAL do banco | Valores monetários precisam ter até duas casas e respeitar a capacidade do banco. |
| Sufixos de senhas longas seriam ignorados pelo bcrypt | Novas senhas respeitam o limite de 72 bytes; login legado permanece compatível. |
| JSON malformado e requisição excessiva tratados como falha interna | Respostas específicas 400 e 413. |
| Backup sem visão consistente e possível dump inválido de JSON no MySQL | Snapshot consistente, JSON/datas/números grandes preservados como texto e arquivo privado. Restauração verificada em banco isolado. |

## Melhorias nas telas

- Estoque com duas ações claras por peça, detalhes recolhidos e formulário de edição mais curto.
- Erros de gravação mantêm os dados preenchidos para nova tentativa.
- Ações de orçamento e arquivamento com mensagens que explicam seu efeito.
- Atendimento mostra o responsável registrado, em vez de assumir o usuário conectado.
- Auditoria apresenta primeiro o evento e seu autor; IP e dados técnicos ficam em detalhes.
- Códigos decorativos de páginas e indicadores foram removidos.
- Login usa ilustração SVG local, sem carregar Three.js de uma CDN ou manter animação contínua.
- Login deixou de gravar nome e e-mail em várias chaves antigas do navegador; lembrar o e-mail continua opcional.
- Gráficos de valor zero exibem zero, e estoque vazio não aparece como 100% saudável.
- Datas de referência do dashboard usam a data local.
- Relatórios e consultas usam **valor dos serviços concluídos**: a aplicação soma orçamentos e ainda não controla pagamentos recebidos.
- Relatórios incluem os registros arquivados e a exportação evita cliques duplicados.
- Instruções antigas em `README.txt` e `.env.example.txt` apontam para os arquivos atualizados.

## Dependências e manutenção

O Nodemailer foi atualizado para a série 10.2 e as dependências transitivas afetadas foram corrigidas. A consulta npm da revisão passou de três pacotes com avisos de segurança para **zero vulnerabilidades conhecidas** no lockfile validado. Isso representa o resultado da consulta naquela data, não uma garantia permanente.

Referências: [releases do Nodemailer](https://github.com/nodemailer/nodemailer/releases) e [aviso corrigido do proxy-addr](https://github.com/advisories/GHSA-jqcg-44mw-7w3h).

Na conclusão em 25 de outubro, uma nova consulta encontrou um aviso publicado depois da revisão inicial, referente ao `body-parser`. A dependência foi atualizada pela correção compatível do npm e a auditoria retornou novamente zero vulnerabilidades conhecidas. Referência: [aviso do body-parser](https://github.com/advisories/GHSA-27r3-jxmh-p828).

Foram acrescentados comandos reproduzíveis:

```powershell
npm run verify
npm run test:integration
npm run test:browser
npm audit
```

`npm test` executa somente testes isolados. As verificações com SQL real são explícitas e criam bancos temporários com dados fictícios, removidos ao final. Elas exigem permissão de desenvolvimento para criar e remover bancos; não precisam ser executadas com a conta restrita de produção.

## Validação

| Verificação | Resultado |
| --- | --- |
| Sintaxe do servidor e scripts das 18 páginas | Aprovada |
| Testes automatizados de regressão | 101 aprovados |
| API com SQL real e navegador | 104 verificações aprovadas |
| Edição e ajuste pelo mecânico no Chrome | Aprovados |
| Concorrência e falha de auditoria com rollback | Aprovadas |
| Cadastro anterior e posterior não apropriam OS por e-mail | Aprovado |
| Migração repetida e restauração de backup com JSON | Aprovadas |
| Login/navegação nos três perfis e viewport móvel | Aprovados |
| Preparação do contrato para impressão/PDF no navegador | Aprovada |
| Auditoria de dependências | Zero vulnerabilidades conhecidas |

As verificações reais usam o banco local disponível. O tratamento de JSON do MySQL foi corrigido no cliente e o dump foi restaurado no banco local; não foi executada uma segunda instalação independente do MySQL 8.4. O envio externo de e-mail, uma impressora física e o salvamento pela janela nativa de impressão não foram acionados.

## Banco existente e registros antigos

A migração 1.6.0 é idempotente, cria um backup antes de alterar a estrutura e preserva os vínculos de cliente já existentes. A inspeção anterior identificou sete atendimentos com vínculo por ID e duas versões contratuais incompletas.

- Solicitação 3: aguardando aprovação com orçamento antigo incompleto. O gerente pode usar **Revisar orçamento**, conferir a proposta e reenviá-la ao cliente.
- Solicitação 4: concluída sem versão contratual completa. Seu histórico permanece preservado; a aplicação não cria aprovação ou assinatura retroativa.

Os valores, decisões e estados desses registros não são reescritos automaticamente pela migração. A tabela de satisfação existente e seu histórico de migração também foram preservados; esta entrega não acrescenta uma pesquisa de satisfação à interface.

## Arquivos principais

- `server.js`, `autoassis_db.sql`, `scripts/migrate.js` e `scripts/backup-database.js`.
- `auth.js`, `scripts.js`, `estoque.html`, `criarpeca.html` e novo `inventory.css`.
- Login, cadastro, redefinição, equipe, atendimento, serviços, dashboard, relatórios, consultas e auditoria.
- `scripts/test-integration.js`, regressões de propriedade dos atendimentos e testes atualizados.
- `README.md`, `CHANGELOG.md`, `package.json` e `package-lock.json`.

O backup do código anterior e o backup pré-migração ficam em `backups/`, bloqueado pelo servidor web e ignorado pelo Git.

## Aplicação na pasta original

Os 40 arquivos revisados foram aplicados em `Documentos/projeto oficina`; seus hashes foram conferidos antes da instalação final das dependências. A migração `2026-10-21_1.6.0_vinculo_cliente` foi aplicada em 25 de outubro.

Os hashes de todos os registros das sete tabelas operacionais foram comparados antes e depois da migração. Não houve alteração nos dados: 6 usuários, 6 peças, 7 atendimentos, 7 movimentações, 13 registros de auditoria, 1 configuração de oficina e nenhuma pesquisa de satisfação.

Backups desta entrega:

- Código anterior: `backups/codigo-2026-10-21-f932ecb4/`.
- Banco antes da migração: `backups/autoassis-2026-10-25T18-44-52-966Z.sql.bak`.

Para usar a edição pelo mecânico, entre no estoque e escolha **Editar peça** ou **Ajustar quantidade**. Se havia um servidor aberto com a versão antiga, encerre-o e execute `npm start` nesta pasta para carregar o código atualizado.
