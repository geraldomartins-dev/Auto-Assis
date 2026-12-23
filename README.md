# Auto+Assis

Plataforma web para a operação de oficinas automotivas. O sistema reúne estoque, movimentações, solicitações, ordens de serviço, relatórios, consultas operacionais e controle de equipe em uma instalação dedicada por oficina.

Versão atual: **1.6.0**.

## Funcionalidades

### Gerente

- dashboard operacional com indicadores reais;
- cadastro e controle de peças;
- entradas e saídas transacionais de estoque;
- gestão do ciclo de solicitações e ordens de serviço;
- relatórios, consultas rápidas e exportação de movimentações e valores de serviços concluídos em CSV; Excel operacional também disponível;
- acesso a preços, orçamentos e valor dos serviços concluídos;
- cadastro, edição, mudança de função e exclusão de membros da equipe;
- consulta da trilha de auditoria com autor, data, IP e valores anteriores/posteriores;
- geração de ordem de serviço e termo de autorização para impressão ou PDF.

### Mecânico

- dashboard e estoque sem valores financeiros;
- registro e consulta de movimentações, sempre com motivo obrigatório;
- cadastro e edição de nome, descrição, categoria, localização e estoque mínimo das peças, com autoria registrada;
- ajuste direto de quantidade pela conferência do saldo, com motivo e registro automático de entrada ou saída;
- proteção contra ajustes simultâneos: o saldo precisa ser conferido novamente se outro usuário o alterar;
- consulta da fila de serviços;
- consultas rápidas operacionais sem faturamento, preços ou dados pessoais desnecessários;
- avanço apenas das etapas operacionais permitidas;
- consulta dos serviços sem acesso ao contrato/PDF com valores financeiros;
- análise e execução dos serviços; o gerente define e envia os orçamentos;
- preço de peças, relatórios gerenciais e administração da equipe exclusivos do gerente.

### Cliente

- cadastro e autenticação;
- abertura e acompanhamento de solicitações;
- aprovação ou rejeição de orçamento;
- histórico auditável das mudanças do próprio atendimento, sem dados internos da oficina;
- recuperação de senha por e-mail quando o SMTP está configurado.

### Experiência de uso

- modo claro e modo escuro persistentes no navegador;
- navegação adaptada ao perfil conectado;
- interface responsiva para computador e celular;
- confirmação antes de descartar formulários alterados e ainda não salvos;
- identidade visual industrial própria da plataforma.

## Requisitos suportados

- Node.js 24 LTS;
- MariaDB 11.4 LTS ou MySQL 8.4 LTS;
- npm compatível com o Node 24.

## Instalação local

1. Instale as dependências:

   ```powershell
   npm ci
   ```

2. Importe [autoassis_db.sql](autoassis_db.sql). O script cria as tabelas sem apagar dados existentes e não cria contas ou senhas padrão.

   Em uma instalação que já possui dados, faça a atualização versionada (ela cria um backup privado antes de alterar o schema):

   ```powershell
   npm run migrate
   ```

3. Copie `.env.example` para `.env` e configure banco, `AUTH_SECRET`, URLs e SMTP.

4. Em uma instalação nova, crie o primeiro gerente:

   ```powershell
   $env:ADMIN_NAME="Nome do responsável"
   $env:ADMIN_EMAIL="responsavel@empresa.com.br"
   $env:ADMIN_PASSWORD="UmaSenha@Forte2026"
   npm run create-admin
   Remove-Item Env:ADMIN_PASSWORD
   ```

   Depois disso, gerentes e mecânicos são administrados em **Acessos** dentro do sistema.

5. Inicie e acesse `http://localhost:3000`:

   ```powershell
   npm start
   ```

## Comandos

- `npm start`: inicia o servidor;
- `npm run dev`: inicia em modo de desenvolvimento;
- `npm run create-admin`: cria o primeiro gerente em um banco novo;
- `npm run backup`: cria um dump privado em `backups/`;
- `npm run migrate`: cria backup e aplica a migração 1.6.0 de vínculo seguro dos atendimentos;
- `npm test`: executa os testes automatizados;
- `npm run verify`: verifica sintaxe, scripts das páginas e regressões;
- `npm run test:integration`: testa APIs com SQL real em um banco temporário;
- `npm run test:browser`: inclui login, navegação e edição pelo mecânico no Chrome/Chromium;
- `npm audit --omit=dev`: verifica vulnerabilidades conhecidas.

## Configuração de produção

O servidor falha de forma segura quando `NODE_ENV=production` e encontra configuração inadequada. Antes de iniciar, configure:

- `AUTH_SECRET` aleatório com pelo menos 32 caracteres;
- `FRONTEND_URL` e `CORS_ORIGIN` com HTTPS;
- usuário de banco exclusivo, sem usar `root`, e senha forte;
- `SMTP_USER`, `SMTP_PASSWORD` e `SMTP_FROM`; opcionalmente, defina
  `SMTP_REPLY_TO` com um endereço válido para receber respostas;
