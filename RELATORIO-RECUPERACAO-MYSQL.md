# Recuperação do MySQL do XAMPP

Data: 17/11/2026. Situação final: servidor iniciado na porta 3306 e reinicialização controlada concluída. A configuração do Projeto Oficina conecta ao banco `autoassis_novo`.

## Causa comprovada da falha de inicialização

O console registrou `Fatal error: Can't open and lock privilege tables: Incorrect file format 'db'`. O índice de `mysql.db` não era reconhecido como Aria, e seu arquivo de dados tinha conteúdo incompatível com a tabela. A porta 3306 estava livre. Outros arquivos internos de privilégios também apresentavam corrupção.

Isso comprova o defeito que impedia a partida, mas não identifica quem ou o que danificou os arquivos. O log já registrava outro problema interno, em `mysql.gtid_slave_pos`, antes desta recuperação, inclusive em 16/11 às 18h45 e numa falha em 17/11 às 14h30. Trata-se de outra tabela; esses horários não determinam quando `mysql.db` foi danificada.

## Procedimento aplicado com autorização

Após o usuário autorizar o reparo menor, foram substituídos somente os arquivos `mysql/db.MAI` e `mysql/db.MAD` pelas versões reconstruídas e validadas na cópia. O `db.frm` original foi mantido. A cópia tinha um único byte diferente no cabeçalho do FRM após sua inicialização; a definição restante e a definição original em relação ao backup foram conferidas antes da aplicação.

Com o servidor original em execução, foram reparadas por SQL as tabelas `mysql.columns_priv`, `mysql.tables_priv`, `mysql.procs_priv` e `mysql.proxies_priv`. O cache de privilégios foi recarregado. As seis tabelas verificadas receberam status `OK` em CHECK TABLE, inclusive após reiniciar o servidor.

As quatro contas do MariaDB foram preservadas. O hash dos registros de contas/senhas de `mysql.global_priv` permaneceu igual antes e depois do reparo online. Não houve substituição do `ibdata1`, de arquivos InnoDB ou de diretórios dos bancos dos projetos pelo reparo.

O primeiro plano, que envolvia substituir 48 arquivos internos, não foi aplicado. A revisão automática exigiu autorização explícita; o usuário recusou inicialmente e depois autorizou a alternativa menor, que é a descrita acima.

## Limites da recuperação de permissões

As linhas antigas de `mysql.db` não puderam ser extraídas do arquivo danificado. A tabela foi reconstruída com a estrutura da mesma versão do XAMPP e o acesso padrão de `pma` a `phpmyadmin`. Entradas anônimas de teste foram removidas na cópia antes da aplicação.

O reparo de `mysql.proxies_priv` informou que uma linha declarada no índice não pôde ser recuperada e o total passou de 1 para 0. Essa perda de conteúdo interno ilegível está registrada em `output/testes/mysql-reparo-original-resultado.json`. Permissões específicas antigas podem precisar ser reconfiguradas. As contas e senhas globais foram preservadas.

## Dados dos projetos

A conferência final corrigiu a contagem anunciada durante o diagnóstico: 97 tabelas foram consultadas, e 94 tinham contagens legíveis na cópia anterior ao reparo. As contagens dessas 94 foram preservadas no servidor original.

Três tabelas de um banco antigo, `autoassis_db.movimentacoes`, `autoassis_db.pecas` e `autoassis_db.solicitacoes`, já não tinham leitura válida na cópia inicial e continuam retornando erro 1932 (`doesn't exist in engine`). Elas não fazem parte do banco configurado para a aplicação atual. Os 24 arquivos FRM/IBD dos dois bancos da oficina foram comparados ao backup durante a conferência e estavam idênticos. A recuperação dessas tabelas antigas não foi executada.

No banco ativo `autoassis_novo`, foram conferidos: 7 usuários, 7 atendimentos, 6 peças, 8 movimentações, 17 eventos de auditoria, 1 configuração de oficina, 4 registros de migração e nenhuma avaliação. As contagens permaneceram iguais às do diagnóstico da cópia.

## Avisos que permanecem

- `mysql.global_priv` recebeu status OK, com aviso de tamanho excedente no índice. Não foi necessário substituir a tabela de contas.
- `mysql.gtid_slave_pos` mantém o aviso antigo de inconsistência InnoDB; nenhuma replicação estava configurada na cópia verificada. O aviso não impediu as duas inicializações após o reparo. A tabela não foi recriada nesta intervenção.
- As três tabelas antigas de `autoassis_db` citadas acima exigem avaliação própria se ainda forem necessárias.
- A migração de auditoria da aplicação não foi executada nesta recuperação; trata-se de outra operação.

## Backups e evidências

- Backup físico integral anterior ao reparo, com 499 arquivos e 123.094.140 bytes: `C:\Users\Gege\Documents\projeto oficina\backups\mysql-recuperacao-20261117-200507/data-original`.
- Configuração original: `C:\Users\Gege\Documents\projeto oficina\backups\mysql-recuperacao-20261117-200507/my.ini-original`.
- Cópias dos dois arquivos imediatamente antes da substituição: `C:\Users\Gege\Documents\projeto oficina\backups\mysql-recuperacao-20261117-200507/antes-aplicacao-minima`.
- Novo backup SQL do banco ativo: `backups/autoassis-2026-11-17T23-29-09-133Z.sql.bak`.
- Aplicação dos dois arquivos: `output/testes/mysql-reparo-minimo-aplicado.json`.
- Reparos e CHECK TABLE: `output/testes/mysql-reparo-original-resultado.json`.
- Verificação após reinício: `output/testes/mysql-verificacao-reinicio.json`.
- Contagens dos projetos: `output/testes/mysql-validacao-original.json` e `mysql-validacao-copia.json`.
- Logs: `output/testes/mysql-inicializacao.err.log` e `mysql-reinicio.err.log`.

Uma tentativa de diagnóstico recebeu o caminho de diretório incorretamente e criou arquivos temporários na pasta do programa `C:/xampp/mysql`, fora de `data`. Corrigi o comando e guardei esses arquivos em `C:\Users\Gege\Documents\projeto oficina\backups\mysql-recuperacao-20261117-200507/temporarios-diagnostico`. Eles não substituíram os bancos originais.

Referência técnica: [ferramenta Aria da MariaDB](https://mariadb.com/docs/server/clients-and-utilities/aria-clients-and-utilities/aria_chk) e [diagnóstico de inicialização](https://mariadb.com/docs/server/server-management/starting-and-stopping-mariadb/what-to-do-if-mariadb-doesnt-start).