- `TRUST_PROXY_HOPS` conforme o proxy reverso utilizado;
- `OFICINA_NOME`, `OFICINA_DOCUMENTO`, `OFICINA_TELEFONE`, `OFICINA_EMAIL` e `OFICINA_ENDERECO` com os dados exibidos nos documentos;
- backup automático e restauração testada do banco.

Nunca publique `.env`, dumps, backups ou credenciais de demonstração.

## Segurança já implementada

- bcrypt com custo 12 e política de senha forte;
- autorização separada entre cliente, mecânico e gerente;
- valores agregados, relatórios e administração exclusivos do gerente;
- acesso do cliente aos atendimentos pelo ID da conta, sem apropriação por um cadastro posterior com o mesmo e-mail;
- contrato do mecânico limitado ao detalhe de uma OS já versionada, sem liberar custos na listagem;
- sessões da equipe revalidadas no banco a cada requisição protegida;
- gestão de equipe restrita ao gerente, com proteção contra autoexclusão e remoção do último administrador;
- consultas SQL parametrizadas;
- limite de requisições nas rotas de autenticação;
- recuperação com token aleatório armazenado como hash, expiração de uma hora e
  e-mail transacional em HTML/texto sem recursos externos;
- transação e bloqueio de linha ao movimentar ou conferir estoque;
- edição de peças, equipe, configuração e decisões confirmadas junto com a respectiva auditoria;
- allowlist de arquivos públicos — código do servidor, SQL, testes e configurações não são servidos;
- CORS restrito, CSP e cabeçalhos de proteção;
- IDs estritos e preço/custos ocultos das listas e consultas operacionais do mecânico;
- configuração de produção validada no início do processo.

## Qualidade

Antes de gerar uma versão:

```powershell
npm run verify
npm run test:browser
npm audit --omit=dev
```

Valide também os fluxos de login dos três perfis, temas claro/escuro, estoque, movimentações, serviços, PDF, relatórios, gestão da equipe e menu móvel no navegador.

Os testes com banco exigem uma conta de desenvolvimento com permissão para criar e remover bancos. Eles criam somente bancos com prefixo `autoassis_test_`, usam dados fictícios e os removem ao terminar. O navegador usa o Chrome instalado no Windows; em outros ambientes execute `npx playwright install chromium` após `npm ci`.

## Atendimentos anteriores e orçamentos incompletos

A migração preserva vínculos por ID já existentes e não associa automaticamente atendimentos antigos a novos cadastros pelo e-mail. Registros sem vínculo continuam disponíveis à equipe para conferência. Na criação de OS presencial, o gerente pode escolher uma **Conta no portal** após confirmar a identidade do cliente; somente informar o e-mail não concede acesso ao atendimento.

Quando um orçamento antigo estiver aguardando aprovação sem a versão contratual completa, o gerente pode abrir o atendimento e usar **Revisar orçamento**. O serviço volta à análise para uma nova proposta explícita. Atendimentos concluídos não recebem aprovação ou assinatura retroativa; documentos incompletos continuam identificados como indisponíveis.

O relatório soma orçamentos de serviços concluídos. O sistema ainda não possui controle de pagamentos, caixa ou contas a receber.

## Limites para comercialização

A versão atual foi preparada para implantação dedicada e piloto comercial controlado em uma única oficina. Antes de operar em escala, tratar dados reais de vários clientes ou oferecer como SaaS, ainda são necessários:

- confirmação de e-mail e processo de associação conferida para atendimentos antigos sem vínculo;
- desativação temporária de acessos;
- monitoramento contínuo, logs estruturados e rotina operacional de restauração de backups;
- isolamento por `oficina_id` caso várias oficinas compartilhem a mesma instalação;
- processo de atendimento à LGPD, com responsáveis, prazos e validação dos dados públicos dos documentos legais;
- definição de licença, suporte, SLA e política de atualização.

Esses itens são requisitos de operação comercial, não apenas melhorias visuais.

## Homologacao da documentacao final

Esta e a pasta principal do projeto: `C:/Users/Gege/Documents/projeto oficina`.

- `npm run verify`: regressao de unidade/API e scripts das paginas.
- `npm run test:browser`: suite propria da versao 1.6, incluindo edicao e ajuste de estoque pelo mecanico.
- `npm run test:homologacao`: requisitos RF01 a RF16 e RNF01 a RNF04 com servidor, SQL, SMTP local, PDF e navegador reais.

A homologacao exige uma instancia exclusiva de banco em `127.0.0.1:43306` (ou `TEST_DB_PORT`), usuario local `root` sem senha, e reserva as portas 43873 e 44587 para aplicacao e SMTP de teste. O banco do `.env` nao e escolhido por essa suite. Sao criadas bases `autoassis_homologacao_*` com dados ficticios. Chrome e cliente MariaDB sao localizados nas instalacoes padrao do Windows/XAMPP. Resultados ficam em `output/testes/`.

Para atualizar uma instalacao existente, execute `npm run migrate`. A nova migracao de auditoria cria backup antes dos gatilhos que impedem UPDATE/DELETE. Os backups exportam esses gatilhos apos os dados. Use uma conta de implantacao com permissao TRIGGER; a conta da aplicacao nao deve poder remover tabelas ou gatilhos de auditoria.
