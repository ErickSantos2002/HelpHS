# Mudanças — Rickelme David

Registro do trabalho feito por **Rickelme David** neste repositório. O arquivo
tem duas partes:

- **Parte I — Guia de transição técnica (17/12/2026):** o estado do sistema, o
  que está no ar e o que não está, as pendências e o caminho para continuar o
  trabalho. Foi escrita para quem assume a manutenção, a começar pelo Welton.
- **Parte II — Registro datado (18/08 a 27/10/2026):** o diário original,
  preservado sem alteração. A situação descrita em cada entrada ("nada está no
  ar", "sem PR") vale **na data da entrada**. A situação vigente está na
  Parte I.

O changelog do produto, que é o que o cliente vê, fica em
`frontend/src/data/changelog.ts`. O changelog do repositório, para devs, é o
[Changelog.md](Changelog.md).

---

# Parte I — Guia de transição técnica (17/12/2026)

## Índice

1. [Resumo executivo](#1-resumo-executivo)
2. [Estado de referência](#2-estado-de-referência)
3. [Mudanças desde agosto de 2026, por tema](#3-mudanças-desde-agosto-de-2026-por-tema)
4. [Situação das funcionalidades](#4-situação-das-funcionalidades)
5. [Banco de dados, migrations e recuperação](#5-banco-de-dados-migrations-e-recuperação)
6. [Segurança de dependências](#6-segurança-de-dependências)
7. [Pendências e achados](#7-pendências-e-achados)
8. [Demandas](#8-demandas)
9. [Guia prático de manutenção](#9-guia-prático-de-manutenção)
10. [Erros de processo que não devem se repetir](#10-erros-de-processo-que-não-devem-se-repetir)
11. [Documentação complementar](#11-documentação-complementar)
12. [Estado desta documentação](#12-estado-desta-documentação)

**Como ler as fontes.**
- **"Conferido em 17/12":** lido no Git ou no GitHub nessa data, só leitura.
- **"Registro":** o dado vem de um documento ou relatório e **não** foi
  remedido.

Produção **não** foi acessada para escrever este guia.

**Repositório público.** Este arquivo não traz:
- credenciais;
- endereços de infraestrutura;
- dados de clientes;
- identificadores de chamados ou demandas internas;
- métricas administrativas;
- conteúdo de evidências.

O que é necessário para a manutenção, mas restrito, está em documentação
interna da TI, fora do repositório.

## 1. Resumo executivo

- **Produção (registro de 16/12/2026):**
  - API no commit `bcd5f80`, com o banco no Alembic `u9m8e7r6g5e4`;
  - frontend **v1.25.2** (`574e0d1`);
  - `EQUIPAMENTO_POR_EMPRESA` **desligada**;
  - deploy manual.
- **No frontend, main ≠ produção.** Desde a v1.23.0, as releases de frontend
  são montadas por cherry-pick na linha `release/*`, **sem incorporar a main**.
  Algumas telas que estão na `main` **não** foram publicadas (seção 4.4).
- **No backend, a main está um passo à frente da referência implantada.** Em
  `dbc6069` (16/12), a pasta `backend/` era idêntica à de `bcd5f80` (`git diff`
  vazio). Desde a PR #156 (17/12), a `main` tem a mais:
  - a correção de USER-LASTLOGIN-01;
  - a versão 1.25.2.

  Não há confirmação de que essas duas mudanças estejam implantadas. Mesmo onde
  o código-fonte é igual, isso não garante igualdade de imagem executada, de
  configuração nem de variáveis de ambiente.
- **CI da main:** falhou em `dbc6069` (16/12) por um advisory novo numa
  dependência de desenvolvimento do frontend (seção 6). A atualização do vite
  foi integrada em 17/12 pela PR #156. O CI pós-main de `7640608` passou.
- **Recuperação:**
  - backend, **só** `943ccfb` (`recovery/ece01-pos-u9m8-r09`);
  - frontend, `release/v1.25.1`.
  - Voltar a API para uma imagem que não conhece `u9m8e7r6g5e4` **impede a API
    de subir** (seção 5).
- **Prontas e não ativas:**
  - MFA para a equipe;
  - aceite obrigatório da Política;
  - assistente de IA completo com LLM;
  - equipamentos por empresa.
  - Nenhuma deve ser ligada sem autorização (seção 9.14).
- **Contribuição posterior ao ciclo encerrado em 16/12:** a PR #156, do Welton,
  foi integrada em 17/12, sem publicação confirmada (seção 7).

## 2. Estado de referência

| Item | Valor | Fonte e conferência |
|---|---|---|
| Frontend em produção | v1.25.2, `574e0d141976ceb1b481362c086fbe66503d6db7` | Registro do [Changelog.md](Changelog.md) de 16/12. O SHA é a ponta de `release/v1.25.2` (conferido em 17/12) |
| Backend em produção | `bcd5f80cfd53f93a5fb753e9753ac60d137a5fb5` | Registro do Changelog.md. É a ponta de `release-candidate/ece-backend-r09` (conferido em 17/12) |
| Main | `76406081487170b3291ebb1791b746278c1e2898` | `origin/main` em 17/12: merge da PR #156. Antes era `dbc6069`, merge da PR #155 |
| Alembic | `u9m8e7r6g5e4`, head único da main | Registro para o banco; a cadeia de arquivos foi conferida em 17/12 |
| PostgreSQL de produção | 17.11 | Informação histórica de coordenação, **não remedida** |
| `EQUIPAMENTO_POR_EMPRESA` | desligada; o padrão é `False` em `backend/app/core/config.py` | Registro para o ambiente; código conferido |
| Auto-deploy | desligado | Registro |
| CodeQL pós-main | aprovado em `dbc6069` e em `7640608` | GitHub Actions, conferido em 17/12 |
| CI pós-main | **falhou** em `dbc6069`, no job Frontend, no gate de dependências. Em `7640608`, **passou** | GitHub Actions, conferido em 17/12 |

## 3. Mudanças desde agosto de 2026, por tema

- **Detalhe de cada item:**
  - entradas datadas da Parte II, até 27/10;
  - [Changelog.md](Changelog.md), nas seções `[Não publicado]` e "Registro de
    implantações — 09/12 e 16/12/2026".
- **Regras que resultaram de cada item:**
  [docs/decisoes-e-regras.md](docs/decisoes-e-regras.md).
- **Período de 28/10 a 16/12:** está no Changelog.md e nesta Parte I.

| Tema | O que mudou | Onde ler |
|---|---|---|
| Auditorias de segurança | Auditoria do backend (18 a 26/08), com todos os achados corrigidos. Auditoria nova em 01/09, com correções em produção no mesmo dia. Auditoria completa em out/2026, que originou as frentes F1-A a F2-A1 | Parte II, 18/08 a 26/08 e 01/09 |
| CI | O CI estava parado desde 06/08 e foi recuperado em 19/08. Ganhou o gate de dependências por advisory (02/09), o CodeQL, laboratórios manuais em PostgreSQL 17 e o E2E manual, que fechou com 67 aprovados, 0 falhas e 0 flaky (09/12) | Parte II, 19/08 e 02/09; `.github/workflows/` |
| Autenticação e MFA | Correção do bcrypt nos endpoints de senha. Segundo fator TOTP para a equipe, com adesão voluntária e segredo cifrado. Senha errada deixou de recarregar a tela ou deslogar (F1-B-01) | Parte II, 18/08 e 26/08 (tarde); decisões, "Segundo fator (TOTP)" |
| Recuperação de senha | A tela não afirma mais que o e-mail foi enviado. A resposta é neutra para e-mail inexistente. Cada pedido fica rastreável no log | Changelog.md, `[Não publicado]` e v1.24.1 |
| Usuários, hierarquia e último administrador | Só o admin altera contas da equipe. Nunca ficam zero admins ativos, com trava concorrente que devolve 409 (F1-A, PR #98) | Parte II, 27/10; decisões, "Permissões" |
| LGPD e consentimento | Prova de aceite append-only. Aceite obrigatório da Política, inerte (PR #97). A conta criada pela equipe nasce sem consentimento, e o titular consente pelo próprio perfil (PR #140) | Changelog.md; decisões, "LGPD" |
| Anonimização | A conta anonimizada é terminal (ANON-01, PR #96). ANON-02 e ANON-03 continuam pendentes | Decisões, "Anonimização: achados fora da ANON-01" |
| Design system e acessibilidade | Tokens, primitivos e catraca de contraste (02/09 a 08/09). As 22 telas foram migradas. As telas de autenticação ficaram com contraste mínimo de 4,75:1 nos dois temas (v1.24.1) | Parte II, 02/09 a 09/09; `docs/design-system-migration/` |
| SLA em horas úteis | O SLA passou a medir a conversa, não o clique (20/08). O relógio conta horas úteis, com feriados. A prioridade é definida na triagem | Parte II, 20/08, 10/09, 22/09 e 23/09; decisões, "SLA" |
| Extensão e pausa de SLA | Prorrogação de 1, 3, 5, 15 ou 30 dias úteis (`ticket_sla_extensions`). O prazo efetivo passou a valer no painel e nos relatórios | Parte II, 23/09 |
| Estouro numérico (BIGINT) | `sla_total_paused_ms` estourava o int32 em pausas acima de cerca de 24,8 dias, e o chamado não fechava. A migration `t1c2l3o4s5e6` e o modelo passaram para `BigInteger`. Hotfix implantado em 09/12 e reconciliado na main (PR #145) | Changelog.md; seção 5 |
| Telefonia | Integração com a central telefônica, fora do modo inerte desde out/2026. A gravação depende de política | Parte II, 02/10; [docs/proposta-politica-gravacao-de-chamadas.md](docs/proposta-politica-gravacao-de-chamadas.md) |
| Outbox de e-mail | Outbox durável com retentativa e worker (Fase 3A, 29/09; migrations `ae3cf7068dd6` e `c8b8d6994fae`) | Changelog.md v1.19.0, "O que ficou deliberadamente fora" |
| Chat em tempo real, Redis e WebSocket | Backplane Redis para mais de um worker (27/08). Histórico por cursor e envio idempotente (F1-B-04a). Sequência de mensagens por chamado (F1-B-04c). A API ainda roda com `--workers 1` (`backend/start.sh`) | Parte II, 27/08; decisões, "Chat em mais de um worker" |
| Datas, horários e lados da conversa | Data e hora completas em cada mensagem, separador quando o dia muda, equipe e cliente em lados opostos (v1.25.1) | Changelog.md, registro de implantações |
| Equipamentos e empresas | Empresa com fonte única (24/08). ECE-01: equipamento compartilhado por empresa, implantado com a flag desligada | Parte II, 24/08; Changelog.md, ECE-01 |
| Anexos e fotos | Anexos na conversa, visualizador e ZIP. A foto de perfil exibida a terceiros (Fase 3B) depende da Política | Changelog.md; decisões, "Anexos do chamado" e "Armazenamento de arquivos" |
| Biblioteca e agenda | A biblioteca chegou inteira à tela (14/09). Evento novo da agenda abre com hora. As listas nativas foram trocadas pelo SelectMenu | Parte II, 10/09 e 14/09; `git log --grep SelectMenu` |
| Exportações | CSV e PDF baixam de verdade (F1-C-01a, PR #107). Proteção contra injeção de fórmula no CSV (PR #110). Períodos de calendário em Recife (F1-B-03) | Changelog.md; `docs/sessoes/` |
| Erros HTTP, CORS e correlação | Contrato de erros e ErrorBoundary (F1-B-02). O 500 não tratado passou a sair com CORS. Mensagem fixa do front para 5xx (v1.25.2). Correlação de log por requisição | Parte II, 26/08 (noite); decisões, "Contrato de erros da API" |
| Dependências | Atualizações de segurança no front (dompurify, react-router, ws, typescript-eslint, semver) e no back (pyasn1). Baseline de advisories aceitos em `.github/dependencias-conhecidas.toml` | Changelog.md v1.23.3 e v1.24.1 |
| Testes e mutação | Cobertura do backend acima do gate de 80% (cerca de 94% em dez/2026). Regras de negócio provadas por mutação. E2E realinhado à interface (PR #136) | Decisões, "Testes" |
| Laboratórios de homologação | Workflows manuais: migrations em PG17, hotfix de SLA, reconciliação SLA × ECE-01, recuperação do chat e da ECE-01, chat com Redis real e release de frontend | `.github/workflows/ensaio-*.yml` e `homologacao-*.yml` |
| Implantação e recuperação | Deploy manual, um serviço por janela, com backup verificado antes de migration e referência de recuperação nomeada | Changelog.md, registro de implantações; seção 5 |
| Custódia de evidências | Relatórios, capturas e manifestos SHA-256 guardados fora do repositório, com acesso restrito à TI | Seção 11 |
| Gestão de releases | Linha `release/*` por cherry-pick, versionamento em `changelog.ts` e laboratório de homologação do frontend | Seção 9.11 |
| Protocolo durável | O protocolo do chamado sai de um contador por ano (`0a17fd87823c`), não de `max()+1` | Parte II, 07/10 |
| Exclusões e vínculos | Exclusão segura de grupos e empresas (F1-D1, PR #108). Vínculo seguro entre cliente e empresa (F2-A1, PR #109) | [docs/notas-f1d1-exclusao-grupos-empresas.md](docs/notas-f1d1-exclusao-grupos-empresas.md), [docs/notas-f2a1-vinculo-cliente-empresa.md](docs/notas-f2a1-vinculo-cliente-empresa.md) |
| Assistente de IA (Helô) | Triagem e base de conhecimento. Um único provedor de LLM | Parte II, 10/09 e 11/09; decisões, "Base da Helô" |
| Acesso ao banco | O banco estava exposto e foi fechado ao público (medido em 07/10/2026) | [docs/fechar-banco-para-a-internet.md](docs/fechar-banco-para-a-internet.md) |

## 4. Situação das funcionalidades

**Distinções usadas nesta seção:**
- **Merge não é deploy.** Estar na `main` não põe nada no ar.
- **Deploy não é ativação.** Código no ar com a flag desligada não funciona para
  o usuário.
- **Três níveis de validação:**
  - **automatizada:** testes unitários, de integração, por mutação e E2E;
  - **homologação:** laboratório ou ambiente isolado, sem produção;
  - **validação produtiva:** feita em produção, quase sempre só leitura e com
    limites declarados.

### 4.1 Em produção e ativas (registro de 16/12)
- Autenticação com recuperação de senha de resposta neutra (v1.24.1).
- Telas de autenticação com contraste corrigido nos dois temas (v1.24.1).
- Consentimento LGPD dado pelo titular no perfil; a conta criada pela equipe
  nasce sem consentimento (API e v1.24.1).
- Chat com data, hora, separadores e lados corretos (v1.25.1).
- Mensagem fixa para erros 5xx no frontend (v1.25.2).
- Filtros de prioridade e categoria inválidos respondem 422 com as opções
  válidas, e o 500 sai com CORS (API).
- Correção do estouro BIGINT do SLA (API).
- Edição de chamado sem perder equipamentos (v1.23.1).
- Categorias corrigidas (v1.23.2).
- Dependências de segurança do frontend (v1.23.3 e semver 7.8.6).
- O que já estava na v1.23.0 (29/10/2026). Ver o Changelog.md e o
  `changelog.ts`.

### 4.2 Em produção com validação parcial
- **Recuperação de senha e consentimento.**
  - Validação produtiva: feita com conta sintética, depois desativada.
  - Não exercitados em produção:
    - autocadastro;
    - estado de sucesso da confirmação de e-mail;
    - tokens expirados ou recusados.
- **Chat (v1.25.1).**
  - Validação produtiva: só leitura.
  - Não houve teste em aparelho físico, e a chegada de mensagem nova pelo
    WebSocket não foi exercitada em produção.
  - Os dois pontos estão cobertos por teste automatizado e por homologação com
    Redis real.
- **Erros 5xx (v1.25.2).**
  - Nenhum 500 foi provocado em produção.
  - Validação automatizada: teste unitário e mutação.
- **Equipamentos por empresa, com a flag desligada.**
  - Validação produtiva só de leitura, da parte da equipe.
  - O escopo do cliente **não** foi validado.

### 4.3 Implantadas com flag desligada ou inativas
| Funcionalidade | Situação | O que precisa para ativar |
|---|---|---|
| Equipamento por empresa (ECE-01) | Backend no ar com `EQUIPAMENTO_POR_EMPRESA=False`. A interface da ECE-01 **não** está no frontend publicado (4.4) | Preparação cadastral dos equipamentos e clientes por empresa, decisão sobre o histórico, validação do escopo do cliente, publicação do frontend e autorização |
| Aceite obrigatório da Política (PR #97) | Código no ar e inerte: `LGPD_EXIGE_REACEITE=False` | Decisão de LGPD e autorização |
| MFA (TOTP) para a equipe | Código na API. Só fica disponível com `MFA_SECRET_ENCRYPTION_KEY` no ambiente, e a adesão é voluntária. **O uso em produção não foi confirmado** | Ver decisões, "Segundo fator (TOTP)". Trocar a chave depois torna ilegíveis os segredos já cadastrados |
| Assistente de IA completo com LLM | Registro de set/2026: modo triagem, com o LLM desligado. Os padrões são `HELO_ENABLED=False` e `HELO_MODO=triagem` | Documento de LGPD e base de manuais publicada. Ligar é uma decisão, não um padrão |
| Foto de perfil para terceiros (Fase 3B) | Mesclada; a opção fica indisponível enquanto não houver Política vigente | Política de Privacidade vigente |

### 4.4 Integradas na main, sem publicação no frontend
Conferido em 17/12: estas PRs **não** estão na base da v1.23.0 e não foram
levadas por cherry-pick à linha `release/*`. A parte **backend** delas está no
código da referência implantada (seção 1). A parte **frontend** não foi
publicada. O [Changelog.md](Changelog.md) traz um quadro com a mesma conferência,
item por item, em "Situação em 17/12/2026: o que destas seções já está no ar".

- F1-B-01: interface do login com senha errada (PR #101).
- F1-B-02: ErrorBoundary na raiz e ajustes de tela (PR #102). Publicação
  **parcial**: o `apiError.ts` está no ar desde a v1.23.2.
- F1-B-03b: períodos e blocos independentes nos dashboards (PR #104).
- F1-C-01a: download real de CSV e PDF (PR #107).
- F1-D1: interface da exclusão segura de grupos e empresas (PR #108).
- ECE-01: interface de equipamentos compartilhados (PR #117).
- Parte das atualizações de dependências do front (PRs #126 e #127). A v1.23.3
  levou o próprio conjunto.
- PR #156 (17/12): AUTH-AUTOFILL-01 no front, vite 6.4.6 e alinhamento da
  versão. A parte de backend da mesma PR, USER-LASTLOGIN-01, também não tem
  implantação confirmada.

Para conferir um item:

```bash
git log --no-merges --oneline --cherry-pick --right-only origin/release/v1.25.2...origin/main -- frontend
```

Um cherry-pick com ajuste aparece na lista mesmo estando na release. Confira o
conteúdo antes de concluir.

### 4.5 Implementadas só localmente
- Podem existir branches e worktrees locais de laboratório, de candidatas ou de
  ensaio. **Não** conte com elas: o que não está no remoto não existe para a
  equipe.
- A PR #143 é um laboratório marcado "NÃO INTEGRAR".

### 4.6 Pendentes
- RS-02: recusar o pedido de recuperação de senha com o worker de e-mail
  desligado.
- ANON-02 e ANON-03.
- Backfill da empresa do cliente e do equipamento. São scripts avulsos e nunca
  foram executados em dados reais.
- Reconciliar a seção `[Não publicado]` do Changelog.md. O quadro de 17/12 já
  indica o que está no ar, mas continua a dívida de reconciliação das seções
  antigas (v1.15.0 a v1.18.0), registrada no próprio arquivo.
- Os itens das seções 6 e 7.

### 4.7 Propostas não implementadas
- [Política de gravação de chamadas](docs/proposta-politica-gravacao-de-chamadas.md).
- [Política de foto para outras pessoas](docs/proposta-politica-foto-para-outras-pessoas.md).
- Mais de um worker na API em produção: o backplane existe, mas a subida é por
  estágio.
- Dívidas com gatilho: decisões, "Dívidas com gatilho".

## 5. Banco de dados, migrations e recuperação

### 5.1 Estado das migrations
- São 54 arquivos em `backend/alembic/versions/`.
- O **head único** é `u9m8e7r6g5e4`, uma revision de merge vazia que junta:
  - `t1c2l3o4s5e6`, o BIGINT do SLA;
  - `o1j2k3l4m5n6`, a ECE-01.

```
... k7f8g9h0i1j2 (desfecho da chamada)
  → 0a17fd87823c (contador durável de protocolo)
  → l8g9h0i1j2k3 (exibição da foto a terceiros)
  → m9h0i1j2k3l4 (idempotência do envio no chat)
  → n0i1j2k3l4m5 (sequência das mensagens por chamado)
      ├→ o1j2k3l4m5n6 (empresa do equipamento, ECE-01)
      └→ t1c2l3o4s5e6 (sla_total_paused_ms INTEGER → BIGINT)
  → u9m8e7r6g5e4 (merge, com upgrade e downgrade vazios)
```

### 5.2 Mudanças relevantes de schema
- **BIGINT do SLA (`t1c2l3o4s5e6`).**
  - O tipo da coluna e o tipo no **modelo** andam juntos. O asyncpg gera o
    parâmetro a partir do tipo do modelo, então com o modelo em `Integer` o
    valor estoura mesmo com a coluna em BIGINT.
  - O downgrade recusa valores acima do int32.
- **ECE-01 (`o1j2k3l4m5n6`).**
  - Aditiva: `equipments.company_id` e a marca de "sem empresa por decisão".
  - O downgrade **aborta** se já houver equipamento com empresa ou com essa
    marca.
  - Reverter a imagem não desfaz a migration.
- **Integridade referencial.**
  - Excluir uma empresa que tem equipamento dá 409, mesmo com a flag
    desligada.
  - As exclusões de grupos e empresas são seguras (F1-D1).
  - Excluir uma conta que tem histórico é delicado: ver
    [docs/runbook-conta-nova-mesmo-email.md](docs/runbook-conta-nova-mesmo-email.md).
- **Backfill nunca vai em migration.** Correção de dado histórico vai em script
  avulso, em `backend/scripts/`, rodado à mão.

### 5.3 Trava contra banco remoto
- `backend/alembic/env.py` chama `exige_alvo_liberado()`, de
  `backend/app/utils/migrations.py`, **antes** de conectar.
- Alvo fora de `localhost`, `127.0.0.1` e `::1` exige
  `ALEMBIC_ALVO_REMOTO_LIBERADO`, e só o `backend/start.sh` (dentro do
  contêiner) define essa variável.
- **Scripts avulsos e `psql` não têm trava.** Antes de qualquer um, confira o
  alvo:

  ```bash
  cd backend && python -c "from app.core.config import get_settings; print(get_settings().database_url.rsplit('@', 1)[-1])"
  ```

### 5.4 Migrations rodam no boot
- O `backend/start.sh` roda, nesta ordem:
  1. `alembic upgrade head`;
  2. `python -m app.seeds`;
  3. `uvicorn --workers 1`.
- **Toda implantação de API com migration nova altera o banco de produção no
  boot.**
- Política do caminho de volta: decisões, "Migrations: a política do caminho de
  volta" (8 regras medidas).

### 5.5 Backup e recuperação
1. Fazer backup do banco **antes** de toda implantação com migration, e
   verificar o backup. O procedimento operacional e os acessos ficam com a TI,
   fora deste repositório.
2. Ensaiar a cadeia de migrations, a restauração e a recuperação nos
   laboratórios PG17:
   - `ensaio-migrations-pg17.yml`;
   - `ensaio-recuperacao-ece01.yml`;
   - `ensaio-reconciliacao-sla-ece01-pg17.yml`.

   Eles rodam só por disparo manual, sem secrets e sem tocar produção.
3. Conferir contagens antes e depois, e validar só por leitura.
4. Registrar no Changelog.md uma referência de recuperação **nomeada** para
   cada implantação.

### 5.6 ⚠️ Compatibilidade entre imagem e banco
> **Voltar a API para uma imagem que não contém a revision atual do banco
> impede a API de subir.** O `start.sh` roda `alembic upgrade head` com
> `set -e`. Se o banco está numa revision que a imagem não conhece ("Can't
> locate revision"), o contêiner não sobe. Isso foi medido em 03/11/2026 e vale
> para qualquer migration nova.

Há duas saídas seguras:

| Saída | Quando usar |
|---|---|
| (a) `alembic downgrade <revision>` **ainda com a imagem nova**, e só depois subir a anterior | Downgrade que preserva dado e foi testado |
| (b) Imagem de recuperação que **contenha** os arquivos de migration do head atual | Caso das referências abaixo |

**Na revision de merge `u9m8e7r6g5e4`, `alembic downgrade -1` falha com
"Ambiguous walk".** Sempre nomeie a revision de destino.

### 5.7 Referências de recuperação (conferidas em 17/12)
| Camada | Referência | Compatibilidade com o banco em `u9m8e7r6g5e4` |
|---|---|---|
| Backend | `943ccfb6e207695bd69a9d95ebeed2af4055d4cf`, `recovery/ece01-pos-u9m8-r09`, PR #149 em rascunho "NÃO INTEGRAR" | **Compatível.** Contém os arquivos `o1j2`, `t1c2` e `u9m8`, mais as correções da API, sem o código da ECE. É a **única** recuperação válida |
| Backend, **proibidas** | `60e67ae` e `1dff26c` | **Incompatíveis.** Não têm `o1j2` nem `u9m8`; a API não sobe |
| Frontend | `7b5770bd1d0ef544cf88543cc14e5b2692ac45c1`, `release/v1.25.1` | Não depende do banco. Antes dela vêm `release/v1.24.1` e `release/v1.23.3` |

**Referências históricas.** Não use nenhuma destas com o banco atual sem estudar
antes:
- `recovery/sla-pre-hotfix-t1c2`: modo degradado, com o defeito do int32;
- `recovery/ece01-pre-feature-o1j2`;
- `release/api-prod-94e2037`;
- `release/v1.22.0` a `release/v1.23.2`;
- `hotfix/sla-total-paused-bigint`;
- `release-candidate/opsfix-backend-r06` (PR #146);
- `release-candidate/ece-backend-r09` (PR #148), que é a referência
  **implantada**;
- `release-candidate/v1.25.2-opsfix`.

**Nenhuma operação de recuperação foi executada para escrever este guia.**

## 6. Segurança de dependências

**SEC-DEP-02: Vite (servidor de desenvolvimento)**

| Campo | Valor |
|---|---|
| Advisory | GHSA-p4f5-76q4-ffq7, crítico, afeta o **servidor de desenvolvimento** do Vite |
| Versão na `main` | vite **6.4.6** desde 17/12 (PR #156). Até `dbc6069` era 6.4.5 |
| Versão na `release/v1.25.2` (publicada) | vite 6.4.5, `devDependency` |
| Efeito | O CI pós-main de `dbc6069` falhou no gate de dependências |
| Situação por escopo | **`main`:** correção integrada, e o CI pós-main de `7640608` passou no gate de dependências. **Releases futuras:** a composição ainda precisa ser verificada, porque a linha `release/*` herda o vite 6.4.5. **Exceção:** não há nenhuma em `.github/dependencias-conhecidas.toml`. A pendência não está encerrada enquanto as releases futuras não forem verificadas |

- **Avaliação anterior de exposição** (registro de 16/12, não remedida):
  - o frontend de produção é servido como arquivos estáticos por nginx (ver
    `frontend/Dockerfile`);
  - o servidor de desenvolvimento do Vite não roda em produção;
  - o risco recai sobre ambientes que rodam `npm run dev` com a porta exposta,
    como máquinas de desenvolvimento.
  - Isso **reduz** a exposição. Não prova que o risco é zero.
- **PRs antigas:** uma PR criada a partir de uma `main` anterior a 17/12 ainda
  pode falhar no job Frontend por esse alerta. Leia a causa da falha antes de
  concluir que a PR quebrou algo.
- **Releases futuras do frontend:** uma release montada sobre a linha
  `release/*` precisa levar o vite corrigido, senão o gate do laboratório volta
  a falhar.

**Outras dependências:** o gate do CI e a baseline
`.github/dependencias-conhecidas.toml` são a fonte de verdade.

## 7. Pendências e achados

**Classificação usada:**
- **achado:** observado, ainda não provado como defeito;
- **hipótese:** causa provável;
- **defeito comprovado:** reproduzido;
- **demanda autorizada:** tem demanda registrada ou autorização.

| Item | Classe | Situação |
|---|---|---|
| Chamado de cliente afetado pelo estouro do SLA | Defeito comprovado | A correção BIGINT está implantada. O encerramento efetivo do chamado não foi confirmado. A conferência deve ser feita pela interface, respeitando o estado operacional real, sem escrita direta no banco |
| AUTH-AUTOFILL-01 | Achado, não impeditivo | O navegador preenche os dados de quem está logado no modal "Novo usuário". Correção do Welton **integrada** na `main` (PR #156). **Publicação não confirmada** |
| USER-LASTLOGIN-01 | Achado, não impeditivo | `last_login` fica vazio depois de um login bem-sucedido. Correção do Welton **integrada** na `main` (PR #156). **Implantação não confirmada** |
| CHAT-RECON-01 | Achado | Uma mensagem enviada durante a queda do socket só aparece depois de recarregar a página. É comportamento antigo |
| Preparação cadastral da ECE-01 | Demanda futura | Antes de ligar a flag: associar equipamentos e clientes às empresas e decidir sobre o histórico |
| Outros achados | — | Achados de segurança e de infraestrutura ainda não tratados estão na documentação interna da TI, e não neste repositório público |

**PR #156 (Welton):**
- É uma contribuição **posterior** ao encerramento do ciclo de entregas do
  Rickelme em 16/12/2026.
- **Situação:** **integrada** na `main` em 17/12/2026, com o merge
  `7640608`.
- **Conteúdo:**
  - correções de AUTH-AUTOFILL-01 e USER-LASTLOGIN-01;
  - vite 6.4.6;
  - alinhamento da versão da `main` com a v1.25.2 publicada (`changelog.ts` e
    `backend/app/__init__.py`);
  - um quadro no Changelog.md com o que já está no ar.
- **Checks:** na head final, todos os checks da PR passaram.
- **Integrada ≠ publicada:** as correções só chegam ao usuário com uma release
  de frontend e uma implantação da API. Até a última consulta, não havia
  confirmação de nenhuma das duas.

## 8. Demandas

- As demandas do HelpHS ficam no sistema interno de tarefas da empresa.
- O estado das demandas, o backlog e as exceções administrativas registradas
  estão na documentação interna da TI.
- Este guia não reproduz números de cartões nem métricas administrativas.

## 9. Guia prático de manutenção

### 9.1 O que ler primeiro
1. Esta Parte I.
2. [Changelog.md](Changelog.md), seção "Registro de implantações — 09/12 e
   16/12/2026".
3. [docs/decisoes-e-regras.md](docs/decisoes-e-regras.md), sobretudo:
   - "Migrations: a política do caminho de volta";
   - "Formato do código";
   - "Testes";
   - "⚠️ O `.env` de desenvolvimento aponta para produção".
4. [desenvolvimento-local.md](desenvolvimento-local.md) e
   [README.md](README.md).

### 9.2 Preparar o ambiente local
Comandos de `desenvolvimento-local.md` (rota A, com Docker):

```bash
cd backend
docker compose -f docker-compose.dev.yml up -d   # postgres, redis, minio, clamav, mailpit
cp ../.env.example .env                          # ajuste DATABASE_URL/REDIS_URL para localhost
pip install -r requirements-dev.txt
python -m alembic upgrade head && python -m app.seeds
python -m uvicorn app.main:app --port 8001 --reload
```

```bash
cd frontend && npm ci && npm run dev
```

- **Backend na porta 8001:** é a porta que o proxy do Vite espera.
- **Divergência de porta do frontend:**
  - `frontend/vite.config.ts` (com `strictPort`) e o README usam **5190**;
  - `desenvolvimento-local.md` e `frontend/README.md` ainda dizem 5173;
  - vale o `vite.config.ts`.
- **Rota B, sem Docker:** usa `pgserver` e `backend/scripts/mini_redis.py`,
  também descrita em `desenvolvimento-local.md`.
- **Alvo do banco:** confira antes de qualquer script (comando na seção 5.3).
  Nunca rode `alembic upgrade` nem `python -m app.seeds` contra produção.

### 9.3 Referência correta de desenvolvimento
| Tipo de mudança | Ponto de partida |
|---|---|
| Nova alteração | `origin/main` atualizada (`git fetch` antes) |
| Correção que precisa ir ao ar no frontend | A `release/*` vigente, com a mesma correção levada também à `main`. A `main` tem frontend que não está no ar |
| Correção que precisa ir ao ar no backend | Confira antes: `git diff --stat <sha-implantado> origin/main -- backend`. A igualdade de código não dispensa conferir configuração e imagem |

- **Fluxo de integração:** siga o que foi combinado com a equipe. O detalhe
  está na documentação interna.
  - Rode localmente os mesmos passos do CI antes do push (seção 9.4).
  - Não conte com barreira automática.
- **Worktree própria para integrar:** prefira, porque árvores de trabalho
  compartilhadas costumam ter arquivos de terceiros em stage.

### 9.4 Testes
```bash
cd backend  && pytest                # gate de 80% de cobertura
cd frontend && npm test              # Vitest
cd frontend && npm run typecheck     # tsc -b
cd frontend && npm run lint          # eslint
cd frontend && npx playwright test   # e2e — exige backend na 8001
python .github/scripts/verifica_dependencias.py   # auditoria de dependências
```

**Passos do CI (`.github/workflows/ci.yml`), para rodar antes do push:**
- Backend:
  1. `ruff check .`
  2. `black --check .`
  3. `mypy app`
  4. `pytest --tb=short`
  5. `python .github/scripts/verifica_dependencias.py --lado backend`
- Frontend:
  1. `npm run lint`
  2. `npx tsc -b`
  3. `npm run test`
  4. `npm run build`
  5. `python3 .github/scripts/verifica_dependencias.py --lado frontend`

**Cuidados:**
- **Use `tsc -b`.** `tsc -p .` e `tsc --noEmit` não checam nada nesse tsconfig e
  dão falso verde.
- **Formatação.** As regras do projeto, em decisões, "Formato do código", dizem
  que o `black` formata e o `ruff` só faz lint.
  - O `.pre-commit-config.yaml` inclui o hook `ruff-format`, que **diverge**
    dessa regra. Siga a regra documentada e não rode `ruff format`.
  - A divergência está registrada e não foi corrigida.
  - Também não rode `npm run format` (`prettier --write`) no projeto inteiro,
    porque polui o diff.
- **Testes de agregação** usam Postgres real, via `pgserver` ou
  `TEST_POSTGRES_URL`.
- **E2E completo:** roda pelo workflow `e2e.yml`, só por disparo manual.

### 9.5 Skills do projeto (`.claude/skills/`)
| Skill | Quando usar |
|---|---|
| `help-commit-review` | Antes de `git commit` ou de push: mensagem, coesão do diff e sincronia entre model, migration e front |
| `help-code-review` | Revisão geral antes do commit, delegando às skills específicas |
| `help-endpoint-review` | Ao criar ou alterar um endpoint em `backend/app/routers/` |
| `help-migration-check` | Ao mudar `models.py` ou antes de um deploy com migration |
| `help-security-audit` | Ao mexer em autenticação, CORS, config, upload ou markdown da base |
| `help-test-review` | Para achar lacunas de teste |
| `help-env-check` | Ao mexer em `config.py`, em variáveis `VITE_*` ou nos composes |
| `help-changelog-update` | Ao preparar uma versão: atualiza o `changelog.ts` |
| `help-pr-description` | Para gerar a descrição da PR, com migrations, variáveis e ordem de subida |
| `help-deploy-check` | Checklist pré-deploy; nunca executa o deploy |
| `help-refactor` | Propostas de refatoração, sem alterar nada sem aprovação |

### 9.6 Iniciar uma alteração
1. Faça `git fetch` e crie a branch a partir de `origin/main`, ou da
   `release/*` se for correção que vai direto ao ar.
2. Para regra de negócio, escreva o teste antes (TDD). Prove por mutação que o
   teste falha sem a cláusula.
3. Se um indicador muda de sentido (SLA, conformidade, contagem), escreva a
   proposta e combine **antes** do código.
4. Faça a correção (`fix`) e a documentação (`docs`) em commits separados.

### 9.7 Revisar migrations
- Use a skill `help-migration-check` e as 8 regras de decisões, "Migrations: a
  política do caminho de volta".
- `alembic heads` deve mostrar **um** head. Depois de juntar ramos, crie a
  revision de merge.
- Teste o downgrade de verdade, porque exit 0 não prova nada
  (`tests/test_migrations_postgres.py`).
- Se mudar o tipo de uma coluna, mude também o modelo (seção 5.2).
- Ensaie em PG17 (`ensaio-migrations-pg17.yml`) quando a migration for para
  produção.

### 9.8 Verificar dependências
```bash
cd backend  && pip install pip-audit && python ../.github/scripts/verifica_dependencias.py
cd frontend && npm ci && python ../.github/scripts/verifica_dependencias.py
```

- **Formato da exceção:** vai em `.github/dependencias-conhecidas.toml`, por
  advisory, com `motivo`, `remover_quando` e `classe`.
- **Classes:** `nao_aplicavel`, `mitigado_na_aplicacao`,
  `mitigado_por_configuracao` ou `aceito_com_prazo`.
- **Em `nao_aplicavel`:** cite o comando que provou que o código é
  inalcançável.
- **Aprovação:** TI/Dev, na revisão da PR.

### 9.9 Preparar uma PR
- Use a skill `help-pr-description`.
- Destaque migrations, variáveis novas e a ordem de subida.
- Uma PR que **não** deve ser integrada leva "NÃO INTEGRAR" no título e fica em
  rascunho, como as #146, #148 e #149.

### 9.10 Verificar os checks
- **Checks esperados:**
  - CI: Backend (Python) e Frontend (Node);
  - CodeQL: Analyze python e javascript-typescript;
  - GitGuardian.
- **Antes de confiar num verde,** confira que o check testou o commit certo.
  Já aconteceu de o CI testar uma merge ref antiga.
- **Para ler a causa de uma falha:**

  ```bash
  gh run view <id> --log-failed
  ```

### 9.11 Preparar uma release (frontend)
1. Parta da `release/*` anterior e aplique os commits por cherry-pick.
2. Faça o commit de versionamento ("chore: versionamento da release vX.Y.Z").
3. Atualize o `frontend/src/data/changelog.ts` com a skill
   `help-changelog-update`.
   - `APP_VERSION` é a fonte da versão.
   - O backend acompanha em `backend/app/__init__.py`.
   - O teste `test_a_versao_do_backend_acompanha_a_versao_do_produto` confere os
     dois.
4. **Não date versão no futuro.** O teste `changelog.test.ts` reprova data
   posterior ao dia em que roda.
5. Homologue no laboratório `homologacao-release-frontend.yml`.
6. Registre a implantação no Changelog.md, no formato da tabela "Registro de
   implantações".

**Versões do changelog conferidas em 17/12:**
- o `changelog.ts` da `main` vai até a **v1.25.2**, que é o `APP_VERSION`, e o
  backend está em `1.25.2`; isso desde a PR #156, porque antes a `main` parava
  na v1.23.0;
- as versões de v1.23.1 a v1.25.2 nasceram nas branches `release/*`;
- a v1.24.0 e a v1.25.0 foram preparadas e **não** foram implantadas.

### 9.12 Identificar a versão em produção
- **Frontend:**
  - versão no rodapé ou no "O que há de novo?";
  - nome do bundle `index-*.js`;
  - `Last-Modified` do `index.html`.
- **Backend:**
  - commit ou imagem implantada no painel de implantação;
  - revision do Alembic, lida com papel de leitura.

Compare sempre com a tabela do Changelog.md. **Não presuma.** Meça e registre
como mediu.

### 9.13 Avaliar a necessidade de rollback
1. Confirme o sintoma e se ele veio da última implantação.
2. **Frontend:** voltar para a `release/*` anterior não depende do banco.
3. **Backend:** veja se a implantação teve migration.
   - **Sem migration:** a imagem anterior serve, se conhecer a revision atual
     do banco.
   - **Com migration:** siga a seção 5.6. Hoje, só `943ccfb`.
4. Faça backup antes de qualquer downgrade. Downgrade é rollback de
   **estrutura**; dado só volta pelo backup.
5. Rollback é ação de produção e exige autorização explícita de quem responde
   pelo sistema.

### 9.14 Não ativar sem autorização
| Item | Flag ou variável |
|---|---|
| Equipamento por empresa | `EQUIPAMENTO_POR_EMPRESA` |
| Aceite obrigatório da Política | `LGPD_EXIGE_REACEITE` |
| Assistente de IA completo e LLM | `HELO_ENABLED` e `HELO_MODO=completa`, mais a chave do provedor |
| MFA | `MFA_SECRET_ENCRYPTION_KEY` |
| Confirmação de e-mail | `EMAIL_VERIFICATION_ENABLED` |
| Mais de um worker na API | `--workers` em `backend/start.sh` |
| Foto para terceiros | depende da Política |
| Gravação de chamadas | depende da Política |

### 9.15 Branches só de recuperação ou referência
- **Não integre, não apague e não reescreva:**
  - `recovery/*`;
  - `release-candidate/*`;
  - `release/*`;
  - `hotfix/sla-total-paused-bigint`;
  - as PRs #146, #148 e #149;
  - o laboratório da PR #143.
- **As branches `release/*` são a fonte de verdade do frontend publicado.**

## 10. Erros de processo que não devem se repetir

1. **Tratar merge como deploy,** ou a main como espelho do frontend em produção.
2. **Tratar igualdade de código-fonte como igualdade de ambiente.**
3. **Planejar rollback de imagem sem olhar a revision do banco.** "O código
   antigo ignora a coluna nova" estava errado (seção 5.6).
4. **Recuperar com `60e67ae` ou `1dff26c`** depois da `u9m8`.
5. **Usar `alembic downgrade -1` em revision de merge.** Nomeie o alvo.
6. **Pôr backfill dentro de migration.** Use script avulso.
7. **Rodar script ou `psql` sem medir o alvo do banco.** Árvores locais já
   apontaram para produção.
8. **Mudar a coluna sem mudar o tipo no modelo,** como no caso do BIGINT.
9. **Confiar em check verde sem conferir o commit testado.**
10. **Usar `tsc -p .` ou `--noEmit` como gate,** ou rodar `ruff format` e
    `prettier --write` no projeto todo.
11. **Datar versão no futuro no `changelog.ts`.**
12. **Agir no painel de produção sem autorização explícita.** Já houve uma
    implantação indevida, revertida no mesmo dia. Desde então, cada ação em
    produção tem autorização específica e registro prévio.
13. **Afirmar estado de ambiente sem medir.** Escreva como e quando mediu.
14. **Colocar segredo ou dado sensível em documento, log ou commit.** Este
    repositório é público.
15. **Deixar a seção `[Não publicado]` do Changelog.md misturar itens já
    publicados.** Reconcilie a cada release.

## 11. Documentação complementar

**No repositório** (links conferidos em 17/12):
- [Changelog.md](Changelog.md): histórico técnico e registro de implantações.
- [docs/decisoes-e-regras.md](docs/decisoes-e-regras.md): regras de negócio,
  decisões e dívidas com gatilho.
- [desenvolvimento-local.md](desenvolvimento-local.md), [README.md](README.md) e
  [frontend/README.md](frontend/README.md).
- [docs/fechar-banco-para-a-internet.md](docs/fechar-banco-para-a-internet.md),
  um registro histórico.
- [docs/runbook-conta-nova-mesmo-email.md](docs/runbook-conta-nova-mesmo-email.md).
- [docs/candidata-pgs-ti-031-revisao-01.md](docs/candidata-pgs-ti-031-revisao-01.md):
  minuta da Revisão 01 da Política de Privacidade. **Não** foi publicada e não é
  o texto vigente.
- [docs/notas-f1d1-exclusao-grupos-empresas.md](docs/notas-f1d1-exclusao-grupos-empresas.md)
  e [docs/notas-f2a1-vinculo-cliente-empresa.md](docs/notas-f2a1-vinculo-cliente-empresa.md).
- [docs/sessoes/](docs/sessoes/): F1-B-04c, F1-C-01a e F1-C-01b.
- [docs/superpowers/specs/](docs/superpowers/specs/): desenhos de SLA, da Helô,
  do protocolo durável e de empresa e aparelho.
- [docs/design-system-migration/](docs/design-system-migration/).
- `Documentação/`: documentos originais do projeto (.docx), de abr–mai/2026.
- `.github/workflows/`, `.github/ensaio/` e `.github/homologacao-chat/`:
  laboratórios.
- `backend/scripts/`: scripts avulsos de operação. A finalidade de cada um está
  na docstring.

**Fora do repositório** (documentação interna da TI, com acesso restrito):
- evidências de auditoria, homologação, implantação e recuperação;
- procedimento de backup e de acesso ao painel de implantação;
- estado das demandas;
- achados ainda não tratados;
- documento complementar de transição.

Peça acesso à TI. Esta Parte I não depende desse material para ser entendida.

## 12. Estado desta documentação

- **Data de referência:** 17/12/2026. Os fatos de produção vão até 16/12/2026.
- **Última referência Git verificada:** `origin/main` =
  `76406081487170b3291ebb1791b746278c1e2898`, em 17/12/2026, depois do merge da
  PR #156.
- **Limitações das fontes:**
  - o estado de produção vem do registro de 16/12 e **não** foi remedido;
  - o PostgreSQL 17.11 é informação histórica não remedida;
  - a situação de MFA, do assistente de IA e da telefonia em produção vem de
    registros de ago–out/2026;
  - a seção 4.4 compara commits e PRs, e um cherry-pick adaptado pode esconder
    equivalências;
  - a entrada de 27/10 da Parte II cita `docs/auditoria-helphs/`, que **não**
    existe na `main`;
  - algumas datas da seção 3 são aproximadas ao mês.
- **Antes de qualquer alteração, confira o estado real:**
  - `git fetch`, a `main` atual, as branches `release/*` e as PRs abertas;
  - a versão em produção (seção 9.12).

  Este documento **não** é uma descrição eternamente atual do sistema.
- **Regra de atualização:** a cada entrega relevante (implantação, release,
  migration, ativação de flag ou mudança de processo):
  1. atualize as seções 1, 2, 4 e 5 desta Parte I;
  2. acrescente uma entrada datada no topo da Parte II;
  3. registre a data e a referência Git verificadas nesta seção;
  4. mantenha a regra de repositório público: nada de credenciais, endereços de
     infraestrutura, dados de clientes ou identificadores internos.

---

# Parte II — Registro datado (18/08 a 27/10/2026)

Diário original, preservado. Entradas da mais recente para a mais antiga.

## 27/10/2026 — F1-A: hierarquia de contas e último administrador

Primeira frente da auditoria de outubro (`docs/auditoria-helphs/`), com as
decisões D1–D6 aprovadas. Regras em `docs/decisoes-e-regras.md`, seção
"Contas da equipe: só o administrador gere".

⚠️ **Nada está no ar.** Branch `fix/hierarquia-de-usuarios`, commits locais,
sem push e sem PR. Sem migration.

- Só admin altera conta de técnico e de admin; técnico segue com cliente e com
  a própria conta.
- Nunca zero admins ativos: trava do quadro de admins antes do alvo, provada
  com 25 combinações concorrentes em Postgres e por mutação.
- Recusa vai para o log sem dado pessoal; aceito audita antes/depois.
- IA por usuário só em cliente (422 no resto).
- Tela de usuários esconde o que o técnico não pode e mostra a recusa do
  servidor.

⚠️ **Conflito previsto com o PR #96** (draft, anonimização terminal): os dois
mexem em `update_user_status` e `anonymize_user`. Na integração, manter a
ordem da trava (quadro de admins, depois alvo) e somar a recusa de situação de
conta anonimizada do #96.

## 07/10/2026 — Protocolo de chamado durável, antes de zerar produção

Pré-requisito da sanitização para o piloto. A auditoria só de leitura de
produção mostrou que zerar `tickets` faria o próximo protocolo voltar a
`HS-2026-0001`, porque o gerador era `max()+1` sobre os chamados que ainda
existiam. Spec em
[2026-10-07-protocolo-duravel-design.md](docs/superpowers/specs/2026-10-07-protocolo-duravel-design.md).

⚠️ **Nada está no ar.** Branch `feat/protocolo-duravel`, sem push e sem PR.
**Tem migration** (`0a17fd87823c`), que roda no boot e semeia 2026 com o
maior protocolo existente, 26 em produção. Ela tem que subir **antes** da
limpeza: apagar os chamados primeiro perderia a semente.

### O que mudou

O próximo número sai de `ticket_protocol_counters`, com o último emitido por
ano, alocado num `INSERT ... ON CONFLICT DO UPDATE ... RETURNING` que trava a
linha do ano até o commit. O maior protocolo em `tickets` virou só piso, para
o contêiner antigo e para scripts que gravam por fora.

### A corrida que existia além do reset

Medida num Postgres efêmero, com o gerador da `main`: 10 aberturas
simultâneas, 3 falharam depois das 5 retentativas; 20 simultâneas, 13
falharam. Duplicata nunca houve, porque o índice único barrava, mas quem
perdia recebia 500. Com o contador, as 10 recebem números distintos na
primeira tentativa.

---

## 02/10/2026 — A telefonia sai do inerte e chega ao cliente, e a gravação para num bloqueio

Sete frentes entre 25/09 e 02/10, da primeira ligação real até a correlação do
CDR validada em produção. Tudo o que é tela **está no ar** desde 30/09 e foi
anunciado agora na v1.19.0 — a funcionalidade rodou quatro versões sem o cliente
ser informado.

### O botão, e o corpo vazio

`POST /tickets/{id}/calls` com corpo `{}` e nada mais. O destino vem do cadastro
de quem abriu o chamado, no instante do clique; `phone`, `called`, `caller`,
`extension` ou `metadata` no corpo viram 422, por `extra="forbid"` — o primeiro
do projeto. Ignorar seria seguro para o efeito, porque o destino continua vindo
do banco, e péssimo para a detecção: um front adulterado passaria meses sem
ninguém notar.

Defeito real pego por mutação, não por leitura: três cliques dentro do mesmo
`act()` geravam três POSTs, porque os três liam o `ligando` do render anterior.
`useRef` resolveu — é síncrono e é o mesmo objeto entre closures.

### A regra de negócio mudou duas vezes, e a segunda foi medida

Saíram a janela de 5 minutos entre tentativas e o teto de 3/h por chamado. O
motivo é de operação: a recusa mais comum é o Webphone fechado, e a correção é
abrir e tentar de novo — a espera punia o caminho de recuperação. Ficaram o teto
de 20/h por ator, o lock do Redis e a ausência de retry.

Que a remoção estava no ar foi provado **sem endpoint de versão**: duas linhas
`confirmed` em produção com 11 segundos de intervalo. Prova comportamental.

### Solicitante no chamado, e a causa que não era a suposta

O bloco mostra nome, empresa e telefone de quem abriu. A empresa vem de
`users.company_name`, escolhido contando produção: 21 de 36 contas tinham o
campo, 4 tinham `company_id`, **nenhuma** tinha só `company_id`.

O técnico não conseguia corrigir o telefone do cliente, e a causa **não** era
permissão de campo: era a guarda de papel, que recusava a requisição inteira
quando o corpo trazia `role` igual ao já gravado. Passou a comparar antes de
recusar.

Armadilha que custou 26 testes: `requester` em `TicketResponse` quebrou tudo o
que não era chamado de detalhe. Virou `TicketDetailResponse(TicketResponse)`. E
o nome original, `creator`, colidia com o `relationship()` `Ticket.creator` —
`from_attributes=True` faz o pydantic tocar a relação lazy e estourar
`MissingGreenlet` em sessão async. Há sentinela de AST comparando os campos do
schema com as relações do ORM.

### Prontidão do Webphone: o que não dá para saber

Auditoria antes de implementar, e ela fechou a porta. As 45 operações da API4COM
não têm nenhuma de status de ramal; `Extension` não tem `registered`, `online`
nem `sip_status`; a extensão instalada (manifest v3, v5.13.0) não expõe
`externally_connectable` nem `onMessageExternal`, e seus 26 content scripts são
por host — `helphs.healthsafetytech.com` não está na lista. O fornecedor
confirmou por escrito: **não existe endpoint de presença**.

Sobrou orientar com honestidade. Modal uma vez por sessão do navegador
(`sessionStorage`, nunca `localStorage`), e o que ele registra é que alguém **leu
um aviso** — jamais que o ramal está pronto.

### O 424 era padrão, não exceção

3 de 5 tentativas na primeira semana. O fornecedor confirmou por escrito que
**424 = ramal do operador offline ou indisponível**, incluindo webphone fechado,
desconectado ou deslogado — e isso não está na documentação da rota, que publica
só o 200. A tradução virou `reason "webphone_unavailable"`, vocabulário do
HelpHS num dicionário só; `provider_http_status` segue privado. Sentinela de AST
impede `424` voltar a ser `if` em `api4com.py` ou `ligacao.py`.

O nome do motivo mudou no meio: era `webphone_not_registered`, e "não
registrado" descrevia **uma** das causas que o fornecedor listou. O rótulo
público tem de ser tão largo quanto o significado oficial.

### A correlação do CDR, e as três âncoras que não servem

Medição autenticada em produção, 30/09, com o token lido dentro do contêiner:

| Âncora | Veredito |
|---|---|
| `provider_call_id` do `POST` | **0 matches** contra o `id` do `GET /calls` |
| filtro `metadata.gateway` | HTTP 200, mas devolve registros alheios |
| horário | divergência sistemática de ~3h |

Sobrou o que plantamos. `create_call` ganhou `ticket_call_id: uuid.UUID`
obrigatório, e o `metadata` passou a `{gateway, ticket_call_id}` — conjunto
fechado, sem parâmetro `metadata: dict` e sem `**kwargs`. **Validado ponta a
ponta em produção em 01/10**: chamada posterior ao deploy, `confirmed`/200, CDR
achado por igualdade de UUID, `duration` 9, `NORMAL_CLEARING`, `record_url`
presente. Sem `provider_call_id` e sem heurística de horário.

⚠️ A correlação é **prospectiva**: as chamadas anteriores existem no fornecedor
sem `ticket_call_id`, e não há backfill.

### A primeira porta de entrada do projeto

`POST /api/v1/integrations/telefonia/call-ended` recebe o desfecho da chamada.
Até ela, tudo o que autenticava vinha de `get_current_user` — sessão de gente —
e as únicas chaves eram de saída. A autenticação nasceu em arquivo próprio
(`core/integracao.py`): misturada em `core/security.py`, alguém "consertaria" o
acesso com `get_current_user` um dia, e isso abriria a rota a qualquer usuário
autenticado, cliente incluído. Há teste que reprova isso por inspeção das
dependências.

Segredo em `SecretStr`, `hmac.compare_digest`, 401 com mensagem **idêntica** para
ausente, vazio e errado. Fail-closed é 503 **no endpoint**, não falha de boot:
exigir a variável na subida derrubaria o contêiner no primeiro deploy que a
esquecesse — a porta não abre, a casa não cai.

Idempotência pelo banco, não por `if`:
`UPDATE ... WHERE id = :id AND hangup_event_received_at IS NULL`. E `rowcount == 0`
**não** é assumido como duplicata: confere se a linha existe, porque evento de
outro sistema tem de dar 404.

⚠️ **Não está no ar** — mesclado no PR #74, deploy pendente. E o n8n, que vai
rotear os eventos dos ramais 1018/1019, **não foi tocado**: está em produção
alimentando o GrowthHS.

### Três sentinelas textuais enganadas pelo próprio texto

Padrão que apareceu três vezes nesta frente e vale como regra: **sentinela por
`grep` falha quando a docstring explica a regra proibida.**

1. O grep de `"424"` achou comentários históricos em `ligacao.py`.
2. O grep de `record_url` no router achou a docstring que proíbe `record_url`.
3. O grep de `compare_digest` **sobreviveu à mutação**: trocar a chamada por
   `==` deixava intacta a docstring que cita `hmac.compare_digest`.

As três viraram AST, dentro da função. E um teste meu quase nasceu com o mesmo
defeito do outro lado: procurar `"1019"` dentro de um UUID, sendo que são quatro
dígitos hexadecimais válidos.

Em paralelo, outra frente consertou o `assert "424" not in resposta.text` da 2C.6b
(PR #72) — e melhor que a minha versão: mediu 1,22% sobre 200 mil corpos, cobriu
também o `_RAMAL`, e **testa a própria asserção** em três casos. No rebase a
versão dela foi tomada integralmente. O diagnóstico dela corrige o meu: a falha
real veio do **carimbo** (`...T18:55:20.414247Z`, e `414247` contém `424`), não
do UUID como eu havia atribuído.

### A gravação existe, e para num bloqueio que não é técnico

`gravar_audio = 1` no ramal 1019; o fornecedor grava **os dois lados**;
`record_url` é link estático, **sem prazo de expiração definido**, com download
direto. A Native AI de transcrição existe, tem documentação, suporta PT-BR e
separa participantes — e foi **descartada por custo** (decisão de negócio: nada
de IA paga; STT futuro local ou self-hosted).

⚠️ O HelpHS não baixa, não armazena, não reproduz e não transcreve áudio. A
auditoria de 02/10 achou **nove bloqueios, nenhum deles técnico**: finalidade,
base legal, aviso, papel jurídico do fornecedor, contrato/DPA, subcontratados,
retenção do áudio, retenção da transcrição e eliminação no fornecedor.

Dois achados que mudam o desenho futuro: `/files/{token}` **não serve** para
gravação, porque autoriza por posse do token sem conferir visibilidade do
chamado; e `AuditAction` é enum nativo do PostgreSQL, logo as sete ações novas
de auditoria exigiriam migration.

A política de privacidade aprovada (PGS-TI-031 rev. 00) **não cobria** gravação
— nem categoria de dado, nem finalidade, nem prazo, nem o provedor de telefonia
na lista de compartilhamento. Ganhou uma seção 23 e cinco linhas nas seções
existentes, **sem** escolher base legal e **sem** publicar prazo não aprovado.
A revisão **não** foi incrementada de propósito: versionar é do Qualidade/SGI e
aprovar é da Diretoria.

### ⚠️ Lacuna deste registro

Entre 24/09 e 06/10 entraram **34 PRs** na `main`. Esta entrada cobre só a
frente de telefonia e gravação, que esta sessão fez de ponta a ponta. Ficaram
**sem narrativa aqui**: a outbox de e-mail (Fases 3A a 3D e o conserto do
`stale`), as telas de LGPD e re-aceite, as notificações da Fase 1, o aviso de
SLA, e as frentes de dependências (`brace-expansion`, `axios`/`dompurify`,
advisories do front, CVE do `python-jose`).

Não estão aqui porque eu teria de escrevê-las a partir da mensagem do commit, e
este arquivo vale pelo que foi medido. Quem fez cada uma é quem deve registrar.

---

## 23/09/2026 — Estender o prazo de resolução, e o painel parar de discordar

Funcionalidade pedida com desenho antes do código: técnico e administrador
prorrogam o prazo de resolução em dias úteis, com justificativa que o cliente
lê. Spec em
[2026-09-23-estender-sla-de-resolucao-design.md](docs/superpowers/specs/2026-09-23-estender-sla-de-resolucao-design.md).

⚠️ **Nada está no ar.** Branch `feat/estender-sla-de-resolucao`, worktree
`HelpHS-extensao`. **Tem migration** (`i5d6e7f8a9b0`), que roda no boot.

### O levantamento mudou o tamanho da entrega

Você perguntou se isso mexia em algum número além do esperado. Mexe — e o
motivo não é a extensão: **o painel nunca passou pelo motor**. Ele comparava
`sla_resolve_due_at < now()` em SQL, o que ignora a pausa acumulada. Um chamado
pausado já contava violação no painel que não contava na tela, e ninguém tinha
medido isso.

Com a extensão, a divergência ficaria pior. Você decidiu o F1 = E1: materializar
o prazo efetivo e fazer os cinco números do painel lerem a mesma definição do
motor. **A conformidade pode subir no deploy, e parte da subida não vem desta
funcionalidade.**

### O que ficou de estrutura

**Duas portas nomeadas** em vez de um terceiro argumento: a extensão só existe
no caminho da resolução, e não há onde escrevê-la no de resposta. Há mutação
provando — injetar a extensão na porta de resposta derruba teste.

**O acumulador, e não um prazo pronto.** Três propriedades saem de graça: +3
depois +1 == +4; trocar a prioridade não apaga a extensão; e recalcular nunca
muda o resultado.

### O que a mutação pegou

Nove mutações, e **uma passou verde**: remover o zeramento da extensão na
reabertura não quebrava nada, porque o meu teste de invariante **simulava** a
reabertura escrevendo os campos à mão. Passou a haver um teste que chama o
endpoint de verdade. Só o caminho de verdade prova o caminho de verdade.

### Dois achados de implementação

O `Literal[1,3,5,15,30]` que o desenho previa **não serve**: ele não converte a
string de uma query, então aceitaria `{"days": 3}` no corpo e recusaria
`?days=3` no preview. Virou enum de inteiros.

E `Ticket(...)` sem o campo deixa o acumulador como `None` em memória — o
`default=0` do ORM só vale no INSERT, e o chamado é serializado antes do flush.
É o mesmo que o `ai_enabled` já documenta ali; 42 testes caíram por isso.

### O que NÃO foi mexido, a seu pedido

`sla_total_paused_ms` continua tempo corrido somado a prazo útil. O F1 faz o
painel **respeitar essa mesma regra torta**, não a conserta.

---

## 23/09/2026 — O relógio de SLA da tela contava tempo corrido

Você viu "27h" num prazo de 12 horas e trouxe o caso com a conta já feita:
prioridade às 09:11, 7h49 até as 17:00, as 4h11 restantes no dia seguinte,
vencimento às 12:11. O backend estava certo o tempo todo — quem mentia era a
tela, que subtraía `vencimento - agora` em tempo corrido e somava as 15 horas
em que ninguém atende.

Desenho aprovado antes do código (D1 a D5), spec em
[2026-09-23-relogio-de-sla-em-horas-uteis-design.md](docs/superpowers/specs/2026-09-23-relogio-de-sla-em-horas-uteis-design.md).

⚠️ **Nada disso está no ar.** Branch `feat/relogio-de-sla-em-horas-uteis`,
worktree `HelpHS-relogio`. **Sem migration** e sem variável nova: é só cálculo
de leitura, e nenhum prazo foi alterado.

### O que muda na tela

| Situação | Antes | Depois |
|---|---|---|
| Média triada 09:11, prazo 12h | `27h 0m` | `12h 0m úteis` |
| O mesmo às 18:00 | seguia correndo | congelado, `· fora do expediente` |
| Sexta 16:00, prazo de 4h | `64h` até segunda | `4h 0m úteis` |
| Barra do cartão no fim de semana | enchia sozinha | parada |

### O que eu achei medindo, além do que você trouxe

**Eram cinco contas erradas, não uma.** Quatro delas na barra do cartão da
lista — o texto, o percentual e o estado de vencimento —, e é a barra que pinta
o cartão de vermelho aos 80%. Ela chegava lá durante o fim de semana.

**E um defeito mais antigo:** o chip nunca somava `sla_total_paused_ms`. Num
chamado que ficou três horas em "Aguardando cliente", ele escrevia "Vencido"
três horas antes de o backend concordar. O front nem tinha como acertar — o
campo não estava no contrato da API.

**A conta do prazo efetivo estava escrita à mão em TRÊS lugares** do motor, não
dois como eu disse na proposta. O `register_first_response` tinha a terceira
cópia. Os três passaram a chamar a mesma função.

### O que a mutação pegou

Onze mutações, e **uma passou verde**: cravar o fuso na formatação da data não
derrubava nada, porque o caso usava um instante em que São Paulo e UTC caem no
mesmo dia — só a hora estava provada. Isolado com um instante que vira o dia.

### O que NÃO foi consertado, a seu pedido

`sla_total_paused_ms` é tempo corrido somado a um prazo em horas úteis: uma
pausa das 16:00 às 09:00 alarga o prazo em 17 horas quando só 1 hora útil foi
perdida. Fica como frente separada — mexer nisso muda vencimento e indicador. O
contador reproduz fielmente a regra de hoje.

---

## 22/09/2026 — A prioridade sai da abertura do chamado e passa para a triagem

Mudança de regra de negócio, com desenho escrito e aprovado antes do código
(as quatro decisões D1–D4). O spec é
[2026-09-22-prioridade-definida-na-triagem-design.md](docs/superpowers/specs/2026-09-22-prioridade-definida-na-triagem-design.md),
e é ele que responde "por que o número mudou" quando alguém perguntar.

⚠️ **Nada disso está no ar.** Branch `feat/prioridade-definida-na-triagem`,
worktree `HelpHS-prioridade`, aberta a partir da `origin/main` (`236d000`) para
não misturar com o `feat/api4com-foundation` que está na árvore principal.
**Tem migration** (`h4c5d6e7f8a9`), que roda sozinha no boot do contêiner.

### O que muda para quem usa

| Antes | Agora |
|---|---|
| O cliente escolhia a prioridade, e o formulário já vinha em "Média" | O cliente não vê prioridade nenhuma ao abrir |
| Chamado nascia com prazo de SLA de "Média" (720 min) | Chamado nasce sem prazo; quem carimba é a triagem |
| Só o admin mudava prioridade, pela tela de editar o ticket | Técnico **e** admin, por um botão no próprio chamado |

### ⚠️ Os dois números que vão se mexer no dia do deploy

| Indicador | O que acontece | Por quê |
|---|---|---|
| Distribuição por prioridade | ganha um quinto balde, "Sem prioridade" | todo chamado novo nasce lá; os cinco baldes somam o total |
| Conformidade de SLA | **piora** quando a triagem demora | o prazo conta da abertura (RN-013), então triagem tardia entrega chamado já vencido |

O segundo é o ponto da mudança, não um efeito colateral: antes, o chamado
parado nascia "Média" com 12 horas úteis de prazo e a demora da triagem não
aparecia em indicador nenhum.

### O que estava quebrado e ninguém tinha visto

O painel do administrador **quebraria com 500** no primeiro chamado sem
prioridade: seis lugares do `dashboard.py` faziam `r.priority.value` direto, e
a linha `NULL` do `GROUP BY` derruba tudo. Não estava no pedido; apareceu no
levantamento e está consertado com o balde novo.

A reabertura e o prompt da Helô tinham o mesmo problema em menor escala — a
primeira relia `ticket.priority.value`, e o segundo mandava a string `"None"`
para a LLM como se fosse um nível.

### O que a mutação pegou

Doze mutações, e **duas passaram** na primeira rodada — teste verde que não
provava o que o nome dizia:

1. Devolver o campo `priority` ao contrato de abertura não derrubava nada: o
   router já não gravava o campo, então duas defesas cobriam o mesmo caminho.
2. Fazer o botão de triagem aparecer para o cliente não derrubava nada: com o
   chamado aberto, a seção de Ações inteira já é da equipe. O cenário que
   isola é real — cliente vendo o próprio chamado **resolvido**, onde a seção
   aparece por causa da reabertura.

Os dois viraram teste novo. A terceira correção foi de precisão: contar as
ocorrências de "Sem prioridade" em vez de aceitar "pelo menos uma".

### A ordem da fila mudou depois (D5)

Fechada a primeira rodada, você pediu o inverso do que eu tinha feito: o não
triado vai para o **começo** da ordenação por prioridade, não para o fim.

Eu tinha mandado para o fim com o argumento de que "sem prioridade" não é menos
urgente que "baixa" — é desconhecido, e a coluna ordenada por urgência não tem
onde afirmar isso. O seu argumento ganha porque é operacional: no fim da
coluna, o chamado não triado fica escondido **justamente enquanto o relógio
anda**, já que o prazo de resolução corre desde a abertura. Atrasar a triagem
passa a custar prazo que não volta.

A ordem agora é **sem prioridade → crítica → alta → média → baixa**, nos dois
lugares onde ela existe (o `case()` do `sort_by=priority` na API e o
`ordemNaFila` do `lib/prioridade.ts`, que o quadro usa). Prioridade
desconhecida — valor que o banco tenha e o código não conheça — continua indo
para o fim: dado estranho não é fila de triagem.

Três testes, e a mutação que importa é tirar a cláusula do nulo do `case()`: o
teste de `ORDER BY` contra Postgres de verdade cai.

### Fora do escopo, ficou anotado

O campo `ai_classification` já guarda a prioridade que a LLM sugere e a API já
a devolve — **nenhuma tela mostra**. O modal de triagem é o lugar óbvio para
ela aparecer como sugestão.

---

## 22/09/2026 — Dois defeitos de tela da v1.15.0: o botão sem texto e a página que rolava inteira

Os dois foram vistos em produção no quadro de chamados, e nenhum dos dois
aparece em jsdom: um é cascata de CSS, o outro é leiaute. Foram reproduzidos
num Chromium de verdade antes de qualquer conserto, com as telas reais e a
API interceptada. Nada saiu para a rede, e o `.env` da árvore principal
aponta para produção.

⚠️ **Nada disso está no ar.** Branch `fix/botao-link-e-rolagem-do-quadro`,
worktree `HelpHS-fix-front`. Só front, então sem migration e sem variável
nova. Sobe com o rebuild do serviço do front no EasyPanel.

### ⚠️ Se algo parecer diferente depois do deploy

| Sintoma | Causa provável | Onde olhar |
|---|---|---|
| Botão-link não sublinha mais no hover | é o esperado: agora ele pinta igual ao botão | `Button.tsx`, comentário da cor repetida no `hover:` |
| Algum elemento posicionado mudou de lugar dentro de uma tela | o `<main>` passou a ser `relative` | a varredura das 22 telas achou só um `absolute` sem pai posicionado fora os `sr-only`, e ele não tem `top`/`left`; se aparecer outro, é tela fora das 22 |

### O botão (`eb0fc1c`)

O `Button` com `to` vira `<a>`, e o `base.css` do pacote tem
`a:hover { color: var(--text-link-hover); text-decoration: underline }`.
Tailwind 3, sem camadas nativas: `a:hover` (0,1,1) vence `.text-on-primary`
(0,1,0). E o `--text-link-hover` do primário é **o mesmo degrau** do
`--action-hover` do fundo nos dois temas. Medido: `rgb(21, 89, 132)` sobre
`rgb(21, 89, 132)` no claro e `rgb(123, 192, 234)` sobre ele mesmo no
escuro.

O conserto é local, no `Button`: repete a cor de cada variante no `hover:` e
põe `hover:no-underline`. O pacote não foi editado.

### A rolagem (`62cd312`)

Os `sr-only` são `position: absolute`. Sem ancestral posicionado, nenhum
`overflow` os corta, e eles esticam o documento até onde estariam no fluxo.
No quadro, isso é o fim de uma coluna cheia, numa coluna fora da tela.

**Não era só o quadro.** Medido com dados de mentira: 1114 × 574 px no quadro,
973 px no painel do técnico, 3213 px na KB com 40 artigos. A KB tem 4 em
produção e ainda cabe, mas quebraria ao crescer. Notificações escapava por
acaso, porque cada linha já é `relative` pela barrinha de não lida.

A regra: **quem rola, contém.** `relative` no `<main>` e nos três contêineres
aninhados que rolam com `sr-only` dentro. Só o `<main>` não bastava: a
mutação mostrou o fantasma saindo do documento e indo para o `<main>`.

### O que ficou de fora, de propósito

- **A lista "Gerenciar eventos" da Agenda** (`CalendarPage.tsx:1051`) também
  rola sem ser posicionada, com `sr-only` dentro. Ela é cortada em
  `slice(0, 4)` e não passa dos 168 px, então o caso vertical não acontece.
  Sobra uma hipótese **não medida**: o `sr-only` depois de um título longo,
  dentro de um `truncate`, pode esticar na horizontal.
- **O `a:hover` do pacote também vale para os links que não são `Button`.**
  Medido no mesmo harness: no hover, o **cartão do quadro sublinha todo o
  texto** (protocolo, título, categoria, prioridade e "SLA Vencido"), e **os
  itens da sidebar sublinham**. A cor não sofre, porque ali as classes
  explícitas vencem. Já está assim em produção. O conserto geral seria uma
  emenda no `base.css`; o local seria um `hover:no-underline` em cada link
  com cara de componente. Emenda é decisão sua.
- **O `Changelog.md` não tem seção `[v1.15.0]`**, mas o `changelog.ts` do app
  tem (16/09). Parte do `[Não publicado]` pode já estar no ar.

---

## 14/09/2026 — Cinco PRs entram na main, e a biblioteca chega inteira à tela

Dia de integração. Cinco frentes fecharam ao mesmo tempo, e a maior delas — a
biblioteca de arquivos — veio de **duas sessões em paralelo**, em worktrees
separadas.

⚠️ **Nada disso está publicado ainda.** A última versão do produto é a
**v1.14.0**, de 11/09, e estes seis commits entraram na `main` depois dela.
Estão no `Changelog.md`, em `[Não publicado]`.

### ⚠️ Se algo quebrar depois do próximo deploy, comece por aqui

| Sintoma | Causa provável | Onde olhar |
|---|---|---|
| **Item "Biblioteca" novo no menu** | é o esperado: grupo Gestão, só admin e técnico | `Sidebar.tsx`; o cliente não vê o acervo, recebe o arquivo pelo que o técnico anexa |
| **Anexo no chat não sobe arquivo do computador** | por desenho: só anexa item **da biblioteca** | `ChatPanel.tsx`. Upload de arquivo solto continua sendo o anexo do chamado |
| **Arquivo da biblioteca não aparece no seletor** | ele está como **interno** | só `visibility: "client"` entra em conversa. Um admin abre pelo `PATCH /library/{id}` |
| **Anexo que funcionava parou de abrir** | o admin fechou o item depois do envio | é o esperado: o link é emitido na hora e confere a visibilidade. A bolha não guarda `href` |
| **Não consigo enviar só o arquivo, sem texto** | `content` é `min_length=1` no schema | restrição de contrato. A dica do compositor diz isso |
| **Indicador de SLA cumprido caiu** | a marca de violação passou a ser gravada no instante de resolver | `f16cf0e`. Chamado vencido e quieto **contava como cumprido** antes — o número novo é o certo |
| **Relatório de SLA ficou mais longo** | ganhou a seção do motivo do atraso | `7e77012`, logo depois da conformidade por prioridade |

### A biblioteca, e por que ela saiu em dois PRs e um recurso

A frente do acervo fez o **service, a `LibraryPage` e o modal de envio**
(`98e10fc`, PR #11). Esta frente fez a **rota, o item de menu, o seletor no
chat e o desenho do anexo na bolha** (`d652f43` e `9a70098`, PR #14).

O PR #14 contém o commit da #11 inteiro — foi assim que a rota conseguiu
compilar —, e por isso a ordem de merge foi #11 primeiro, #14 depois.

**O service não foi reescrito.** Quando fui desenhar o seletor, ele já estava
commitado e empurrado pela outra sessão. Um segundo arquivo com o mesmo nome
seria um merge decidido por sorte.

### O achado que virou PR de outra frente

O manipulador do WebSocket lê **só** `content` e descarta o resto do payload.
Um `library_file_id` mandado por ali sumiria em silêncio: a mensagem chegaria
sem o anexo, e ninguém veria erro.

Por isso o envio **com** anexo sai pelo REST — que é também onde mora o
`ensure_pode_anexar_no_chat`. O texto puro continua saindo pelo socket.

O achado foi levado à outra frente pelo canal e virou a **PR #13**, que faz o
socket **recusar** o anexo em vez de descartá-lo. ⚠️ **Ela ainda não entrou na
`main`** — até entrar, o silêncio existe do lado do socket, e só não morde
porque a tela não manda anexo por ali.

### Duas correções que mudam número, e não só comportamento

**A marca de violação de resolução** (`f16cf0e`) só era testada quando o
chamado **não** estava em estado terminal — e os dois caminhos que resolvem já
puseram o status em `resolved` quando a checagem roda. Chamado que passou do
prazo e ficou **quieto** até ser resolvido chegava com a marca em `False`, e o
indicador agregado o dava como cumprido. **O indicador de conformidade vai
cair, e o número novo é o certo.**

**O relatório de SLA ganhou o motivo do atraso** (`7e77012`). Ele já dizia
*quantos* estouraram e nunca *por quê* — e cinco atrasos por peça em falta e
cinco por chamado aberto na sexta às 17h dão o mesmo número e pedem
providências opostas. O campo já vinha na resposta e na exportação em CSV; só a
tela não o mostrava.

### E duas saídas que pareciam seguras sem ser

Do levantamento do CodeQL (`e931950`): o cache do dashboard **falhava mudo** —
engolir a exceção está certo, derrubar o `/dashboard/stats` porque o cache não
gravou trocaria degradação por indisponibilidade; o defeito era a mudez. E o
`testa_smtp` **vazava a chave** na saída.

### Dois defeitos meus, os dois de universo

Ficam registrados porque a forma se repete:

- o **socket falso** do teste tinha `send() {}` e engolia o que era enviado. O
  caso do anexo existe justamente para provar que **nada** sai por ali;
- meus casos de socket nasceram **fora** do `describe` que finge o `WebSocket`,
  então o global não era trocado e o socket falso nunca existia. Falharam
  dizendo "não enviou nada", quando o que faltava era o preparo.

E um terceiro, de leitura: reportei que **o pytest não produzia saída nenhuma**
em duas tentativas. Produzia — ele leva **9 minutos**, e o cano segura tudo até
o fim. Eu tinha lido o arquivo antes de ele terminar e chamei lentidão de
silêncio.

### Portão

| | |
|---|---|
| front | **1443 casos**, `tsc -b` limpo, eslint 0 erros, build ok |
| backend | **1213 casos**, cobertura 89,76% |

O PR da biblioteca **não toca o backend**: `git diff origin/main...HEAD -- backend`
vem vazio, e os dez arquivos são todos de frontend.

---

## 11/09/2026 (tarde) — O 422 da justificativa estava no ar, e a tela passa a pedir o motivo do atraso

A entrada de baixo, escrita de manhã, dizia que eu não tinha medido o que está
implantado. À tarde medi, e a resposta muda a ordem do que falta fazer.

### O que está em produção, medido

| Pergunta | Resposta | Como medi |
|---|---|---|
| Em que migration está o banco? | **`c9x0y1z2a3b4`, o head da main** | `SELECT version_num FROM alembic_version`, no DBeaver, contra o `helphs-banco` |
| A extensão `vector` existe? | **sim** | a `a7v8w9x0y1z2` recusa subir sem ela e está antes do head |
| Quantos artigos a Helô já pode ler? | **1** publicado com `helo_pode_ler` | `SELECT count(*)` no mesmo banco |
| Que backend está no ar? | tem a rota `/library` do PR #6 | GET sem login em `/api/v1/library` responde 401, e não 404 |
| Que front está no ar? | o de 10/09 15:04, com os consertos da `/sla-config` | baixei o `index.html` e os 65 arquivos do bundle |

Então **as seis migrations desde a v1.13.0 já rodaram**, e os itens 1 e 2 do
"próximo deploy" da entrada de baixo aconteceram. E, com o banco no head, o
backend no ar exige a justificativa de SLA: a regra não tem variável que a
desligue, e nenhum dos 18 commits com a biblioteca tem o SLA em minutos sem
ela. **O front no ar não tem o campo** — zero ocorrências nos 65 arquivos. Ou
seja: desde o deploy, ninguém da equipe consegue concluir pela tela um chamado
vencido. Aparece um toast de 4 s com o nome técnico do campo, o modal fica
aberto sem ter onde escrever, e cada tentativa devolve o mesmo 422.

Ficam sem medir: o valor de `HELO_ENABLED` no painel e se o serviço de
embedding existe.

### O conserto: pedir o motivo quando o servidor tem certeza

O campo "Motivo do atraso" aparece em dois casos: a marca de violação do
chamado está ligada (o servidor sempre a respeita), ou o próprio 422 chegou —
e aí ele abre no modal, com o foco e o aviso de qual prazo passou, em vez do
toast. Vale para o "Concluir ticket" e para o "Alterar status" → Resolvido. O
histórico passa a mostrar a entrada com nome legível e o texto.

**Recusei prever a violação pela data.** O front não recebe a pausa acumulada
do SLA, então acharia vencido o que não está — e o relatório de SLA violado
filtra pela **presença** da justificativa. Um falso positivo põe no relatório
um chamado que não violou nada. Desenho em
`docs/superpowers/specs/2026-09-11-justificativa-de-sla-na-tela-design.md`.

### A revisão adversarial me corrigiu em quatro pontos

Três revisores, cada um com uma lente, e os três convergiram no primeiro:

| O que eu tinha deixado | O efeito |
|---|---|
| O Cancelar fechava sem limpar, e a rota não tem `key` | o motivo escrito num chamado ia no próximo aberto pelo sino — o falso positivo que o desenho existe para evitar |
| O teste de contrato cortava o `tickets.py` no próximo `def`, e depois da função só há `async def` | o corte ia até o fim do arquivo; o `HTTP_422` de outro endpoint fazia o caso passar, e mutar a recusa para 409 não derrubava nada |
| O foco ia para o campo no 422, mas o aviso não estava na descrição dele | quem usa leitor de tela caía no campo sem ouvir por quê |
| O X, o Esc e o fundo fechavam com a resposta a caminho | um 422 que chegasse depois sumia sem toast e sem campo |

Os quatro viraram código e teste.

### A mutação, e as duas que ficam vivas de propósito

35 mutantes, um por cláusula do código novo, e mais um no **backend**: a
recusa virando 409, para provar que o teste de contrato pega. Na primeira
rodada sobreviveram 7: cinco eram buraco de teste (fechar pelo X, os três
casos do Alterar status, o comentário repetido no histórico) e ganharam caso.
**Ficaram 33 mortos e 2 vivos.** Os dois vivos são a mesma guarda, "só vai no
corpo o que está exigido na tela", nos dois modais: com o Cancelar limpando, o
reset por chamado e a trava no fechamento, não sobra caminho em que ela aja
sozinha. Ficou como rede, e escrita no desenho.

### O ritual, e sete falhas que não eram defeito

`typecheck`, `lint` e `build` passaram. A primeira suíte completa deu 7
falhas em quatro arquivos que não tocam a tela de chamado — todas mortas entre
5,0 e 8,4 s, e 5 s é o tempo-limite do vitest. A revisão estava rodando ao
mesmo tempo. Rodados sozinhos, os quatro arquivos passaram (60 casos) e a
catraca de contraste ficou em dia. Com a máquina parada: 97 arquivos e 1383 casos, todos verdes.

### Implantado às 15:56, e a v1.14.0 publicada

- **O conserto está no ar.** O `index.html` do front passou a ter
  `Last-Modified` de 11/09 15:56:47, e o bundle traz o campo — medido às
  15:57: "Motivo do atraso", o id do aviso na descrição do campo e
  `sla_breach_justification`. O 422 continua saindo do backend, de propósito;
  agora ele abre o campo em vez do toast. Aba aberta antes das 15:56 ainda tem
  o bundle velho: Ctrl+F5.
- **Com tudo o que estava no [Não publicado] no ar, a versão foi publicada.**
  A v1.14.0 entrou no changelog do produto, o `__version__` do backend a
  acompanhou, a v1.13.0 foi para a tabela congelada, e o [Não publicado] do
  `Changelog.md` virou a seção da v1.14.0.
- **O que o cliente lê, e o que não.** Entraram os prazos em minutos, os
  feriados nacionais fora do relógio, o motivo do atraso e os consertos da
  tela de SLA. Ficaram de fora a Fase 2 da Helô — anunciar uma IA que depende
  do documento de LGPD seria prometer o que o sistema não faz (`a265133`) — e
  a biblioteca de arquivos, que ainda não tem tela.
- **Risco que fica:** a reabertura zera a marca de resolução e não avisa pelo
  WebSocket. Numa aba aberta há horas, o campo pode ser pedido para um chamado
  que o servidor não considera mais vencido. O conserto é recarregar o chamado
  ao receber `status_update`.
- **Fora deste trabalho:** a tela de relatórios não mostra as justificativas
  que o backend já manda, e o export CSV é um link sem token para um endpoint
  que exige Bearer — pela leitura do código, responde 401. Não medi.

---

## 11/09/2026 — A main tem a Fase 2 da Helô, e a última versão publicada segue sendo a v1.13.0

Fotografia do dia, sem código novo: o diário e o `Changelog.md` alcançam a
main, que está em `9c8c068`, o merge do PR #3 (10/09, 14:21). **A última
versão publicada continua sendo a v1.13.0**, fechada em `5e7712b`, e não há
versão depois dela. Fora dela — o que não é ancestral de `5e7712b` —, a main
tem 55 commits sem merge e seis migrations, todos [Não publicado], e alguns
datados antes da própria v1.13.0: a `d3921b0` e a `b56b41c` são de 08/09.

⚠️ **Estar na main não é estar no ar, e publicado não é implantado.** O deploy
é manual no EasyPanel, e eu **não medi daqui** o que está implantado nem quais
migrations o banco de produção já tem. E os meus próprios commits de 10/09
dizem que produção já rodava código além da v1.13.0: a `e832b27` registra o
"nullh" visto em produção na `/sla-config` (a `bbb306b` e a `9e41693` também
falam em produção), e aquele campo nulo só existe com o SLA em minutos
(`d3921b0`, do PR #4), que não é ancestral de `5e7712b`. De qual árvore saiu
esse deploy eu não sei. É provável que a `a7b8c9d0e1f2` já tenha rodado lá;
isso também eu não medi.

### O que está na main e ainda não foi publicado

| Frente | Entrou por | Atenção |
|---|---|---|
| Fase 2 da Helô | PR #3, `9c8c068` | a entrada de baixo |
| SLA em minutos, justificativa ao resolver fora do prazo | PR #4, `d19be23` | ⚠️ a tela não tem o campo da justificativa; o SLA em minutos já foi visto em produção (`e832b27`) |
| Feriado nacional no relógio do SLA | PR #7, `21df8ec` | — |
| Biblioteca de arquivos | PR #6, `0118e77` | ⚠️ só backend: nenhuma tela usa |
| Advisories do front; os quatro consertos da `/sla-config` | PR #8; `e832b27` a `3f32354` | — |
| Cobertura de testes do front; seletor de senha do e2e | PR #1; PR #2 | ⚠️ a última execução do e2e (`c6be1a5`, 04/09) falhou no passo Playwright; e desde `9c8c068` ele para na migration, sem pgvector |

### O que o próximo deploy da API exige

1. **`CREATE EXTENSION vector;` antes**, com superusuário, no banco de
   produção. A `a7v8w9x0y1z2` exige a extensão e recusa criá-la; sem ela o
   `start.sh` (`set -e`) morre antes do uvicorn, com build verde. Esse sintoma,
   o da trava do alembic e o do serviço de embedding estão com a receita na
   tabela da entrada de baixo.
2. **Ler antes a revision que o banco tem** (`SELECT version_num FROM
   alembic_version`, pelo painel ou por `psql`). Não pelo alembic de uma árvore
   de dev: a trava do `env.py` recusa qualquer comando contra host remoto, até o
   `current`. A main tem **seis migrations** além da v1.13.0, numa cadeia só
   (head `c9x0y1z2a3b4`), e pelos commits de 10/09 as do PR #4 podem já estar
   lá. A `a7b8c9d0e1f2` não é aditiva: renomeia as colunas de SLA e multiplica
   por 60, e o downgrade perde (30 min voltam como 1 h).
3. **Conferir no painel o valor de `HELO_ENABLED`.** A variável existe desde
   26/08 (`8e9286c`) e já estava na v1.13.0. O `Changelog.md` diz que ela está
   "não configurada, de propósito" — é o que o commit escreveu, não o que eu vi
   no painel. Se estiver `true`, o deploy muda o que ela faz sob a mesma chave:
   seis trocas, modelo do segundo turno em diante e, sem a chave da DeepSeek,
   escalada a partir do segundo turno.
4. ⚠️ **A `c9x0y1z2a3b4` torna fonte da Helô todo artigo já publicado.** A
   coluna `helo_pode_ler` nasce com padrão `true`, e a varredura sobe só com
   `HELO_EMBEDDING_URL`, sem olhar `HELO_ENABLED`. Criado o serviço de
   embedding, os publicados entram na base em até 5 min, sem ninguém tê-los
   lido para isso. Antes de `HELO_ENABLED=true`, alguém lê os publicados;
   desmarcar é só pela API (`PATCH` com `helo_pode_ler: false`), porque a tela
   não tem o campo.
5. **Pela tela, resolver chamado fora do prazo volta 422**, e não há campo
   onde escrever a justificativa: o backend exige, o front não manda. Se o
   backend do PR #4 já estiver implantado, isso pode já estar acontecendo hoje.

### O que ficou em branch e nunca entrou na main

As três saem de `b863b96` (02/09), e nada delas é ancestral da main nem de
`5e7712b`. Nas duas que têm remoto, a ponta local é igual à do `origin`.

| Branch | Commits | Último | O que falta na main | Risco de continuar faltando |
|---|---:|---|---|---|
| `fix/email-so-autenticacao` | 15 | 04/09 15:27 | ⚠️ **segurança:** o `.gitignore` sem `.env.*` nem `backend/.env.*`; a senha do admin de teste ainda escrita em arquivos rastreados; os defaults do MinIO no compose de dev. E mais: e-mail por papel, template, link para o chamado | um `git add .` versiona um `.env.producao` com credencial; senha conhecida num repositório público; com SMTP, técnico e admin recebem e-mail na atribuição |
| `backend/migration-guards` | 6 | 02/09 13:22 | as guardas do downgrade e a política do caminho de volta | ⚠️ **LGPD:** descer e subir a `z6u7v8w9x0y1` religa a IA para quem a desligou; `downgrade base` deixa nove ENUM e o `upgrade` seguinte não sobe; o rollback da `r8m9n0o1p2q3` apaga histórico |
| `backup/design-system-adoption-mixed` | 15 | 02/09 15:04 | nada exclusivo | nenhum: o design system saiu na v1.13.0 e as guardas estão em `origin/backend/migration-guards`; pode ser apagada |

A senha não vai escrita aqui. Na main ela aparece em
`.github/workflows/e2e.yml`, `frontend/e2e/helpers.ts`, `.env.example`,
`README.md` e `desenvolvimento-local.md`, que `30acedf` e `a715221`
limpariam. E em lugares que **nenhuma branch toca**: os dois scripts de `k6/`,
a seção v1.9.0 do `Changelog.md` e ⚠️ **a entrada de 24/08 deste próprio
diário**. No `backend/tests/test_seeds.py` ela está de propósito: é a guarda
que confere que ela não voltou ao seed.

Um fato novo agrava o `c64f64d`: o aviso da Helô para a equipe inteira
(`_avisa_equipe_da_helo`, em `chat.py`) chama `notify()` sem `settings`. Hoje
ele só não vira e-mail **por omissão** — o acidente que aquele commit descreve.

Trazer a `migration-guards` dá conflito em `test_migrations_postgres.py`. A de
e-mail mescla **sem conflito textual**, mesmo com sete arquivos mexidos dos
dois lados (`chat.py`, `tickets.py`, `README.md`, `helpers.ts`,
`decisoes-e-regras.md`, `test_history.py`, `test_ticket_lifecycle.py`) — e é
esse o caso em que o merge não avisa nada. O rename que a `0a3f96a` pegou não
morde aqui, porque a branch não acrescenta chamada nova a `_record_history`.
Mesmo assim, suíte completa antes de confiar.

---

## 10/09/2026 (tarde) — A Helô passa a responder o que está documentado, e o resto ela escala

A Fase 2 foi feita na `feat/helo-fase-2` de 08/09 16:47 (`b56b41c`) a 10/09
12:22 (`6a5f9c9`) — 38 commits, 35 sem merge — e entrou na main pelo PR #3
(`9c8c068`) às 14:21. **Nenhum commit é ancestral de `5e7712b`**: é tudo não
publicado, e **merge na main não é deploy**. O changelog do produto ficou
intocado de propósito (`a265133`): anunciar ao cliente uma IA desligada, que
depende do documento de LGPD, seria prometer o que o sistema não faz.

### ⚠️ Antes do próximo deploy, e se algo quebrar, comece por aqui

**Ordem de subida:** extensão no banco → serviço de embedding → API → importar
os três manuais (nascem rascunho) → alguém lê e publica → a varredura indexa
em até 5 min → e só depois do documento de LGPD, `HELO_ENABLED=true`.

| Sintoma | Causa provável | Onde olhar |
|---|---|---|
| **Build verde, contêiner não sobe**, log fala da extensão `vector` | a `a7v8w9x0y1z2` exige a extensão e recusa criá-la | `CREATE EXTENSION vector;` com superusuário, **no banco alvo** (é por banco). Se falhar com `could not open extension control file`, falta o pgvector no servidor: é infraestrutura |
| **Build verde, contêiner não sobe**, log diz "Migration apontada para um banco REMOTO" | o serviço tem comando de start próprio, chamando alembic sem a liberação | usar o `CMD` da imagem (`/app/start.sh`); `backend/app/utils/migrations.py` |
| **Ela escala toda pergunta técnica, e o aviso diz "a IA não respondeu"** | falta `DEEPSEEK_API_KEY`, ou o LLM está fora (timeout, chave inválida, resposta vazia) | `helo.py`, `MOTIVO_IA_MUDA` |
| **Ela escala toda pergunta técnica, com motivo escrito pelo modelo** | `HELO_EMBEDDING_URL` vazia, ou serviço de embedding fora (ou em 503 carregando o modelo): a busca volta vazia, o modelo recebe `NADA ENCONTRADO` e escala pelo prompt | `GET /health` do embedding |
| Em Deimos, EBS-010, Mark X e Mercury ela escala | não há manual técnico deles: só responde o que estiver em artigo publicado **sem produto vinculado** | é escopo, não defeito |
| Em chamado sem produto ela saúda e escala | por decisão: nem o artigo universal entra | `busca_trechos`, em `backend/app/services/helo_base.py` |
| Ela citou um artigo que não devia | artigo publicado nasce marcado para ela, e sem produto vale para todos | despublicar ou desmarcar `helo_pode_ler` tem efeito na hora — mas a tela não tem o campo |
| Ela ficou calada depois de escalar | por desenho: `helo_saiu = True` encerra a conversa dela no chamado | histórico do chamado, campo `helo_saiu`, com o motivo |
| O técnico perdeu a sugestão e o resumo | só acontece quando o **cliente** pediu uma pessoa | `helo.py`, `_ela_sai_de_cena` |
| O build do embedding para no download ou no SHA-256 | rede, Hugging Face, ou arquivo diferente do pino | `baixa_modelo.py`: **não** trocar o hash sem reembutir a base |
| `helo_chunks` com 0 trechos com vetor | manuais não importados ou não publicados, ou varredura sem `HELO_EMBEDDING_URL` | 0 só num banco sem artigo publicado; o 46 é do banco local, com os três manuais. Em produção, todo artigo **já** publicado entra, porque a `c9x0y1z2a3b4` marca todos com `true` |
| Um defeito dela não aparece como 500 | o SAVEPOINT engole e registra | log: "Helô falhou no chamado {protocolo}; seguindo sem a fala dela" |

### A migration exige a extensão, e a senha do Phoebus não chega ao banco

A base (`b56b41c`) guarda vetor de 1024 dimensões e **nenhum índice vetorial**:
com cerca de 80 trechos, a varredura completa é exata e custa menos de 1 ms.
Vinte minutos depois (`65deedb`), a decisão que mais pesa no deploy: **a
migration exige a extensão em vez de criá-la.** Criar pediria o usuário da
aplicação como superusuário para sempre — as migrations rodam no boot — por um
comando que roda uma vez na vida do banco. A receita da mensagem de erro foi
executada, não suposta: sem extensão ela para; depois do `CREATE EXTENSION`,
sobe até a head.

**A senha.** O manual do Phoebus traz em texto aberto as senhas de dois menus
avançados, e um deles desliga a exibição do resultado num equipamento de
medição legal. Excluir o trecho foi recusado: vira **escalada cega** — a busca
não acha nada e ninguém sabe por que ela escalou. Ficou a marca
`exige_credencial_admin` (`9316a80`) com o valor redigido (`6e56ab4`): a busca
acha, e ela escala dizendo o motivo.

Em `4fae9bd` recusei alargar a regex: padrão preciso que erra por omissão
continua errando por omissão, só mais tarde. O **redator** é preciso e troca a
senha pelo marcador; o **detector** é largo e só levanta a mão. Se os dígitos
de uma linha suspeita sobrevivem no texto que iria ao banco, **a ingestão
para**, sem transcrever a senha. Contra os oito manuais ele acusa exatamente
as três linhas do Phoebus. Os testes usam só texto sintético: o repositório é
público.

O script de ingestão morreu em 10/09 (abaixo). Sobreviveram a migration
(reescrita), a marca, o hash do **resultado** do corte (`1400812`: o hash dos
bytes do arquivo tornava inútil rodar de novo depois de consertar) e a dupla
redator/detector, que foi para `app/services/helo_texto.py` **antes** da
feature (`c1b3683`): duas cópias do redator deixariam a senha escapar pela que
ficasse para trás.

### A busca: só o aparelho do chamado, e só o que está perto

`392cb25` fez de `helo_base.py` a única porta para os trechos, com filtros
**sem parâmetro para desligar**. Chamado sem produto devolve vazio **sem
consultar o banco**, e bloco vazio nunca vai ao modelo: vai o literal `NADA
ENCONTRADO`, porque vazio ele leria como "sem contexto" e responderia do
próprio bolso. Sem a guarda, o resultado ainda saía certo **por acidente da
semântica de NULL** — a mutação sobreviveu, e o teste novo pergunta a coisa
certa: tocou no banco?

`767fca1`: **ordenar não é filtrar.** Sem teto, "como conecto na impressora"
num Titan, que não tem impressora, entregava o passo a passo de ligar o
aparelho. O corte saiu de 40 perguntas rotuladas à mão:

| grupo | n | mediana do 1º | extremo |
|---|---:|---:|---|
| tem resposta no manual | 27 | 0,2185 | máximo 0,2850 |
| não tem resposta | 13 | 0,2789 | **mínimo 0,2590** |

`TETO_DE_DISTANCIA = 0.25` fica abaixo do mínimo das 13 sem resposta (0,2590)
e barra todas. Preserva 22 das 27, e os trechos entregues ao modelo caem de
160 para 25. Remedido em 10/09 contra a Base de Conhecimento: 21 de 27, margem
de **0,007**.

⚠️ O número é frágil, e está escrito assim no código. As populações se
sobrepõem entre 0,25 e 0,26 — "como coloco o aparelho em português" casa a
seção certa a 0,2533, e o corte mata. E as 27 foram escritas por quem já tinha
lido os manuais (`77f8b38`): **78% (21 de 27; eram 81% em 09/09) é o melhor
caso**, não a expectativa. Revisitar começa por remedir com pergunta de
cliente, não por mexer no número (método e perguntas em
`docs/decisoes-e-regras.md`, `00e4bf5`). Fiquei do lado apertado de propósito:
cortar acerto custa uma escalada; passar trecho errado custa instrução errada
num instrumento de medição legal.

### O quinto serviço, porque a API roda com um worker

`8930bb6`: o embedding não mora na API. O backend roda com `--workers 1`, e CPU
síncrona no event loop congela a API para todos — os 151 s da entrada de
01/09. A API fala HTTP em lote e **toda falha vira `None`**: NADA ENCONTRADO, e
ela escala com mensagem neutra. A dimensão (1024) é conferida no cliente.

`f89c6c3`: **a medição derrubou a minha própria justificativa.** Eu tinha
defendido o lote por economizar viagens de rede. Medido, o custo era memória:

| trechos por chamada | 1 | 8 | 24 | 74 (a base toda) |
|---|---:|---:|---:|---:|
| pico do serviço | 905 MB | 1,2 GB | 1,9 GB | 3,7 GB |

Num servidor com ~5,1 GB livres, compartilhados, que também compila as imagens:
eu economizaria 73 viagens de rede e compraria 2,7 GB. O teto ficou em **4**.

`f13cf12`: o modelo (bge-m3 quantizado) **baixa no build**, 543 MB, e não no
start, para reinício não depender do Hugging Face. Fica **preso por revisão e
SHA-256**, não por nome: embedding de um modelo não se compara com o de outro,
e a busca pioraria sem erro. Modelo que não carrega responde 503 com o motivo,
em vez de crashloop. ⚠️ **As rotas não têm autenticação**: a proteção é a porta
8080 não ser publicada.

### A conversa: seis trocas, e escalar encerra ela, não o técnico

`813ee0b`: a saudação continua sem modelo — previsível, instantânea, grátis. Do
segundo turno em diante entram três blocos: cadastro, base técnica e conversa.
O teto passou de duas falas para **seis trocas**, e ao estourar ela **escala**
em vez de emudecer. As guardas vêm antes do modelo, **inclusive o pedido de
humano**, para "quero falar com uma pessoa" funcionar com o LLM fora do ar.

Em 09/09 escalar passou a gravar `ai_enabled = False`, e aceitei fechar junto a
sugestão e o resumo do técnico. **Durou um dia.** Em 10/09 (`2622218`) vi que
isso tirava a ferramenta do técnico justo nos chamados em que a IA tinha
falhado, e o campo ganhou um irmão:

| Campo | Pergunta que responde | Quem escreve |
|---|---|---|
| `tickets.ai_enabled` | alguém quer a IA fora daqui? | o botão do técnico — e o cliente, quando pede uma pessoa |
| `tickets.helo_saiu` | a conversa dela acabou? | ela, nos quatro motivos de saída |

A exceção tem teste só para ela: no pedido explícito de humano os dois caem. A
saída grava histórico com o motivo. Migration nova, `b8w9x0y1z2a3`, aditiva, e
nasceu o teste que faltava no projeto: toda coluna do modelo existe depois do
`upgrade head` — com `create_all`, a suíte fica verde com coluna sem migration.

### A equipe só é chamada quando ela sai de cena

`f2421ac`: com ela respondendo a cada turno, cada técnico e cada admin
receberia até **seis notificações por chamado**, cinco delas "Triagem
concluída" com a conversa em andamento — e toda saída dizia "o cliente pediu
para falar com uma pessoa". Agora o aviso sai só na saída, com o motivo:

| Motivo da saída | Título do aviso |
|---|---|
| o cliente pediu uma pessoa | "Cliente pediu atendimento humano — {protocolo}" |
| o modelo escalou (motivo dele, inteiro), o teto de 6 trocas, a IA não respondeu | "Helô passou o chamado — {protocolo}" |

O tipo continua `ticket_updated`: valor novo no enum custaria `ALTER TYPE` numa
migration de boot. A mutação que tirava a guarda do WebSocket passava no teste
do POST — e é pelo WebSocket que a mensagem chega. Em `3ad7e94` o mypy do CI
pegou o que o meu laço local não rodava: property não estreita tipo.

### O SAVEPOINT: falha dela não custa a mensagem do cliente

`74455fe`, de uma varredura pelo padrão *era raro com ela falando uma vez, vira
constante com ela falando seis*. A fala dela nasce no mesmo commit da fala do
cliente, e um defeito dentro dela **apagava o que o cliente tinha acabado de
escrever**. Em PostgreSQL, só `except` não protege: o erro aborta a transação
e o commit seguinte morre — idêntico a não ter guarda, **com o agravante de
parecer protegido**. Agora ela roda em `begin_nested()`, com `logger.exception`.

A primeira versão do teste não pegava a mutação que troca o SAVEPOINT por
`try/except`: terminava num `flush` vazio, que não toca o banco. De quebra, a
janela da sugestão ao técnico (10 mensagens) cortava a resposta do cliente à
triagem; passou a ser `FALAS_MAXIMAS + TROCAS_MAXIMAS`.

### A migration passou a recusar banco remoto

O `.env` de desenvolvimento aponta para produção, e a Fase 2 trazia a primeira
migration que exige uma extensão. `161c973` pôs no `alembic/env.py`, antes de
qualquer conexão, uma trava **por alvo**, não por comando: host local passa;
host remoto exige `ALEMBIC_ALVO_REMOTO_LIBERADO` exatamente `"1"` (`true` e
`sim` não liberam); URL ilegível passa, para a trava nunca ser o motivo de o
contêiner não subir. A liberação vive no `start.sh`, não no painel: esquecer
uma variável de painel derrubaria o deploy. Travar alvo local foi recusado —
ensinaria a exportar a liberação no `.bashrc`.

⚠️ Continua sendo trava, não conserto: **script avulso não passa por ela**, e o
`importa_manuais_para_kb.py --aplicar` escreve onde o `.env` apontar.

### A base passou a ser a Base de Conhecimento, e o suporte ganhou um poder sem saber

Decisão do cliente em 10/09, corrigindo a de 08/09. Escrevi o plano antes do
código (`b279d5b`), e `06ec337` implementou: a busca enxerga artigo publicado,
com `helo_pode_ler = true` e do produto do chamado — ou sem produto, que vale
para todos. **Os três filtros rodam ao vivo.** Recusei marcar por tag (texto
livre muda comportamento em silêncio) e o opt-in: com um artigo publicado
(número meu, de 10/09, não medido) ele não protegia nada. Uma varredura de
5 min indexa pelo hash do corte; os manuais entram por script, **em rascunho**.

| Onde | Vínculo de produto ausente | Por quê |
|---|---|---|
| tela da Base de Conhecimento | vale para **todos** os aparelhos | é escolha de quem escreveu |
| script de importação | **erro fatal** | quem cria é máquina; ninguém escolheu nada |

⚠️ **Publicar artigo passou a mudar o que a Helô diz ao cliente**, com a fonte
citada, e o suporte não foi avisado. **A tela da KB não tem o campo
`helo_pode_ler`**: pela tela, todo artigo nasce e fica marcado para ela. E o
filtro de tipo morreu: ficha com preço publicada na Base vira fonte.

A `a7v8w9x0y1z2` foi **reescrita no lugar** em vez de ganhar uma migration
destrutiva no boot — seguro só porque ainda não estava na main. Os merges da
main na branch pegaram o que o git não via:

| Merge | O que passaria limpo | Conserto |
|---|---|---|
| `0a3f96a` | dois heads (a `a7v8` e a do SLA com o mesmo pai): `upgrade head` recusa no boot | re-parentar a da Helô |
| `0a3f96a` | chamadas a `_record_history`, renomeada na branch para `registra_historico`: sem conflito, e `NameError` | trocar as duas chamadas |
| `b501ed3` | dois heads de novo, com a biblioteca; o `alembic heads` local não via, o CI no merge ref pegou | re-parentar dentro do merge |

### Lições de método que ficaram nos commits

- **Exigir em vez de criar**: privilégio de um passo de uma vez não vira
  privilégio do boot para sempre.
- **Mutação acha o que o teste verde esconde**: o NULL que acertava por
  acidente, o `flush` vazio, a guarda do WebSocket coberta só pelo POST.
- **`create_all` esconde migration faltando, e o `alembic check` não compara
  `server_default`**: `func.false()` no modelo derrubou 18 testes e o check
  passou.
- **O `alembic heads` local só vê a branch, e o merge não enxerga rename.**
- **Medir antes de justificar, e o viés vai junto do número.** Uma observação
  não sustenta conserto: das duas hipóteses para o `8.2`, a A caiu e a B virou
  dívida.
- **O formatador do backend é o black**: um `ruff format` reescreveu um assert
  alheio (`1e90338`), e virou regra escrita.

### O que ficou em aberto

- **Dívidas com gatilho** (`docs/decisoes-e-regras.md`): o teto de 0,25
  depende do acervo (46 trechos hoje); o trecho genérico domina a busca (quando
  houver manual para mais de três produtos); editar um artigo reindexa todos os
  trechos dele; o `.env` aponta para produção.
- **Só três dos sete produtos têm manual técnico** (Titan, Phoebus, iBlow 10
  Pro). Nos outros quatro ela sempre escala. É escopo do cliente.
- **Ligar a Helô está travado pela LGPD**: a Política de Privacidade tem
  marcador em aberto e os Termos de Uso não existem.
- **Chamado sem produto não recebe nada**, nem o artigo universal — decisão de
  10/09 (`0b82bc6`): todos os aparelhos não é o mesmo que nenhum.
- **Duas contradições dos manuais esperam o suporte técnico**: a autonomia do
  Titan (8.000 testes por carga numa bateria Ni-MH de 400 mAh) e qual contato é
  o canal do cliente. O Titan tem manual na base.
- **O `PATCH` de artigo com `null` explícito dá 500** — anterior à Helô
  (`3db616c`), lido e não consertado, por decisão.
- **A `a7v8w9x0y1z2` está na main e agora é imutável**: conserto nela vira
  revision nova. A docstring dela ainda diz que ela "só existe nesta
  branch"; é código, e fica para um commit próprio. O `Changelog.md`
  alcançou esta entrada em 11/09: a coluna `helo_saiu`, a `b8w9x0y1z2a3`, a
  trava do alembic e as seis migrations estão no bloco [Não publicado].

---

## 10/09/2026 — Quatro consertos vistos em produção, feriado no relógio do SLA e a biblioteca

Dia de fechar o que o deploy da véspera revelou, e de integrar as duas frentes
que estavam em branch. **186 commits desde o último registro aqui** (02/09 a
10/09): a adoção do design system inteira, mais SLA, biblioteca e Helô.

### ⚠️ Se algo quebrar hoje ou nos próximos dias, comece por aqui

| Sintoma | Causa provável | Onde olhar |
|---|---|---|
| **A interface inteira parece outra** | é o esperado: a v1.13.0 subiu com o design system adotado nas 22 telas | `docs/design-system-migration/CHECKPOINT-4.md`, e as 50 fotos em `fase-16/screenshots` |
| **Prazo de SLA menor do que era** | os prazos foram cortados pela metade em 08/09 e passaram a contar em **minutos** | `backend/app/utils/sla.py`; a Crítica responde em **30 min** |
| **A Crítica mostra "30min" e não "0,5h"** | é o esperado: prazo que não é hora cheia agora aparece exato | `SlaConfigPage.tsx`, `descreveMinutos` |
| **Não consigo resolver um chamado fora do prazo** | o backend passou a exigir justificativa, e **a tela não tem o campo**: pela interface, volta 422 sem ter onde escrever o motivo | `feat(sla): justificativa obrigatoria ao resolver chamado fora do prazo`, 09/09; o 422 sai de `backend/app/routers/tickets.py` |
| **Prazo "pulou" um dia sem motivo** | feriado nacional entrou no relógio | `backend/app/utils/feriados.py`. Carnaval é **calculado** a partir da Páscoa; feriado municipal **não** entra |
| **A Helô ficou calada num chamado** | por desenho: ela cala quando um humano já está na conversa | `fix: a Helo cala quando um humano ja esta na conversa`, 08/09 |
| **Filtro de tela sumiu ou mudou de forma** | o `FilterSelect` foi removido; 17 filtros viraram `Select` nativo ou `Selector` com busca | decisão D9.2 |
| **Excluir agora abre modal em vez de `confirm()`** | é o esperado: o último `confirm()` do sistema saiu | decisão D9.3 |
| **`npm run dev` não abre** | a porta é a **5190**, não a 5173 | `frontend/vite.config.ts`, com `strictPort` |

> **Correção deste registro (11/09).** A linha da justificativa dava a entender
> um recurso inteiro. É só backend: a mensagem de `105878d` diz que o modal do
> front vem depois, e em `9c8c068` nada em `frontend/src` manda
> `sla_breach_justification`. Ela veio no PR #4, o mesmo do SLA em minutos que
> os consertos abaixo viram em produção; se foi junto, o 422 sem campo já
> acontece hoje. Isso eu não medi.

### Os quatro defeitos da /sla-config, e o que eles tinham em comum

Vistos em produção, na tela de Configuração de SLA. Os quatro saíram em `fix:`
separados, cada um com teste e cada um construindo sozinho.

| # | O que se via | A causa |
|---|---|---|
| 1 | A Crítica mostrava **`nullh`** | um **tipo que mentia**: o front declarava `response_time_hours: number`, e o backend manda `int \| None` |
| 2 | O subtítulo prometia **08h–18h** | a jornada real é 08h–17h, e o relógio do SLA já contava nove horas |
| 3 | Editar a Crítica **apagava** os 30 min | o formulário só falava em horas inteiras, e não conseguia escrever aquele valor |
| 4 | A lista mostrava **`—`** onde havia dado | o traço era certo enquanto o valor não existia; depois do #3, passou a esconder |

O primeiro é o que vale guardar. `formatHours(null)` não explodia: `null < 24`
é `true`, porque o `null` vira 0 na comparação, e a interpolação escrevia
`${null}h`. **Nem o TypeScript nem o runtime deram um pio** — porque o tipo
dizia que aquilo não podia acontecer. Tipo que mente custa mais caro que tipo
ausente: ele desliga a única checagem que havia.

E o conserto do #1 cobrou o #3 na hora: com `number | null`, o modal deixou de
compilar, e foi assim que o vizinho apareceu.

### O formulário passou a falar minutos, e por que não tem seletor de unidade

A alternativa era um campo numérico com unidade (minutos/horas). Foi recusada
por um motivo concreto: **trocar "minutos" para "horas" sem mexer no número
multiplica o prazo por 60 sem pedir nada**, e o formulário passaria a converter
nos dois sentidos — que é onde esse erro mora.

Em minutos ele não converte: é a mesma unidade do banco, a ida e a volta são
identidade, e o único número que existe tem um significado só. A conversão
(`= 30min`, `= 3d`) é feedback de leitura, sem um segundo campo capaz de
discordar dela. O mesmo formatador serve a lista e a dica de edição, com um caso
prendendo isso de fora.

### Feriado nacional no relógio, e o que ele NÃO cobre

O SLA passou a pular feriado nacional. O **Carnaval é calculado** a partir da
Páscoa (via `dateutil.easter`), e não escrito à mão ano a ano.

⚠️ **Feriado municipal e ponto facultativo por decreto não entram.** Está dito
no próprio arquivo, e é decisão consciente, não esquecimento.

### Biblioteca de arquivos frequentes

Arquivos que a equipe manda toda hora deixam de ser reenviados: ficam numa
biblioteca e são anexados à conversa a partir de lá.

> **Correção deste registro (11/09).** Escrito assim, parecia que a equipe já
> usa. **Por enquanto é só backend** (`backend/app/routers/library.py`): o PR #6
> (`0118e77`) não tem nenhum arquivo em `frontend/`, e nenhuma tela chama as
> rotas `/library`.

### As três advisories do front, e nenhuma virou baseline

O gate de dependências ficou vermelho com `js-yaml` (high), `vitest` e
`baseline-browser-mapping`. **As três tinham correção**, então nenhuma entrou no
baseline — a regra do arquivo é clara: baseline só quando não há alcance **e**
não há conserto.

A pergunta foi respondida antes do conserto assim mesmo. Para a *high*: o
`js-yaml` só chega ao projeto por `eslint → @eslint/eslintrc`, o app não faz
parse de YAML, e ele não aparece no `dist/`. Esse último ponto só vale porque a
régua foi provada antes — quatro controles positivos (`recharts`, `axios`,
`--surface`, `Plus Jakarta`) disparam no mesmo `grep`. **Grep negativo sobre
código minificado não prova nada até você mostrar que ele sabe falar.**

Efeito colateral bom: subir a família do `vitest` fechou junto as **três
críticas** do `@vitest/browser` que estavam aceitas desde 02/09. O gate então
acusou seis entradas obsoletas, e elas saíram.

```
critical 2 → 0   high 9 → 8   moderate 3 → 0   total 15 → 9
```

### A régua que passava por não ter medido — a segunda da família

Descoberto ao consertar o #1: eu vinha rodando `npx tsc --noEmit` e reportando
"limpo". O `tsconfig.json` do front é **arquivo-solução**: `"files": []` com
três `references`. Medido:

```
npx tsc --noEmit --listFiles | grep -c "src/"   →   0
```

**Ele não olhava arquivo nenhum.** Quem pegou os erros foi o `npm run build`,
que roda `tsc -b`. É a segunda ocorrência da mesma família — a primeira foi o
eslint sem bloco para `.mjs`, que aplicava zero regra a todos os scripts.

Use **`npm run typecheck`** (que é `tsc -b`). Registrado em `DECISOES.md`.

---

## 09/09/2026 — A v1.13.0 sai com o design system, e o SLA passa a cobrar justificativa

### O que foi ao ar

- **v1.13.0**, com a interface alinhada ao design system nas 22 telas.
- Checkpoint 4 fechado pelo portão de evidência: catraca, fichas da §29 e as 50
  fotos com a API interceptada.

> **Correção deste registro.** Eu tinha escrito aqui que a *justificativa
> obrigatória ao resolver fora do prazo* saiu junto. **Não saiu.** O commit
> (`105878d`) é de 09/09, mas **não é ancestral de `5e7712b`** — a v1.13.0 foi
> declarada sem ele. O erro veio de datar por dia em vez de por ancestralidade,
> que é a mesma armadilha que o fatiamento do `Changelog.md` desfez hoje:
> commit feito em branch tem data antes de estar na árvore. Ele consta como
> não publicado.

### O Checkpoint 4, em três pernas

| medida | antes da Fase 11 | agora |
|---|---:|---:|
| pares de cor abaixo de AA (4,5:1) | 49 | **2** |
| cores cheias de significado como texto | 28 | **1** |

Os dois que restam são do `QuickReplyPicker` e do `ForbiddenPage`, telas que a
fase não alcançou. **Nenhum é resíduo de tela migrada.**

As 50 fotos fecharam duas execuções seguidas com **0 pixel de diferença**. A
régua de comparação é por tolerância declarada (≤8 por canal, ≤1% de área, e a
diferença tem de estar espalhada), e o comparador conta os nomes dos **dois
lados** — num contador só, "nenhuma diferença" e "nenhum arquivo" são a mesma
coisa.

### A lição do dia: mecanismo certo, conjunto com buraco

O mesmo defeito apareceu **quatro vezes**, em contextos sem relação:

| onde | a régua acertava em | e o conjunto faltava |
|---|---|---|
| tabela de hashes do pacote | comparar SHA256 | a linha do `colors.css`, parada por quatro emendas |
| `campos-aria` | as seis afirmações de cada caso | a lista de implementadores — o `Select` nunca entrou |
| catraca de contraste | medir par de cor | o recorte do arquivo — contava comentário |
| trava do gráfico | comparar duas leituras | a lista de elementos — lia `path`, ignorava `circle` |

É difícil de ver porque **tudo que está dentro do conjunto passa**. A pergunta
que o encontra: *sobre o que exatamente esta régua opera, e quem decidiu esse
conjunto?*

### Duas decisões de forma, que mudam o uso

- **D9.2 — filtros:** os 17 filtros ganharam nome acessível; lista curta e
  conhecida usa `Select` nativo, lista longa usa `Selector` com busca. O
  `FilterSelect` ficou sem consumidor e **saiu**.
- **D9.3 — exclusão:** virou uma forma só, modal com Cancelar/Excluir. O
  **último `confirm()` do sistema saiu**.

### O que eu recusei fazer, e por quê

Pedi para rebatizar em português os dez commits mais antigos da branch. Não fiz:
eles são os mais antigos, reescrevê-los trocaria o SHA dos 145, e **48
referências** a esses SHAs virariam ponteiro órfão — 13 dentro das próprias
mensagens, 31 em documentos versionados e 4 no repositório compartilhado já
publicado. Um SHA morto continua com cara de SHA e não dá erro em lugar nenhum.

---

## 08/09/2026 — A Fase 16 fecha as 22 telas, e o SLA passa a contar em minutos

O dia mais longo da adoção: 52 commits, um agente por tela, sem sobreposição.

### O que muda para quem usa

- **Prazos de SLA pela metade, contados em minutos.** A Crítica passou a
  responder em 30 min — valor que a tela **não conseguia escrever**, e que
  entrou por script. Foi essa impossibilidade que gerou os defeitos de 10/09.
- **A Helô cala quando um humano já está na conversa.**
- 13 telas perderam SVG solto, classe crua e cor de significado como texto.

### O que as telas ganharam de acessibilidade

Rótulos soltos ganharam campo, listas inalcançáveis por teclado passaram a ser
alcançáveis, barras de comparação viraram `role="img"` com a proporção no rótulo
(“Hardware: 6 chamados, 25% do total”), e o gráfico deixou de ler o tema.

### A catraca contava a explicação do conserto como defeito

Três das quatro cores cheias que restavam estavam **em comentário** — o próprio
texto que cada tela migrada ganhou dizendo qual cor saiu dali.

Isso é pior que um número errado: **cria pressão para não explicar o que foi
removido**, que é o contrário do que esses comentários existem para fazer. O
corte passou a ser um varredor de caractere que rastreia string, porque a classe
mora dentro de uma string (`className="text-danger"`) — e um corte que apagasse
strings mediria zero em tudo e pareceria consertado.

E a **mutação me corrigiu no caminho**: eu tinha posto uma normalização de CRLF
com um comentário dizendo que ela era a defesa contra a armadilha do `\r`.
Mutei-a e o caso continuou passando — ela era **inerte**. Linha morta com cara
de load-bearing é pior que linha nenhuma.

---

## 04/09/2026 — Fase 10, Checkpoint 2, e a prioridade passa a ter fonte única

- Os **584 usos dos aliases do D2** saíram, com zero pixel de diferença.
- A **prioridade** ganhou fonte única (`lib/prioridade.ts`) e o rótulo foi ao
  feminino — "Crítica", e não "Crítico". Duas telas do mesmo sistema diziam
  palavras diferentes para o mesmo dado.
- O `Modal` passou a devolver o foco a quem o abriu; as abas passaram a entregar
  o contrato que os papéis prometiam.
- A galeria de componentes passou a ser medida **no navegador de verdade**, e
  não só em DOM virtual — classe não é medida em jsdom, que não aplica CSS.

---

## 03/09/2026 — Os primitivos, e a catraca de contraste nasce

Fases 7, 8 e 9. `Switch`, `Checkbox`, `FileUpload` e `Textarea` entraram como
primitivos; os **três seletores viraram um**; `Table`, `Pagination`, `Badge`,
`Input`, `Select` e `SlaChip` adotaram os tokens.

Ganhos que o usuário sente: **ordenar tabela deixou de ser ação só de mouse**, a
página atual da paginação deixou de ser um botão desabilitado, o erro de
formulário passou a chegar a quem não o vê, e o estado do antivírus no anexo
deixou de ser invisível.

A **catraca de contraste** entrou no repo com 13 casos de prova e linha de base
em 51 pares. Ela falha nos dois sentidos: subir reprova, e descer sem atualizar
a linha de base também — número não afrouxa sozinho.

---

## 02/09/2026 — Os tokens do design system, e o gate de dependências

Fases 0 a 6, e o Checkpoint 1.

- Os sete arquivos de token entraram como **cópia byte a byte** do pacote, com
  os SHA256 em `VERSION.md` (depois virou teste que se mede sozinho).
- A fonte passou a vir do pacote, e não do Google — enquanto os dois conviveram,
  ela era pedida duas vezes.
- 563 classes `dark:` começaram a sair, onde havia token semântico.
- O texto do botão primário no escuro saiu de **2,69:1 para 5,11:1**.

### O gate de auditoria de dependências

Nasceu aqui, com **chave por advisory e não por pacote**. A primeira versão
indexava por pacote e tinha um buraco que anulava o gate: advisory **novo** num
pacote já listado passava calado — justo o que ele existe para pegar. Pior, a
justificativa acabava escrita para um aviso e herdada por todos os outros do
mesmo pacote.

---

## 01/09/2026 — Auditoria nova, e o dia em que produção recebeu quatro correções de segurança

Auditoria independente do repositório inteiro, pedida do zero e não como
continuação da de agosto. O relatório completo está no artefato; aqui fica o que
mudou em produção e **o que olhar se algo quebrar**.

### ⚠️ Se algo quebrar hoje ou nos próximos dias, comece por aqui

O deploy de hoje trouxe quatro mudanças que tocam caminhos diferentes. Esta
tabela existe para encurtar o diagnóstico:

| Sintoma | Causa provável | Onde olhar |
|---|---|---|
| **Backend não sobe**, log fala em STARTTLS | `SMTP_TLS=true` voltou no EasyPanel | `app/core/config.py`, guarda do CVE-2026-55558. A mensagem diz a saída: porta 465, `SMTP_SSL=true` |
| **Backend não sobe**, log fala em SMTP_TLS e SMTP_SSL juntos | as duas variáveis ligadas ao mesmo tempo | mesma guarda; escolha uma |
| **E-mail parou de sair** | porta/TLS trocados no painel | `SMTP_PORT=465`, `SMTP_TLS=false`, `SMTP_SSL=true`. Diagnóstico: `python -m scripts.testa_smtp destino@x.com` de dentro do contêiner |
| **Download de anexo com múltiplas faixas dá 416** | é o esperado agora | `app/routers/files.py`, `_recusa_range_perigoso`. Multi-range foi recusado de propósito — ele já estava quebrado no starlette |
| **Download dá 431** | cabeçalho `Range` acima de 128 bytes | mesma guarda. Cliente legítimo não chega perto disso |
| **Consulta de CEP/CNPJ dá 429** | teto de 50/hora **por usuário** (era 30 até 24/12/2026) | `rate_limit_consulta_externa`. Conta CEP e CNPJ juntos, e cache **não** poupa cota |
| **CEP/CNPJ dá 503** | provedor externo fora do ar | antes isto era **500**. O 503 é a melhoria: o defeito não é nosso |
| **CEP devolve endereço antigo** | cache de 30 dias | `app/services/consulta_externa.py`. Não há invalidação manual |
| **Erro estranho de validação, formato diferente** | upgrade de FastAPI 0.115 → 0.141 | os 925 testes não cobrem formato de erro nem shape do OpenAPI |

### O upgrade que não corrigiu o que dizia corrigir

Subi FastAPI 0.115.12 → 0.141.1 e starlette 0.46.2 → 0.51.0 por causa do
**PYSEC-2026-1942**: DoS quadrático por cabeçalho `Range` no `FileResponse`. O
`/files/{token}` usa `FileResponse` e é o único do projeto.

O `pip-audit` parou de reportar o aviso depois do upgrade. **Fui medir e o
comportamento continuava lá.** O laço de mesclagem do `_parse_range_header`
segue aninhado na 0.51.0, e `_parse_ranges` não tem teto de quantidade:

```
    500 faixas ->    10 ms
   1000 faixas ->    43 ms   (4,3x)
   4000 faixas ->   821 ms
  16000 faixas -> 11874 ms
```

Dobrar a quantidade quadruplica o tempo. Ponta a ponta contra uvicorn real, um
cabeçalho de **626 KB com 50 mil faixas foi aceito e ocupou o processo por 151
segundos**. Como o parsing é CPU síncrona no event loop e o deploy roda
`--workers 1`, uma requisição congela a API para todos.

Minha primeira medição deu linear e estava **errada**: usei faixas decrescentes,
que entram na posição zero e saem do laço interno na primeira iteração. O pior
caso é crescente, que força varrer a lista inteira antes do `append`.

A mitigação ficou na nossa camada — guarda O(1) antes do `FileResponse`, que
mede o comprimento e procura uma vírgula, sem fazer parsing. **151 segundos
viraram 0,01.** Multi-range é recusado inteiro porque já estava quebrado no
starlette, conferido contra a 0.46.2 isolada.

**A lição, que vale além deste caso:** "o advisory sumiu do `pip-audit`" e "a
vulnerabilidade foi corrigida" são afirmações diferentes. A primeira é sobre um
banco de dados; a segunda, sobre comportamento. Só a medição separa as duas —
e eu emendei a mensagem do commit para não gravar no histórico uma alegação de
segurança falsa.

### O teto de CNPJ/CEP, e o balde que era por URL

Os dois endpoints saíam para `brasilapi` e `viacep` sem cache e sem teto. O
risco não é derrubar o HelpHS: é o **IP público do servidor levar bloqueio do
provedor**, e aí a funcionalidade morre para todo mundo sem aparecer em log
nenhum nosso.

Entrou cache no Redis — que já existia, não é infraestrutura nova — com TTL de
30 dias para CEP, 7 para CNPJ e **1 hora para "não encontrado"**. O negativo
importa: sem ele, varrer CEPs inválidos passaria inteiro por fora do cache, que
é o padrão de quem abusa, não de quem preenche formulário.

O teto é 30/hora **por usuário**, e o número tem origem: o gatilho no front é
`onBlur` com o campo completo, e os dois únicos chamadores são o onboarding e a
edição de perfil. Não existe entrada em massa.

**E aqui apareceu o achado que quase deixou o teto decorativo.** O slowapi usa
`key_style="url"` por padrão — o balde é o **caminho**. Como estes endpoints
levam o dado na URL, `/cep/01001000` e `/cep/01001001` contariam separado:
bastava variar o CEP para contornar. Corrigido com `key_style="endpoint"`. Os
limites antigos não mudam, porque têm caminho constante.

Descobri porque o teste falhou e fui ler o código do slowapi, em vez de ajustar
o teste até ficar verde.

Terceiro defeito que não estava no achado: **não havia `try/except` nenhum** nas
chamadas externas. Timeout do provedor virava **500** para o nosso usuário.

### STARTTLS, e uma mitigação que não precisou de upgrade

O `CVE-2026-55558` era o único aviso da auditoria **alcançável e sem
mitigação**: o `aiosmtplib` abaixo da 5.1.2 não descarta o buffer de recepção
antes do handshake do STARTTLS, e bytes lidos em texto claro sobrevivem à
fronteira. A correção pelo pacote exige subir `fastapi-mail` junto.

Mas o aviso afeta **só** quem faz o upgrade por STARTTLS. Com TLS implícito na
465 não existe perna em claro. Testei a porta contra o provedor sem enviar
e-mail e sem credencial — `smtp.resend.com:465` aceitou TLSv1.3 e anunciou
`AUTH`, com as mesmas extensões da 587.

Produção passou a `SMTP_PORT=465`, `SMTP_TLS=false`, `SMTP_SSL=true`, e o e-mail
de teste **chegou na caixa** — entrega real, não só "servidor aceitou".

E entrou uma **guarda de boot**, porque configuração não se defende sozinha: a
variável mora no painel, fora do repositório e de qualquer revisão de código.
Em produção e staging o backend agora **não sobe** com STARTTLS enquanto o
`aiosmtplib` instalado for vulnerável. A guarda lê a versão real do ambiente, e
é sobre a versão — não sobre STARTTLS em si: quando o pacote subir, a 587 volta
a ser escolha legítima sem ninguém precisar lembrar de mexer lá.

A ordem importou: **painel primeiro, deploy depois.** Invertido, o backend não
subiria.

### O que ficou em aberto

O **gate de auditoria de dependências no CI** — não existe ainda, e é por isso
que ninguém sabia que havia 24 avisos no backend. Vai nascer com baseline
justificado item a item: 13 IDs no backend e 14 no front, todos verificados por
comando, todos `NÃO APLICÁVEL` menos o CVE-2026-55558, que entra como
`MITIGATED_BY_CONFIG`.

Riscos residuais aceitos: CEP pode ficar até 30 dias desatualizado, cache hit
consome cota do teto, o timeout de 10s ainda segura uma requisição, e o
`_parse_range_header` do starlette continua quadrático — fechamos o caminho, não
o buraco. `FileResponse` novo em outro endpoint nasce vulnerável de novo, e hoje
isso é convenção, não trava.

---

## 27/08/2026 (noite) — O banco estava na internet, e o cadastro contava quem tem conta

### O achado que não estava em lista nenhuma

Usei o IP do servidor — que está no `.env` local — para responder outra pergunta,
e sondei as portas vizinhas. O **PostgreSQL de produção atende na internet
pública**: mandando só o handshake mínimo do protocolo, sem credencial e sem
consulta, ele responde `SCRAM-SHA-256`.

A senha é a única coisa entre o banco inteiro e o mundo. Não é invasão em curso e
o SCRAM é forte — é exposição, e é motivo para não seguir por inércia.

O que me incomoda além do fato: o **diagnóstico de segurança de agosto passou por
autenticação inteira e nunca perguntou "de onde dá para alcançar o banco?"**. O
mapa olhou o que a aplicação faz, não de onde ela é alcançável.

A receita para fechar sem tirar o acesso de ninguém ficou em
`docs/fechar-banco-para-a-internet.md`, com o túnel SSH como caminho recomendado
— o SSH já está lá, atualizado, e usa chave em vez de senha.

### O `#3.1`, parado desde agosto

O `POST /register` respondia 409 *"Este e-mail já está cadastrado"* — um oráculo
para quem tem uma lista de endereços. O desenho estava aprovado desde agosto e
adiado por uma razão boa: sem e-mail, a resposta neutra deixa a pessoa legítima
sem saída. O Resend do Erick destravou hoje.

A neutralidade ficou **por construção**: a resposta virou um schema que não
carrega dado de conta nenhum. Devolver `id` e `name` obrigaria a inventá-los no
caminho do e-mail existente, ou a devolver os da conta alheia — que vazaria mais
que o 409 que veio substituir.

### Três erros meus, e o padrão entre eles

Eu vinha repetindo que a **porta 8000 era pendência do Erick**. Não era: foi
resolvida em 26/08, e a memória registrava isso. Pior — escrevi um teste
justificando por que o `/auth/refresh` não tem limite, e o motivo principal que
dei já era falso quando escrevi.

Antes disso, registrei que os interruptores de IA "não estavam ligados a nada" e
que o SMTP faltava. As duas coisas mudaram em horas.

**Quatro fatos que registrei envelheceram em três dias**, e todos eram do tipo
"ainda não está feito" — que numa frente que anda em paralelo é sempre um retrato
datado. Nenhum foi descoberto por mim: apareceram quando o Rickelme mandou
conferir.

| | Antes | Depois |
|---|---|---|
| Testes backend | 858 | **863** |

---

## 27/08/2026 (tarde) — O resumo da IA lia o começo da conversa, não o fim

Fecha a Fase 5 na parte que não depende de decisão nenhuma. Três coisas, de
tamanhos bem diferentes.

### O bug de verdade

`summarize_conversation` juntava todas as mensagens em ordem cronológica e
guardava os **6000 primeiros caracteres**. O endpoint carregava 200 mensagens do
banco para jogar fora justamente as que importam: numa conversa longa, o resumo
descrevia como o chamado **começou**, e quem o abre está tentando descobrir onde
ele **está**.

O enunciado do problema nem dependia disso — título, categoria e status vão para
o prompt por fora.

Agora o corte guarda o fim e é **por mensagem**, não por caractere. Fatiar a
string produzia linha truncada no meio da frase, e o modelo recebia `"o erro é
TIMEO"` como se fosse conteúdo íntegro. O texto também avisa que houve corte,
porque quem lê precisa saber que não viu tudo.

### IA desligada deixou de responder como IA quebrada

Os três endpoints devolviam o mesmo 503 "tente novamente mais tarde" nos dois
casos — e com a flag desligada, retentar não ajuda nunca. A recusa virou
dependência, então acontece **antes** de carregar chamado e mensagens do banco.
A mensagem de provedor fora do ar continua mandando tentar de novo, porque ali
tentar de novo é a coisa certa.

### O endpoint sem teste

`improve-message` é o único que manda para fora texto que o técnico **ainda não
publicou**, e não tinha teste nenhum. Ganhou três: sucesso, provedor fora e
recusa para cliente.

### O que a frente da Helô já trouxe, e o que ainda não

O Welton subiu `users.ai_enabled` e `tickets.ai_enabled` (`8e9286c`) com o
helper `helo_pode_falar`, que combina os três níveis em conjunção — e sem
permitir religar num nível mais específico, que é a semântica certa.

⚠️ **Os interruptores ainda não estão ligados a nada.** `helo_pode_falar` não
tem chamador nenhum, e `ai_enabled` não é consultado no `chat.py` nem no
`tickets.py`. Para a Helô isso não muda nada (a conversa dela ainda não existe),
mas a mensagem do commit diz que desligar no chamado já cala "a classificação
automática e a sugestão de resposta" — e essas duas **são recursos existentes
que continuam funcionando** com o interruptor desligado. É sequência de tijolo,
não erro; só não vale ler como se já valesse.

**E a flag por empresa continua sem existir**: os níveis são por usuário e por
chamado. O nível por CNPJ depende de a empresa existir como entidade ligada ao
cliente, que é a frente do `company_id`.

| | Antes | Depois |
|---|---|---|
| Testes backend | 800 | **821** |
| Cobertura | 87,6% | **87,7%** |

---

## 27/08/2026 — O chat sobrevive a mais de um worker

Fecha a Fase 3. Cada worker passa a assinar um canal Redis e reemitir para os
próprios sockets, então duas pessoas no mesmo chamado se enxergam mesmo caindo
em processos diferentes.

### O painel salvou o desenho

Submeti três propostas a um julgamento por três lentes antes de escrever. Os
juízes convergiram num defeito que **nenhuma das propostas tinha visto**: duas
delas punham a origem — o carimbo que impede o worker de entregar a própria
mensagem duas vezes — como variável de módulo.

Num processo só, dois `ConnectionManager` dividiriam esse carimbo, a supressão
de eco descartaria a mensagem que deveria atravessar, e **o teste de entrega
entre processos não teria como ser escrito**. Um desenho intestável exatamente
na propriedade que justifica a fase.

A origem virou atributo de instância. Mutar de volta para global derruba dois
testes.

### As decisões, cada uma com o teste que a sustenta

| Decisão | Por quê |
|---|---|
| Entrega local **antes** do publish | Publicar antes faria a latência do Redis atrasar o socket do mesmo processo — o caso mais comum. O teste afirma a ordem, não só o resultado |
| `publicar` nunca levanta | O chat hoje não usa Redis; dependência nova não pode piorar o que já funciona. Teste com o broker quebrado exige que o socket local receba assim mesmo |
| Canal único, chamado no envelope | Canal por chamado obrigaria rede dentro do `connect`/`disconnect`, que são síncronos |
| Log só na **transição** | Uma linha por tentativa vira inundação numa queda de Redis. O teste deixa ~20 tentativas correrem e exige no máximo um aviso |

### O `--workers 1` fica, e o comentário mudou de razão

O `start.sh` dizia que não havia backplane. Agora há, e deixar isso escrito
enganaria a próxima pessoa. O número segue em 1 por **estágio**: com um worker o
assinante já sobe, publica e descarta o próprio eco, então fica exercitado em
produção sem risco nenhum. O readiness passou a reportar
`chat_backplane.assinado`; depois de alguns dias com a assinatura de pé, subir
vira trocar um número com evidência atrás.

**Resíduo assumido, escrito no código:** pub/sub não guarda nada. Durante uma
reassinatura, o que os outros publicarem para aquele worker se perde. Fica no
banco e aparece no F5 — mas ninguém sabe que precisa dar F5. Resolver de verdade
pede Redis Streams.

---

## 26/08/2026 (noite) — Rate limit, correlação de log, e uma migration que não subia

Três frentes numa tarde, mais um incidente que eu mesmo causei.

### O incidente: duas migrations com o mesmo id

Eu e a frente paralela criamos migrations com o id `v2q3r4s5t6u7` — partimos do
mesmo head e escolhemos o próximo da sequência ao mesmo tempo. O efeito não é
teste vermelho: `alembic upgrade head` recusa com "Multiple head revisions" e o
`start.sh` morre **antes** do uvicorn.

Ficou assim no `origin/main` por algumas horas. Qualquer deploy do backend teria
falhado — com o EasyPanel mostrando build verde e o container antigo
continuando a servir, que é o sintoma mais confuso possível.

A primeira tentativa de conserto **colidiu de novo**: a outra frente tinha
avançado três migrations, não uma.

E no mesmo dia deixei o CI vermelho por outro descuido meu: inseri um import por
`sed`, o bloco ficou fora de ordem, e eu rodei `black` e `mypy` naquele arquivo
mas **não o `ruff`** — que é o que o CI roda.

**Duas regras que passam a valer:** rodar `alembic heads` e confirmar um head só
sempre que criar migration; e rodar `ruff check .` da raiz do `backend/`, não só
nos arquivos tocados.

### Rate limiting — metade feita, e uma retirada deliberada

`/reset-password` e `/verify-email` não tinham limite nenhum; o primeiro é um
caminho de **escrita** que troca senha a partir de um token. O knob virou três,
um por modelo de ameaça, porque um só reaproveitado em quatro endpoints fazia
apertar o login apertar junto o cadastro.

O `Retry-After` passa a sair da janela real do limiter. Há teste que adianta o
relógio e exige que o número encolha junto — sem ele, uma constante de 900
passaria em qualquer asserção de intervalo.

**O `/refresh` ficou de fora, de propósito.** Com `FORWARDED_ALLOW_IPS` vazio o
rate limit enxerga o IP do proxy — um balde único para o sistema inteiro, como o
próprio `config.py` documenta. E o `/refresh` é chamado automaticamente pelo
interceptor de toda sessão ativa: um limite por IP ali deslogaria a empresa
inteira assim que o volume normal passasse do teto. Trocaria um risco hipotético
por uma indisponibilidade certa. Está registrado em teste, com o motivo.

### Correlação de log

O backend não tinha **nada**: nem `request_id`, nem `ContextVar`, nem middleware
que não fosse o CORS. Cada linha era um evento solto.

Agora toda requisição tem um id que atravessa o cabeçalho, o contexto e todas as
linhas — então o `serialize=True` que já estava ligado passa a produzir JSON
*com* campo, em vez de JSON sem nada além da mensagem.

Middleware **ASGI puro**, não `BaseHTTPMiddleware`: o do Starlette embrulha a
requisição em tasks e interfere em streaming, `BackgroundTasks` e propagação de
exceção — exatamente o que este projeto usa. Há teste de que 422, 404 e os
cabeçalhos de CORS continuam idênticos.

O `X-Request-ID` de fora é **adotado, mas conferido**: ele entra em toda linha de
log, então ecoar entrada arbitrária ali é injeção de log — uma quebra de linha
forja registros inteiros.

E oito linhas de `auth.py` logavam e-mail em claro. A pior registrava o e-mail
**digitado** numa tentativa falha: de quem não tem conta, e às vezes a senha,
quando a pessoa erra o campo.

### WebSocket

Duas defesas que o caminho HTTP tinha e o WS não: a **blacklist** (o logout
derrubava o HTTP e deixava o WebSocket aberto até o token vencer, até oito horas
depois) e o **teto de tamanho** — que não era só do WS: `ChatMessageCreate`
validava `min_length=1` e nenhum máximo, com a coluna em `Text`, então os dois
caminhos aceitavam megabytes.

**Um item do meu próprio plano foi retirado depois de ler o código:** trocar a
autorização inline do WS pelo `ensure_ticket_visible`. O helper é literalmente
uma comparação com `raise HTTPException(404)`; reusá-lo ali significaria
envolver um `raise` num `try/except` só para convertê-lo em close code. Seria
preferência, não correção.

### A varredura de contrato rendeu três defeitos

Depois do bug do refresh, varri os 18 serviços do front contra os schemas do
back procurando a mesma classe de defeito. Saíram dois, e a correção de um
revelou o terceiro:

| onde | o quê |
|---|---|
| filtro de usuários | "Suspenso" mandava um valor fora do enum → 422, a lista não carregava |
| calendário | `description: null` era ignorado → não dava para apagar a descrição |
| grupos | mesmo defeito, em `description` e `notes` |

Três outras pistas do mesmo formato foram lidas e **não** eram defeito — em
`tickets.py` e no `updateClientNotes` a atribuição é incondicional.

O console fez os dois primeiros e foi além do pedido: em vez de só remover as
oito ocorrências de "suspended", tornou `USER_STATUSES` a fonte única e tipou os
mapas por ela, então um estado inventado **para de compilar** em vez de virar
422. E trocou o teste que afirmava que gravar "suspended" funcionava por um que
**lê o enum do `models.py`** e compara — sem repetir a lista, porque lista
copiada volta a divergir.

| | Antes | Depois |
|---|---|---|
| Testes backend | 742 | **800** |
| Testes frontend | 314 | **315** |
| Cobertura backend | 86,9% | **87,6%** |

---

## 26/08/2026 (tarde) — Segundo fator para o staff, e um bug de sessão que ninguém tinha reportado

Primeira das cinco frentes de endurecimento. Começou por um diagnóstico do
código atual — não da memória da auditoria — e o diagnóstico achou coisa que
não estava na lista.

### O bug que apareceu sem ser procurado

Lendo o contrato de autenticação para planejar o MFA: o `/auth/refresh` devolve
`AccessTokenResponse` — três campos, **sem `refresh_token`**. O front declarava
que havia. O genérico do axios é uma afirmação sobre o runtime, não uma
verificação, então o TypeScript não tinha como reprovar: `data.refresh_token`
era `undefined`, e `localStorage.setItem` grava isso como a **string
`"undefined"`**, que é truthy e passa pela guarda.

O efeito não aparecia na renovação, e sim na seguinte. O refresh promete sete
dias; entregava **dezesseis horas** — uma renovação para gravar o lixo, outra
para morrer nele. Como o sintoma é "fui deslogado" e a reação é logar de novo,
o que reescreve o localStorage correto, isso podia nunca ter chegado como bug.

Os três mocks de `api.test.ts` descreviam um servidor que não existe, então o
interceptor tinha 100% de cobertura defendendo o defeito. Corrigidos. Entrou
também um teste no backend que fixa o **conjunto** de campos da resposta, não só
a presença — foi na folga entre as duas coisas que o front supôs um campo por
tempo indeterminado.

Aproveitei para varrer os 18 serviços do front contra os schemas do backend
procurando a mesma classe de defeito. Achou mais dois, **ainda não corrigidos**:

| onde | o quê |
|---|---|
| filtro de usuários | a opção "Suspenso" manda `status=suspended`, que não existe no enum — 422, a lista não carrega |
| calendário | `description: null` é ignorado no PATCH; não dá para apagar a descrição de um evento |

### O segundo fator

Antes de escrever, submeti o desenho do contrato de login a um painel
adversarial. **Ele derrubou a minha proposta**, e o motivo é real: o
`/auth/refresh` confere tipo, correspondência e status da conta — **nunca
`mfa_enabled`**. Sem apagar o refresh na ativação, quem já tivesse a senha e uma
sessão aberta seguiria renovando token por sete dias sem nunca ver um código. O
recurso falharia exatamente no caso em que alguém liga o MFA por desconfiar que
foi comprometido.

O que entrou, então:

- **Segredo cifrado, não hasheado.** Conferir o código exige recalculá-lo, então
  o servidor precisa recuperá-lo. O que protege é a chave morar fora do banco.
  Não existe chave default: uma chave versionada cifraria sem proteger de
  ninguém. Sem a variável, o recurso se declara indisponível e o login segue
  igual — nenhum boot é derrubado, ao contrário do que o guard de `CORS_ORIGINS`
  já custou em deploy.
- **Desafio em 403, não 200.** Com um 200 de desafio, um front que gravasse os
  tokens sem conferir reproduziria o bug de cima. O status diferente torna o
  erro impossível, não improvável.
- **Token de desafio opaco**, não um sexto tipo de JWT que dependeria de todo
  consumidor futuro de `decode_token` lembrar de conferir o `type`.
- **Nada falha para o lado de deixar entrar**: Redis fora, segredo ilegível,
  conta desativada no meio do caminho — tudo vira recusa, e há teste para cada.
- **`CHECK` no banco** proibindo `mfa_enabled` ligado sem segredo: esse par é
  uma conta trancada, e a regra caberia só no código até o dia em que um caminho
  de escrita novo esquecesse dela.

### O teste que mentia

O melhor retorno do dia veio de uma mutação que **sobreviveu**. Escrevi um teste
chamado "o mesmo desafio não serve duas vezes" e ele passava — mas mutando o
`consumir` para devolver sempre `True`, a suíte continuou verde. Ele provava o
antirreplay, não o uso único: sequencialmente, a segunda tentativa já morre na
leitura, porque o `DEL` apagou a chave. O retorno do `DEL` só importa numa
**corrida**.

Corrigir exigiu duas coisas: um teste com `asyncio.gather` e dar ao Redis falso
um `await asyncio.sleep(0)` em toda operação — sem ceder o event loop, duas
requisições sob `gather` correm sequencialmente e a corrida não acontece. Sem
isso eu teria commitado um teste que promete uma coisa e prova outra.

Dezenove mutações ao longo do dia, dezenove pegas depois disso.

### Decisões de escopo, ditas em voz alta

- **Sem códigos de recuperação.** A saída de emergência é o
  `scripts/desliga_mfa.py`, provado rodando em cinco cenários contra Postgres
  real. Com cinco pessoas de staff e o TI dentro de casa, um script operado por
  nós cobre o caso do celular perdido sem inventar mais uma superfície de
  credencial.
- **Sem leitor de QR.** Exigiria dependência nova no front para uma tela usada
  uma vez na vida por cinco pessoas. O segredo sai agrupado de quatro em quatro
  e o link `otpauth://` abre o app direto no celular.
- **Resíduo assumido:** apagar o refresh não invalida os access tokens já
  emitidos. A exposição cai de sete dias para 8 horas, **não para zero**. Fechar
  de verdade pede algo como `sessions_valid_after` no `get_current_user` — é a
  correção certa e é arquitetura nova, então fica como proposta separada.

### Antes de subir

1. **`MFA_SECRET_ENCRYPTION_KEY` no EasyPanel**, gerada com
   `Fernet.generate_key()`. Trocar essa chave depois torna ilegíveis os segredos
   já cadastrados.
2. **Front primeiro.** Se o backend subir antes, quem tiver ativado o MFA recebe
   um 403 que o front antigo não sabe ler.

| | Antes | Depois |
|---|---|---|
| Testes backend | 679 | **742** |
| Testes frontend | 305 | **314** |
| Cobertura backend | 86,5% | **86,9%** |
| Migrations | 22 | **23** |
| Dependências backend | — | `+pyotp`, `cryptography` pinada |

---

## 26/08/2026 — Fecho da auditoria do backend

Encerra o ciclo aberto em 24/08 com um code review de sistema inteiro: 17
routers, 24 modelos, 23 migrations, os serviços, o worker, o Docker e o CI.
As rodadas individuais estão registradas abaixo, por data; esta entrada é o
arco.

| | Antes | Depois |
|---|---|---|
| Achados abertos | 26 | **0** |
| Testes de backend | 574 | **679** (cobertura 86,5%) |
| Redes no CI | ruff, black, pytest | **+ mypy, + PostgreSQL real** |

### O que teria doído, e quando

Três achados não eram dívida — eram data marcada:

- **O protocolo travaria no 10.000º chamado do ano.** A busca do maior número
  ordenava texto, e `'HS-2026-9999' > 'HS-2026-10000'`. Depois desse chamado,
  nenhum outro poderia ser aberto até a virada do ano. A ~500/mês, faltavam
  cerca de vinte meses.
- **Nenhum e-mail sairia no dia em que o SMTP fosse ligado.** Com
  `SMTP_REPLY_TO` vazio — como nasce no `.env.example` — a montagem da
  mensagem levantava antes de qualquer tentativa de entrega, e o `except`
  registrava como falha de rede. Estava mascarado só porque não há SMTP.
- **O `PATCH /sla-configs/{id}` já estava quebrado**, em 100% das chamadas,
  desde que foi escrito: três kwargs que não existem no modelo. Configurar
  prazo de SLA pela interface nunca funcionou.

### As quatro vezes em que a auditoria errou

Vale mais registrar isto do que os acertos, porque diz como usar o documento:
em quatro dos vinte e seis achados, **quem foi implementar mediu e derrubou o
auditor**.

1. As anotações de retorno do `routers/sla.py` estavam corretas — seguir a
   auditoria teria trocado uma anotação certa por uma errada.
2. O `default=[]` da coluna não é o clássico argumento mutável: default de
   coluna vale na inserção, e `KBArticle().tags` é `None`.
3. O `mypy` **não** teria pegado o endpoint de SLA quebrado — modelo
   declarativo não tem `__init__` conferido. A rede que faltava era teste de
   endpoint.
4. O problema dos testes não era "SQLite tolera e esconde": as agregações do
   dashboard **não eram executadas contra banco nenhum**. Subir PostgreSQL no
   CI sem consumidor não acrescentaria nada — os testes vieram primeiro, o
   serviço depois.

### Dívidas registradas, com o gatilho de quando revisitar

Nenhuma é achado em aberto; são escolhas conscientes com a condição de saída
escrita:

| Dívida | Revisitar quando |
|---|---|
| Chat sem backplane (roda com 1 worker) | For preciso voltar a 2 workers — o backplane vem antes |
| Protocolo por leitura-e-escrita em vez de sequência | Colisão de protocolo aparecer no log |
| Prazo de resposta do SLA sem campo por ciclo | A operação precisar medir resposta do ciclo reaberto |
| Sem MFA para contas de staff | Houver conta de staff fora do time de TI |
| Contador de "artigo útil" sem registro de quem votou | O número for usado para decidir algo |
| Antivírus aceita anexo quando está fora do ar | O ClamAV estiver no ambiente e estável |

---

## 26/08/2026 — O A6, com o obstáculo desfeito

Ontem eu devolvi o A6 dizendo duas coisas. A primeira estava certa e foi
aceita: subir Postgres no CI sem consumidor não gate nada, porque as
agregações não são executadas contra banco nenhum. A segunda estava **errada**:
eu disse que não havia Postgres nesta máquina. Há — via `pgserver`, sem Docker,
na Rota B do `desenvolvimento-local.md`.

| Commit | O que foi feito |
|---|---|
| `205a893` | `fix:` **índice de `calendar_events`** declarado duas vezes |
| `fcd1f86` | `test:` **agregações do dashboard** contra PostgreSQL real |
| `docs:` | Este fechamento |

### Medir antes de escrever

O pedido foi explícito: o número primeiro, e um "não paga" com o número na mão
seria aceito. Medi:

| O quê | Custo |
|---|---|
| Subir o `pgserver` (uma vez, local) | 12,9 s |
| `create_all` das 24 tabelas | 1,2 s |
| Isolamento por transação revertida | **2 ms/teste** |
| Isolamento por `TRUNCATE` do subconjunto | 729 ms/teste |
| Funções com construção só-Postgres | 6 |
| Custo no CI (banco já de pé) | ~11 s |

Duas medições mudaram o desenho. A transação revertida é **365× mais barata**
que o `TRUNCATE`, então o isolamento por teste deixou de ser um custo a pesar.
E no Postgres o `create_all` vale para as 24 tabelas — o subconjunto que o
`test_groups.py` precisou é limitação do SQLite, não da abordagem.

Com 2 ms por teste e ~11 s no CI, contra seis funções sem gate nenhum, o número
paga. Segui.

### Medir já encontrou um defeito

A primeira tentativa de `create_all` falhou:
`relation "ix_calendar_events_start_date" already exists`. A coluna tinha
`index=True`, que já gera esse nome, e o `__table_args__` declarava um `Index()`
com o mesmo nome — duas definições, dois `CREATE INDEX`.

Não era bug vivo, e vale dizer por quê: em produção quem construiu o schema foi
o Alembic, e a migration cria o índice uma vez só. O banco está correto. O que
existia era divergência entre o modelo e a migration, invisível justamente
porque ninguém pedia `create_all` — e que travaria qualquer fixture montando o
schema a partir dos modelos.

O teste que fechou isso não prende esta linha: prende que **nenhum** índice
pode ser declarado duas vezes em toda a metadata. É de metadata, sem conexão,
então roda sempre.

### Nenhuma agregação falhou — e era o desfecho esperado

As cinco passaram de primeira contra Postgres real. Isso é consistente com o
que você verificou de fora: as agregações estão no ar e funcionando. O que se
compra aqui é proteção contra regressão.

Um teste que passa de primeira precisa ser validado por mutação, como manda a
casa. Troquei `isodow` por um campo inválido e o teste do relatório caiu com
`ProgrammingError` — a rede pega erro de dialeto, que é exatamente o que ela
existe para pegar.

A prioridade foi por risco, e o primeiro da fila é código meu: o
`_resumos_de_tecnicos`, reescrito na rodada do N+1 para agregar com `GROUP BY`,
era o único SQL novo que nunca tinha tocado um Postgres. Um dos testes afirma
que ele e a versão individual produzem os **mesmos números** — o contrato
daquele refatoramento, e se divergirem uma das duas telas mente.

### O que custou medição na fixture

Dois detalhes que só apareceram rodando, e ficaram escritos no arquivo:

A fixture do servidor é **síncrona** de propósito. Em fixture async de escopo
de módulo o pytest-asyncio dá um laço de evento por teste, e a conexão criada
no laço do módulo morre no primeiro uso — `transaction already deassociated
from connection`. Foi o primeiro erro que apareceu, e não tinha nada a ver com
as agregações.

E o serviço no CI entrou **por último**, depois de existir consumidor. Provei
os dois caminhos rodando: o do CI, simulando `TEST_POSTGRES_URL` com o banco já
de pé (5 passaram, 10,6 s), e o do skip, escondendo o `pgserver` para confirmar
que quem não tem Postgres continua com a suíte verde (5 pulados).

Suíte: 674 → 679 testes, verdes, cobertura 87%. mypy limpo. Sem migration. Nada
foi executado contra produção.

---

## 25/08/2026 (madrugada) — Cinco dos seis altos, e um que parei antes de fazer

Cinco entregues, um devolvido com a premissa corrigida. Seis commits.

| Commit | O que foi feito |
|---|---|
| `32f07de` | `fix:` **protocolo** deixa de travar no 10.000º chamado 🔴 |
| `ab791c3` | `fix:` **upload** deixa de materializar antes de medir 🔴 |
| `36bfc85` | `fix:` **TLS do SMTP** verificado; cadastro não espera o envio 🔴 |
| `9175752` | `fix:` **um worker** enquanto o chat for memória de processo |
| `79ef715` | `feat:` **`LLM_ENABLED`** desliga a IA sem apagar as chaves |
| `docs:` | Este fechamento |

### O A6 eu parei — e o motivo não é o previsto

O pedido era copiar o bloco `services: postgres:16` do `e2e.yml` e esperar
falhas, porque "os testes rodam em aiosqlite". Fui verificar antes de mexer, e
a premissa não se sustenta:

**Só o `test_groups.py` usa banco de verdade**, e ele escolhe SQLite em memória
de propósito, com o porquê escrito no próprio arquivo. É o único
`create_async_engine` da suíte inteira. Todo o resto mocka.

O `ci.yml` tem a variável `DATABASE_URL` e nenhum serviço — mas **nada se
conecta a ela**: o engine é criado na importação e nunca abre conexão, porque o
lifespan não roda sob `ASGITransport`.

Ou seja: subir o Postgres daria **zero falhas e zero cobertura nova**. Um
container em todo CI para não ser usado por ninguém — exatamente a
"configuração que mente" que passamos as últimas rodadas removendo.

E o achado de fundo é pior do que o descrito: as 26 construções só-Postgres do
`dashboard.py` (`date_trunc`, `isodow`, `count().filter()`, JSONB) **não passam
por tolerância do SQLite — elas não são executadas contra banco nenhum**. O
`test_dashboard.py` tem 9 testes, todos mockados. O que falta não é o serviço,
são os testes que executem essas queries.

O segundo obstáculo foi prático: não há Docker nem Postgres nesta máquina. Eu
escreveria esses testes, mas não conseguiria rodá-los — a primeira execução
seria no CI, contra a regra da casa de provar rodando. Preferi devolver com o
diagnóstico a empurrar teste que nunca vi passar.

### O menor conserto do dia impedia abrir chamado

O A2 é uma linha de `order_by`, e o efeito é o sistema parar. A sequência tem
4 dígitos e a ordenação é de texto, então a partir do 10.000º chamado do ano
`'HS-2026-9999' > 'HS-2026-10000'`. O máximo volta a 9999 **para sempre**, o
gerador propõe 10000 de novo, as cinco tentativas colidem no índice único e
nenhum chamado novo é aberto.

O A6 tinha sido posto antes justamente para tornar isto testável — mas a
tabela `tickets` compila no SQLite (ao contrário de `kb_articles`, com sua
coluna ARRAY), e comparação de texto é comparação de texto nos dois bancos. Deu
para testar em banco de verdade, verificável agora e rodando no CI de hoje.

Escolhi `length` desc antes do texto em vez de um CAST do sufixo para inteiro:
o CAST é mais direto de ler, mas estouraria no Postgres se uma linha com sufixo
não-numérico entrasse por fora do gerador. O `length` não tem como levantar.

### Testes que contam o que NÃO aconteceu

Dois itens desta rodada precisaram do mesmo tipo de teste, e vale registrar o
padrão porque ele se repete.

No A5, um teste que afirmasse só o `413` continuaria **verde** com a versão que
lê tudo primeiro — o status está certo nas duas. O que separa as duas versões é
quantos bytes o servidor aceitou antes de recusar, então é isso que o teste
conta: mandando 2 GB contra um limite de 64 KB, a leitura tem de parar perto do
limite.

No A8, um teste que afirmasse só `is None` passaria com a requisição sendo
feita e falhando — as funções já devolvem `None` quando falham. O que separa
"não mandou" de "mandou e deu errado" é a rede, então o teste conta
**construções de `httpx.AsyncClient`**: com a flag desligada, zero.

Esse segundo teste pagou na hora. Eu tinha posto a guarda nos dois helpers
`_call_openai` e `_call_anthropic`, achando que eram o ponto único — e o teste
mostrou quatro chamadas saindo mesmo assim. O `suggest_reply`, o
`summarize_conversation` e o `improve_message` montam as suas próprias
requisições; são oito construções de cliente HTTP no arquivo. A guarda foi para
as quatro entradas públicas.

### Um worker, e o lock que fica

O A3 é uma linha, e o que importa é o que vai junto. O `ConnectionManager`
guarda as conexões WebSocket na memória do processo: com dois workers, duas
pessoas no mesmo chamado caem em processos diferentes e não se ouvem — sem erro
nenhum, o que é o pior tipo de falha.

O lock no Redis do fechamento automático **fica**, mesmo sendo desnecessário
com um worker só. Voltar a dois é mudar um número no `start.sh`; sem o lock,
essa volta duplicaria histórico e notificação de cada chamado fechado, calada,
do mesmo jeito que a do chat. Remover agora seria trocar custo zero por
armadilha.

Três comentários no código afirmavam `--workers 2` e virariam mentira com a
mudança. Foram corrigidos para não depender do número — que é o ponto, porque
ele muda.

### O que a flag da IA existia para ser

O `LLM_ENABLED` nasce `true`, e a justificativa é a mesma que faz a flag
existir: desligar por padrão apagaria a classificação automática em produção no
deploy seguinte, sem ninguém pedir. Uma flag de emergência que muda
comportamento sozinha é o oposto de uma flag de emergência.

O que faltava não era a capacidade de parar — era parar **de forma
reversível**. Apagar as chaves do painel funciona e não tem volta sem ter as
chaves de novo.

Suíte: 668 → 673 testes, verdes, cobertura 86%. mypy limpo. Sem migration. Nada
foi executado contra produção.

---

## 25/08/2026 (fim da noite) — Os três altos baratos

Independentes entre si, poucas linhas cada, um commit por item. O mais barato
dos três era o único que quebrava uma funcionalidade inteira.

| Commit | O que foi feito |
|---|---|
| `45a1601` | `fix:` **anonimizar admin** vira privilégio de admin 🔴 |
| `43c3238` | `fix:` **PATCH de SLA** deixa de dar 500 em toda chamada 🔴 |
| `bdd1418` | `fix:` **rascunho da KB** some para quem não é da equipe 🔴 |
| `docs:` | Este fechamento |

### Três kwargs e uma funcionalidade que nunca funcionou

O A1 parecia o menor dos três: trocar `resource_type` por `entity_type` e mais
dois nomes. O tamanho do diff engana — **configurar prazo de SLA pela interface
nunca funcionou**. O `AuditLog` é construído depois de aplicar as mudanças e
antes do commit, então o `TypeError` derrubava a requisição inteira: 500 em
100% das chamadas, e a alteração nunca chegava ao banco.

O que vale registrar não é o erro, é por que ele durou tanto. Duas redes
falharam ao mesmo tempo, e nenhuma das duas por acaso:

O `test_sla.py` tinha **30 testes** — todos do motor de SLA, nenhum batendo no
endpoint. Um arquivo com trinta testes passa a impressão de coberto, e a
impressão é exatamente o que ele não deveria dar.

E o mypy, que acabou de ser ligado, **não pega isto**: modelo declarativo do
SQLAlchemy não tem `__init__` conferido — a mesma limitação que já tinha sido
medida quando se avaliou se ele teria pego o A1 da auditoria. Ligar o
verificador não substitui o teste de endpoint; ele fecha outra classe.

Por isso o segundo teste afirma os nomes dos campos da linha de auditoria, e
não só o 200: um `AuditLog` construído com qualquer nome passaria no primeiro.

### Exigir o ator no fetch, em vez de um helper de checagem

No A4 o pedido era extrair um helper e chamá-lo nos quatro pontos, no molde do
`ensure_ticket_visible`. Fiz um pouco diferente, e o motivo é a classe de erro
que se quer fechar.

Um helper de checagem separado depende de alguém lembrar de chamá-lo — que é
exatamente a falha que produziu o achado: a checagem existia no `GET` e os três
vizinhos não a repetiam. Então em vez de `_get_article_or_404(...)` seguido de
`ensure_article_visible(...)`, o **próprio fetch** passou a exigir o ator. Não
sobra caminho para carregar um artigo sem passar pela guarda; quem escrever o
próximo endpoint não tem como esquecer a linha, porque o parâmetro é
obrigatório.

Há uma diferença de desenho em relação ao `ensure_ticket_visible` que vale dizer
em voz alta. Lá o helper **não** conhece papel de propósito: a regra é "é seu?"
e a exceção de staff é decisão do call site, para não virar passe-livre
invisível. Aqui o papel não é exceção à regra — é a regra inteira: rascunho e
arquivado existem para quem escreve e revisa. Um helper que não soubesse disso
não teria o que checar.

### Guarda só onde não tem volta

No A0 a auditoria agrupava quatro endpoints e o pedido foi fechar um. Concordo,
e a razão é boa o bastante para ficar escrita: **anonimizar é o único que não
tem volta**. Editar e desativar são reversíveis e fazem parte do dia a dia de
uma equipe de dois técnicos — fechar os dois trocaria um risco pequeno por
atrito diário. Excluir já é barrado pelas chaves estrangeiras.

Sem técnico externo na empresa, o risco que sobra é o clique errado e a conta
de técnico comprometida. A segunda pesa mais aqui do que pesaria em outro
sistema, porque não há MFA.

### Achado vizinho, registrado sem corrigir

O `POST /kb/articles/{id}/feedback` incrementa `helpful` **sem registrar quem
votou**: o mesmo usuário incrementa em laço, e o contador de "este artigo foi
útil" não significa o que a tela diz que significa. Não é a mesma classe do A4
(não vaza nada) e não entrou nesta rodada. Fica aqui para não se perder.

Suíte: 644 → 656 testes, verdes, cobertura 86%. mypy limpo. Sem migration. Nada
foi executado contra produção.

---

## 25/08/2026 (noite) — Os oito médios restantes, em três blocos

Fechamento da auditoria do backend: cinco pequenos sem decisão pendente, os
dois mecânicos maiores e o preparo do antivírus. Nove commits.

| Commit | O que foi feito |
|---|---|
| `6e8f409` | `fix:` **o spec da API** deixa de ser público fora de dev 🔴 |
| `e3cea9a` | `fix:` **ambiente não-local** para de escapar das validações 🔴 |
| `52a3b7f` | `fix:` **DELETE de usuário** confere o que o banco recusa |
| `8e03e05` | `fix:` as duas listagens param de **mentir o `limit`** |
| `e8c642e` | `fix:` **link de confirmação** vira de uso único 🔴 |
| `d765587` | `perf:` as três listagens param de **consultar por item** |
| `846c6c4` | `chore:` **mypy zerado e ligado** no CI |
| `8ff214c` | `feat:` **revarredura de anexos** e aviso de antivírus fora |
| `docs:` | Este fechamento |

### O erro que a lista fechada conserta

O M4 parecia blindagem para um staging que ainda não existe, e é — mas o
desenho mudou de forma no meio. A condição era `if not self.is_production:
return`, e `is_production` só reconhece `"production"` e `"prod"`.

Trocar por "valide também staging" resolveria o caso citado e deixaria o
problema de pé, porque o problema não é o nome *staging*: é a **direção do
default**. Com a lista de quem valida sendo aberta, todo nome novo — e todo
nome digitado errado — nasce fora da validação. Um typo em `production`
desligava, de uma vez, a checagem de `SECRET_KEY`, de CORS e de `FRONTEND_URL`.

Com a lista de quem **escapa** sendo fechada (`development`, `testing`), o
mesmo typo agora *liga* as validações. O erro passou a apontar para o lado
seguro, que é a única coisa que se pode pedir de um default.

Apertar a validação não promove o ambiente: `is_production` continua False para
staging, senão ele herdaria decisões que são só de produção — o `/docs`
desligado, o seed de admin que não roda.

### O achado que não era bug

Ao zerar o mypy, `schemas/tag.py` acusou `strip_whitespace=True` no `Field`.
Não é parâmetro do `Field` no pydantic v2: chegava como kwarg extra — era a
deprecation que sujava toda rodada de teste — e não fazia nada.

Antes de mexer, conferi o comportamento em vez de deduzi-lo: `TagCreate(name='
urgente ')` **estrutura o nome sem espaços**. O strip acontece, só que quem faz
é o `str_strip_whitespace=True` do `AppBaseModel`, herdado. Ou seja: decoração
morta, com o comportamento certo chegando por outro caminho. Remover não muda
nada — e é por isso que dá para remover sem susto.

Vale registrar porque o caminho oposto era plausível: se eu tivesse "consertado"
o que o mypy apontou passando o parâmetro para onde ele funciona, teria mexido
num comportamento que já estava correto.

### O DELETE que recusava errado

O M5 tinha um sintoma pequeno (500 em vez de 409) e uma causa que valia
levantar: a guarda contava `Ticket.creator_id` e o banco tem **onze**
referências a `users.id` sem `ondelete`. Levantei uma a uma — as outras seis
têm `SET NULL` ou `CASCADE` e se resolvem sozinhas.

A consequência merece atenção: como auditoria está entre as onze, usuário que
já fez qualquer coisa no sistema deixa de ser excluível e passa a ser caso de
anonimização. Isso é o comportamento correto para a LGPD e já era a intenção
declarada do código (`"Use anonymize instead"`); a diferença é que antes a
intenção falhava com 500. Quem nunca agiu continua excluível — o log de
auditoria da criação aponta para o admin que criou, não para a conta criada.

### Números reais, não paginação

No M9 a escolha entre "paginar de verdade" e "devolver os números reais" não é
de gosto: depende do que a rota é. As duas são listas completas por
necessidade — o dropdown de responsável e os aparelhos do próprio usuário.
Paginar esconderia opções atrás de uma página que a tela não sabe pedir,
trocando uma mentira cosmética por um bug silencioso.

### O que o script de revarredura recusa fazer

O ClamAV vai subir, e o M7 preparou os dois lados. O script é o de sempre —
dry-run por padrão, `--aplicar` para gravar, no molde do `normaliza_cnpj` — mas
a decisão que importa está na tradução da resposta do ClamAV.

`unavailable` e `error: ...` **não** viram exame. Marcar como examinado um anexo
que o ClamAV não conseguiu ler seria inventar resultado, e é exatamente o erro
que um script apressado comete: contar o que tentou em vez do que conseguiu.

E nada é apagado, nem arquivo infectado. Anexo é prova de um chamado; um script
de limpeza que descarta o que não entende é pior que o problema que veio
consertar. Infectado sai em destaque no relatório para quem lê decidir.

O aviso de boot não muda a política — bloquear upload com o antivírus fora
derrubaria o anexo inteiro por causa de um serviço auxiliar. Só faz o estado
deixar de ser invisível, e a mensagem já aponta o script.

### Nota sobre o zap-scan

O M3 desliga o `/openapi.json` fora de dev, e o `zap-scan.yml` se alimenta dele
— por isso o cabeçalho e a descrição do input passaram a dizer que o alvo
precisa ser um ambiente com o spec exposto.

⚠️ Enquanto mexia ali notei outra coisa, que **não** consertei por não conseguir
verificar a topologia do deploy: o workflow monta o alvo como
`${target_url}/openapi.json` com `target_url` terminando em `/api/v1`, mas o
spec é servido na **raiz** (`/openapi.json`), porque `openapi_url` é
configuração do FastAPI e não passa pelo prefixo dos routers. Se não houver um
proxy reescrevendo, esse alvo já estava 404 antes desta mudança. Vale conferir
na próxima vez que o scan rodar.

Suíte: 632 → 639 testes, verdes, cobertura 85%. mypy limpo em 66 arquivos. Sem
migration. Nada foi executado contra produção.

---

## 25/08/2026 (tarde) — Fazer o sistema conseguir dizer que está quebrado

Três achados médios com um tema só: **o sistema não tinha como avisar que
parou**. A rotina do RN-005 morria em silêncio, o healthcheck respondia "ok"
sem conferir nada, e o e-mail saía antes de o fato existir — as três formas de
o software afirmar uma coisa e viver outra.

| Commit | O que foi feito |
|---|---|
| `9146dc2` | `fix:` **o laço do fechamento automático** sobrevive ao erro e se carimba |
| `ec533c4` | `feat:` **`/api/v1/health` vira readiness**; `/health` intocado |
| `66f2569` | `fix:` **e-mail só sai depois do commit** que o torna verdade |
| `docs:` | Este fechamento |

### A pergunta que decidiu o M6

O desenho do M6 tinha duas alternativas na mesa e eu fui instruído a escrever o
argumento antes de tocar nos 13 chamadores. As duas caíram por motivo prático,
não por gosto:

**BackgroundTasks do FastAPI** só existe onde existe request. O
`ticket_lifecycle.py:131` notifica de dentro do laço de fechamento automático,
sem request nenhum — precisaria de um segundo mecanismo só para esse caminho, e
o `_auto_transition`, que notifica e é chamado de outro handler, teria de
carregar o parâmetro pela cadeia inteira.

**Listener de `after_commit` do SQLAlchemy** era o desenho elegante: automático,
invisível, sem tocar em chamador nenhum. Morreu numa linha do `conftest.py` —
"o banco é mockado em todos os testes". Com `session = AsyncMock()`, o commit
não é um commit do SQLAlchemy e o evento nunca dispararia: o mecanismo inteiro
ficaria fora do alcance da suíte. Mecanismo que a suíte não enxerga não entra.

Sobrou o registro de pendências chaveado por sessão. Antes de propor, testei a
parte que só falha na prática: `WeakKeyDictionary` aceita como chave tanto a
`AsyncSession` real quanto o `AsyncMock` da suíte, e isola sessões simultâneas.

### O detalhe que resolveu a retentativa de graça

A pendência é **retirada do registro antes** do commit, não depois. Parece
detalhe de ordem e é o que faz o laço de protocolo funcionar sem que ninguém
mexa em `rollback`: se o commit levanta, a pendência daquela tentativa já saiu
e não sobra para a próxima. Cinco tentativas, um e-mail — e os outros dois
`rollback` do projeto (`groups.py`, `surveys.py`) estão em módulos que nem
notificam.

Troquei os **15** commits dos três módulos que notificam, não só os que seguem
um `notify()`. O `_auto_transition` notifica e é chamado de outro handler, então
qual commit carrega pendência não se decide olhando o site isolado — provar o
negativo caso a caso seria mais frágil que a uniformidade.

### Dois testes que fixavam o problema como contrato

`test_notify_schedules_email_task_when_settings_provided` afirmava que o
`notify()` criava a task de envio na hora. Isso **era** o bug do M6: o teste
travava o envio-antes-do-commit como se fosse a regra. Foi substituído por um
que prova as duas metades — notify sozinho não envia, o commit envia uma vez só.

No M2, `test_health_check_versioned` afirmava 200 e `status: ok` numa rota que
não conferia nada; virou redundante com o teste novo de readiness e saiu. O da
versão passou a valer nos **dois** estados, porque a resposta de degradado é a
que mais convida a despejar detalhe de diagnóstico — e é a que um curioso
consegue provocar.

### Um teste meu que prometia demais

O teste de cancelamento do laço do M1 passou de primeira, então verifiquei por
mutação, como manda a casa. Trocar o `except` por `except BaseException` — que
engoliria o cancelamento — **manteve o teste verde**. Desde o 3.11 o asyncio
re-entrega o cancelamento pendente no `await` seguinte, então o teste não
consegue distinguir. Corrigi o docstring e o comentário para dizerem o que a
coisa realmente prova: que o laço termina no `cancel`. Quem protege o
desligamento é o `except Exception` — `CancelledError` é `BaseException` —, não
o teste.

### O resto

O `/health` não foi tocado de propósito, e agora há teste que trava isso: é o
alvo do `HEALTHCHECK` do Dockerfile e dos compose, e um liveness que depende do
banco transforma oscilação de Postgres em restart de container. Antes de mudar
o status code do `/api/v1/health` conferi quem o consome: ninguém
programaticamente — todo probe automático do repositório bate em `/health`.

Suíte: 600 → 611 testes, verdes, cobertura 86%. Sem migration. Nada foi
executado contra produção.

---

## 25/08/2026 — A rodada dos achados pequenos, e o que um deles escondia

Os seis achados de severidade baixa da auditoria do backend, em dez commits.
Nenhum deles é urgente sozinho; juntos são quase todos a mesma doença — **o
repositório afirmando coisas que o código não faz**. Configuração que promete
um controle inexistente, pacote que parece implementado, anotação que declara
um tipo que não é o dele, docstring que descreve uma permissão diferente da que
o `authorize` aplica, versão congelada em `1.0.0` enquanto o produto ia para
v1.8.0.

| Commit | O que foi feito |
|---|---|
| `c615ad7` | `fix:` **log de e-mail deixa de descartar destinatário e motivo** |
| `c53bb80` | `fix:` **nenhum e-mail sairia com `SMTP_REPLY_TO` vazio** 🔴 |
| `b30f75e` | `refactor:` remove **sete configurações** sem uso |
| `3cf63d2` | `refactor:` remove o **bloco SLA** do `config.py` ⚠️ |
| `3c4b433` | `refactor:` remove o **pacote `worker/` e o Celery** |
| `4e975b7` | `chore:` `.dockerignore` passa a excluir `.coverage` e `uploads/` |
| `21e8b22` | `refactor:` `tags.py` para de anotar usuário como `object` |
| `e1985a4` | `fix:` **tags do artigo da KB** deixam de ser lista compartilhada |
| `dcfc25f` | `refactor:` **versão** ganha fonte única e sai da resposta pública |
| `a8de8c6` | `fix:` **pesquisa de satisfação** cai junto com o ticket no ORM |
| `docs:` | Este fechamento |

### O achado pequeno que escondia um grande

O item B1 pedia uma coisa modesta: cinco chamadas de log usavam placeholder de
`%`-formatting, que o loguru não entende — a linha saía com o literal `%s` e os
argumentos iam para o lixo. O pedido incluía, "se der", um teste que capturasse
o log e afirmasse que o destinatário aparece na linha.

O teste foi escrito, ficou vermelho pelo motivo certo, e depois da correção
**continuou vermelho por outro motivo**. A linha registrada não era a falha de
SMTP que o teste simulava: era um erro de validação do `MessageSchema`. O
`send_email` monta a mensagem com `reply_to=None` quando `SMTP_REPLY_TO` está
vazio, e o fastapi-mail recusa `None` nesse campo — exige lista.

Ou seja: **com `SMTP_REPLY_TO` vazio, nenhum e-mail sairia**. A exceção estoura
na montagem, antes de qualquer tentativa de entrega, e o `except` a engole como
se fosse falha de rede. E `SMTP_REPLY_TO` nasce vazio — no `config.py` e no
`.env.example`.

Hoje isso não aparece porque não há SMTP em produção: o `send_email` retorna
antes, na guarda de "SMTP não configurado". A falha apareceria inteira, e como
"e-mail simplesmente não funciona", no dia em que o Erick ligasse o SMTP.

O teste que já existia para esse caminho — `test_send_email_handles_smtp_failure`
— passava. Ele afirmava só `result is False`, e `False` era verdade pelos dois
motivos: pela falha simulada e pelo erro de montagem que ninguém tinha visto.
Um teste que afirma pouco demais não é uma rede de segurança, é uma luz verde
sobre um buraco.

### O bloco de SLA era o inverso: o código certo, a configuração mentindo

O `config.py` anunciava `SLA_BUSINESS_HOURS_END=18:00`. O `utils/sla.py`
calcula com `_WORK_END = 17`. E não existe uma linha ligando os dois — o
`sla.py` não importa `Settings`.

O perigo aqui não é o valor errado, é o **conserto** errado. Quem abrisse os
dois arquivos veria uma divergência óbvia e uma correção óbvia: ligar a
configuração ao motor. Isso mudaria o prazo de todos os chamados de uma vez,
sem ninguém perceber, contra uma regra confirmada com o cliente em 05/08 e
registrada como RN-013.

Por isso este foi o único item em que remover não era preferência e sim a única
opção segura — e por isso veio em commit separado dos outros sete campos
mortos, onde a escolha entre remover e ligar era de gosto. Tirei os quatro
campos do bloco, não só os dois do horário: `sla_business_days` e `sla_timezone`
estavam igualmente mortos e são a mesma armadilha para o próximo.

A proteção real não é o commit — é um comentário nas constantes do `sla.py`
explicando por que são constantes e apontando para o documento de decisões.
Mensagem de commit ninguém lê daqui a um ano; o comentário está onde a pessoa
vai estar olhando.

### Dois achados que a auditoria descreveu com mais gravidade do que tinham

Registro porque a diferença muda o que se deve fazer com eles.

O default mutável de `KBArticle.tags` **é** um problema, mas não o clássico
`def f(x=[])`: default de coluna vale na **inserção**, não na construção —
`KBArticle().tags` é `None`, não `[]`. O estrago real é que o `default=[]`
guarda um único objeto reusado em toda inserção, então mutar o valor que veio
dali contamina os artigos inseridos depois no mesmo processo. `default=list`
resolve, e o teste afirma exatamente essa propriedade: duas avaliações do
default precisam devolver objetos distintos.

Já as anotações do `routers/sla.py` **não eram um achado**. A auditoria pedia
para "anotar o tipo real" em `-> list[SLAConfig]` e `-> SLAConfig`, mas esse já
é o tipo real: as funções devolvem objetos do ORM, e é o `response_model` que
filtra para a resposta HTTP. Anotar `SLAConfigResponse` ali seria trocar uma
anotação correta por uma errada. Não mexi. (O `sla.py` usa `= Depends(...)`
onde o resto do projeto usa `Annotated[...]` — inconsistência de estilo, não
mentira de tipo; fica para quem quiser uniformizar.)

### O resto

O pacote `app/worker/` saiu inteiro. Não havia uma chamada `.delay(` no
repositório, nem processo Celery no `start.sh`, e as duas tarefas de negócio
devolviam `{"status": "queued"}` sem fazer nada — inclusive uma
`tasks.classify_ticket` que era um stub vazio ao lado do `classify_ticket` de
verdade, no `services/llm.py`. Nos documentos, a rotina periódica dentro da API
deixou de aparecer como consequência de uma falta ("o Celery está configurado
mas não tem worker") e passou a constar como decisão, com o motivo. Os dois
comentários no código que ainda citavam o Celery como configurado foram
corrigidos junto — se ficassem, seriam a próxima mentira.

A versão fez as duas coisas que o achado colocava como alternativa, porque
resolvem problemas diferentes: fonte única em `app/__init__.py`, para não
congelar de novo; e fora do `/api/v1/health`, que responde sem autenticação e
não tem por que entregar a release exata a qualquer um.

Suíte: 586 → 594 testes, todos verdes, cobertura 85%. Nenhuma migration —
`default=list` e cascade de relationship são comportamento do ORM, o DDL não
muda. Nada foi executado contra produção.

---

## 24/08/2026 — Duas fontes de verdade para "empresa", e o começo da reconciliação

Frente nova, aberta pelo próprio trabalho de documentação: escrever a
atualização do `decisoes-e-regras.md` esbarrou numa dívida que ninguém tinha
mapeado — existem **duas** fontes de verdade para "de qual empresa é este
cliente" (`User.cnpj` e `User.company_id`), e elas não conversam. Não é dívida
teórica: foi ela que, três dias antes, empurrou a unicidade de número de série
para "por dono" quando a decisão de negócio correta era "por empresa".

| Commit | O que foi feito |
|---|---|
| `99b0847` | `docs:` **levantamento** das duas fontes de verdade |
| `f7ddadc` | `docs:` **`companies.id` declarado única autoridade** de escopo por empresa |
| `62f022e` | `fix:` **CNPJ com pontuação deixa de chegar ao banco**, com script de backfill |
| `1c414c0` | `fix:` nome de teste que **prometia mais do que provava** |
| `e30968e` | `fix:` **cobertura parava de contar** depois do primeiro `await` no banco |
| `470d56c` | `test:` **domínio de empresa em `groups.py`** sai do descoberto |
| `abdee48` | `feat:` **criar empresa pela sugestão passa a vincular** os clientes |
| `3478bae` | `fix:` **admin de seed deixa de nascer com senha do repositório** 🔴 |
| `b736114` | `test:` as duas defesas do seed de admin |
| `docs:` | Este fechamento |

### O levantamento corrigiu a própria premissa

A suspeita inicial era que nenhum dos dois campos fosse normalizado. O
levantamento provou o contrário, e o contrário é pior: `users.cnpj` **é**
normalizado desde sempre — o `OnboardingUpdate` tira a pontuação, e o front
ainda confere os dígitos verificadores antes de enviar. Quem não normalizava
era `companies.cnpj`, texto livre sem validador nenhum, alimentado por um
`placeholder` que ensinava o admin a digitar `00.000.000/0000-00`.

As duas colunas estavam normalizadas em **direções opostas**. Uma guardava
`11222333000181`, a outra `11.222.333/0001-81`. Nenhuma comparação por string
entre elas jamais daria igual. O `e41684c` do dia anterior afirmava o contrário
e foi corrigido no `f7ddadc`.

Três outras coisas saíram do mapa, e nenhuma era esperada:

- **`company_id` não existe fora da tela de Grupos.** Não está no
  `UserResponse` — o cliente não recebe o próprio vínculo, e nenhuma outra tela
  sabe que o campo existe.
- **Já havia uma ponte**, `GET /groups/companies/suggestions`, que agrupa
  clientes sem vínculo pelos dados de onboarding. Só que criar a empresa a
  partir da sugestão **não vincula ninguém**: os clientes seguem com
  `company_id` nulo, a sugestão reaparece e clicar de novo cria uma empresa
  duplicada.
- **Excluir uma empresa desvincula os clientes em silêncio.** Comprovado em
  Postgres efêmero, rodando o mesmo caminho de código do endpoint: a FK é
  `ON DELETE SET NULL`, o ORM concorda, as notas da empresa somem junto e nada
  avisa quantos clientes foram soltos. Não há teste dizendo qual é a regra —
  **nenhum** teste da suíte referencia `Company`, `company_id` ou qualquer
  endpoint de `/groups`.

### A recomendação não foi nenhuma das três opções

As opções na mesa eram normalizar o CNPJ e derivar a empresa dele (a), vincular
a `Company` no onboarding (b), ou só documentar quem manda (c). A recomendação
foi uma **sequência**, porque (a) sozinha é uma falha de autorização esperando
acontecer: o CNPJ é autodeclarado e o servidor só conta 14 dígitos — quem
confere os dígitos verificadores é o front, que é o cliente. Eleger esse campo
como chave de escopo é deixar o cliente escolher em que escopo ele cai.

Primeiro declarar a fonte de verdade (`f7ddadc`), depois normalizar as duas
pontas para que casar seja **possível** (`62f022e`), depois fechar o laço das
sugestões vinculando por CNPJ normalizado — é ali que (a) e (b) se encontram
sem os defeitos de nenhuma das duas: o casamento usa o CNPJ, a autoridade
continua sendo o clique do admin.

### A normalização, e a decisão de pôr a regra no tipo

O caminho óbvio era repetir o `@field_validator` nos três schemas que não
tinham. Não foi o escolhido: um validador copiado por modelo deixa o **próximo**
campo de CNPJ nascer sem validação nenhuma, que é literalmente o defeito que o
`CompanyCreate` tinha. A regra passou a viajar no tipo — `CnpjOpcional` e
`CnpjObrigatorio` — e esquecer dela agora exige contrariar a anotação.

O cuidado que mais custou pensamento foi o campo opcional. `None` e string
vazia precisam passar e virar `None`, porque limpar o campo no front manda
`""` e não `null`; um validador estrito ali quebraria criar empresa sem CNPJ,
que hoje funciona, e todo `PATCH` que não mexe em CNPJ. Mas `"abc"` não é
campo limpo, é erro de digitação, e virar `None` em silêncio seria perder dado.
São dois testes separados justamente porque a distinção é fácil de errar.

No front, o `placeholder` de empresa passou a pedir dígitos e a máscara voltou
só na exibição. Apareceu de brinde uma terceira duplicação: `OnboardingPage` e
`ProfilePage` tinham a **mesma** máscara de digitação copiada, e foi ela que
colidiu com o import do helper novo. As duas cópias saíram.

### O script que não apaga o que não entende

O backfill é avulso e roda à mão — regra do projeto, e desta vez com um motivo
a mais: o `.env` local aponta para produção. Dry-run por padrão, `--aplicar`
para gravar, e importando a **mesma** normalização do validador, porque uma
cópia própria da regra gravaria linha que a API recusaria depois.

A decisão que importa é o que fazer com a linha que não soma 14 dígitos:
ela é **relatada e deixada como está**. Um script de limpeza que descarta o que
não entende é pior que o problema que veio consertar; quem decide o destino
dela é quem lê o relatório.

Rodar de verdade num Postgres efêmero pagou o preço na hora: o relatório morria
com `UnicodeEncodeError` antes da primeira linha, porque o console do Windows
abre em cp1252 e o script roda na máquina de quem administra, não no container.
Testar só a função pura nunca teria mostrado isso.

### O que fica

O Passo 3 — fechar o laço das sugestões — depende de `groups.py` ganhar
testes, e ele não tem nenhum. O Passo 4, regras "por empresa" de verdade, só
faz sentido depois de medir quantos clientes têm `company_id`; as consultas de
diagnóstico estão prontas no documento de investigação e ainda não foram
rodadas em produção. O backfill também não.

E ficou registrado que o escopo de chamados é provavelmente mais urgente que a
série: hoje o cliente vê só os próprios chamados, então dois funcionários da
mesma empresa não enxergam o que o colega abriu.

### Cobrir antes de mexer, e o que a cobertura revelou

O Passo 3 saiu em duas partes, e a ordem não era formalidade: mexer no
`groups.py` sem teste seria repetir o próprio bug que ele tem — ação que
promete o que não cumpre.

Escrever os testes trouxe duas descobertas que não estavam no plano.

A primeira: **a suíte inteira media cobertura errado.** O relatório dizia que
`update_company` tinha a primeira linha coberta e as sete seguintes não — o
laço inteiro dado como não executado, com teste passando por ele. A mutação
provou o contrário: quebrar aquelas linhas derrubava o teste, então elas
executavam. A causa é o greenlet — o SQLAlchemy async atravessa
`greenlet_spawn` a cada `await` de banco e o coverage perde o rastro na volta.
Uma linha de configuração resolveu, e `groups.py` foi de 43% para 62% **com os
mesmos testes**. Todo número de cobertura que este repositório reportou até
hoje estava abaixo do real.

A segunda: **uma asserção minha não sobreviveu à própria checagem.** Eu tinha
escrito `assert resp.content == b""` para provar que a exclusão de empresa é
silenciosa. Ao mutar o endpoint para devolver um corpo, o teste continuou
passando — o `204` já garante corpo vazio, então a asserção não provava nada.
Foi trocada pelo status, que cai se a exclusão virar bloqueante (`409`) ou
informativa. É a mesma armadilha do teste renomeado no `1c414c0`, e desta vez
quem pegou foi a mutação, não a leitura.

Os testes usam banco de verdade, não mock, e isso foi decisão e não gosto: a
desvinculação silenciosa **não dá para provar com mock**. Quem desvincula o
cliente é o SQLAlchemy com a FK `ON DELETE SET NULL` por baixo; um mock
afirmaria que `db.delete` foi chamado e passaria mesmo que a regra fosse a
oposta. SQLite em memória reproduz o mesmo resultado do Postgres efêmero do
levantamento e roda no CI sem subir serviço.

### O laço fechado, e o defeito que virou cosmético

Criar empresa pela sugestão agora vincula quem a gerou. As três decisões:

**Endpoint próprio**, e não parâmetro no `create_company`. Cadastro manual não
pode ganhar efeito colateral de vínculo em massa — uma empresa criada à mão
que, por coincidência de CNPJ, arrastasse clientes junto seria o inverso exato
do defeito consertado aqui: ação que faz **mais** do que diz.

**Reaproveitar em vez de duplicar**, mas só dentro do mesmo grupo. Isso não
foi preferência: `Company.group_id` é `NOT NULL` e único, então "reusar" uma
empresa de outro grupo seria *mudá-la de grupo*. A pergunta se dissolveu no
schema.

**Lista explícita e prévia.** O vínculo vai pelos `client_ids` que a tela
mostrou, não por uma consulta que o servidor refaz, e o modal ganhou um passo
de confirmação com nome e e-mail de cada um. Vincular em massa sem ver quem é
ação que ninguém desfaz. De brinde, some a janela entre a tela e o clique:
cliente que mudou de estado no meio derruba tudo com `409`, e nada é gravado
— nem a empresa.

O agrupamento das sugestões pela tupla inteira **ficou como está**. Rechaveá-lo
no CNPJ exige decidir qual nome vence quando dois clientes da mesma empresa
digitaram nomes diferentes, e o que fazer com quem tem `company_name` mas não
tem CNPJ — decisões de produto, não de implementação. Mas o estrago acabou: com
o reaproveitamento por CNPJ, os dois cards caem na mesma empresa. O defeito
virou cosmético — dois cliques em vez de um — em vez de gerar duplicata.

### O achado do dia: o boot de produção criava um admin com senha pública

Verificação de segurança pedida no fim do dia, e o resultado foi o pior tipo:
não era hipótese, era cadeia confirmada em três arquivos. `Dockerfile` chama
`start.sh`; `start.sh` roda `python -m app.seeds` a cada boot; `seed_admin`
criava `admin@healthsafety.com` com `Admin@123456` — senha escrita no código
deste repositório — como administrador **ativo**, sem nenhuma guarda de
ambiente.

O detalhe que mais incomoda é que o projeto **já sabia**. O `app.seeds_e2e`
tem guarda de produção, tem teste, e a docstring dele diz com todas as letras
que colocar conta de teste no `app.seeds` criaria "logins com senha em texto
claro conhecida por qualquer um que leia este repositório". O raciocínio certo
foi escrito, aplicado à conta de teste, e não à de admin — que é a mais
poderosa das duas.

A correção tem duas defesas, e elas não são a mesma coisa dita duas vezes.
`APP_ENV` de produção não cria a conta; **e** sem `SEED_ADMIN_PASSWORD` não
cria a conta. A segunda existe porque a primeira falha **aberta**: `app_env`
tem default `development`, então variável ausente ou digitada errada
desligaria a guarda de ambiente sozinha. Tirar a senha do código é a correção;
a guarda de ambiente é só a defesa.

E uma decisão que contraria a letra do pedido, de propósito: **nenhuma das
duas levanta exceção.** O pedido era "mesmo fail-fast do `seeds_e2e`", mas
`run_seeds` está no caminho do boot, e o `start.sh` roda com `set -e` — um
`RuntimeError` ali deixaria o container sem subir. Seria trocar um vazamento
de credencial por uma indisponibilidade. No `seeds_e2e` o `raise` é seguro
justamente porque nada chama aquele módulo em produção. A recusa vai para o
log e a execução segue; produto e SLA continuam sendo semeados, porque são
catálogo e não credencial.

Efeitos colaterais que precisaram vir junto: o workflow de e2e passou a
definir a variável (senão o Playwright perde o login do admin, contra o banco
efêmero do job) e a receita de ambiente local ganhou o `export` — com uma
pegadinha documentada, porque "subiu e o admin não loga" agora é sintoma
esperado de variável esquecida. Tem teste guardando o acoplamento entre o
workflow e o `helpers.ts`.

**O incidente não está fechado.** Falta verificar se a conta existe hoje em
produção e com que senha; a consulta está proposta e nada foi executado contra
o banco real. E note a assimetria que a idempotência cria: ela protege quem já
trocou a senha, mas em compensação apagar o usuário deixou de ser forma de
reiniciá-lo — sem a variável, ele não volta.

### O que continua na fila

O backfill e as cinco consultas de diagnóstico seguem sem rodar em produção.
O Passo 4 — regras "por empresa" de verdade — continua dependendo de medir
quantos clientes têm `company_id`. E limpar o CNPJ de uma empresa pela tela
segue sem funcionar: a guarda `if val is not None` do `update_company` vale
para os sete campos, então mexer nela é frente própria. Tem teste segurando
o comportamento atual para que a mudança seja escolha.

---

## 21/08/2026 — Fila técnica, oráculos e um tema que passa a perguntar

Dia sem frente de produto. Produção estável, `main` em `5fc10ce`, e as três
pendências do painel (`CORS_ORIGINS`, porta 8000, SMTP) paradas com o Rickelme
e o Erick. Sobrou o que estava na fila.

| Commit | O que foi feito |
|---|---|
| `f7945e0` | `test:` **FilterSelect, FormDropdown e ThemeContext** saem do descoberto |
| `3f3af90` | `feat:` **filtro de equipamentos sem dono** na listagem de Produtos |
| `77a8e9c` | `fix:` **/onboarding** deixa de abrir para quem não tem onboarding |
| `7371bc7` | `fix:` **chamado alheio deixa de denunciar que existe** |
| `902d331` | `fix:` **e-mail sai da frente da resposta** no forgot-password |
| `0e1a917` | `refactor:` duas linhas mortas — comentário e guard do dropdown |
| `8542183` | `feat:` **tema segue a preferência do sistema operacional** |
| `d5fa7a6` | `feat:` **número de série único por dono**, com migration |
| `32fc736` | `fix:` **chip de SLA** para de dizer Vencido para resposta já dada |
| `d361e78` | `ci:` **Playwright em workflow separado**, acionado à mão |
| `docs:` | Este fechamento |

### Três componentes que o CI protegia sem saber

O Vitest é gate do CI desde `1583b8b`. Isso significa que tudo que **tem**
teste está protegido — e que tudo que não tem passa como se estivesse. Os três
apontados pela rodada de test review não eram casca: são o dropdown de filtro
das listagens, o dropdown dos formulários e o tema.

O que justifica teste próprio em cada um é o que um `<select>` nativo daria de
graça e aqui é código nosso:

- **FilterSelect** renderiza o painel em portal no `document.body`, para não
  ser cortado pelo `overflow` da barra de filtros. O preço é que ele flutua
  ancorado a uma posição calculada **uma vez** na abertura, e por isso precisa
  fechar sozinho em clique fora, scroll e resize. Também reancora pela direita
  quando abriria fora da janela — sem isso, o filtro do fim da barra mostra
  metade das opções cortadas.
- **FormDropdown** é o irmão de dentro dos formulários: sem portal (dentro de
  um modal o portal escaparia da pilha de foco), com rótulo, erro de validação
  e desabilitado. Nos dois, a linha do placeholder devolve `""` — e esse é o
  contrato com quem consome.
- **ThemeContext** guarda a preferência em dois lugares que precisam
  concordar: a classe `dark` no `<html>`, que é o que o Tailwind lê, e a chave
  `helphs-theme`. Um sem o outro dá o bug clássico de escolher claro, dar F5 e
  voltar escuro — então tem um teste que fecha o ciclo escolher/sair/voltar,
  que é onde a divergência apareceria.

Um achado de escopo, registrado no próprio teste: **o padrão é o escuro, não a
preferência do sistema operacional**. O `ThemeContext` não lê
`prefers-color-scheme`; quem chega sem nada salvo — e quem chega com um valor
estragado — vê o escuro. Isso agora está afirmado por teste em vez de
subentendido, e se um dia virar decisão mudar, o teste é onde a conversa começa.

Teste escrito depois do código passa na primeira execução, o que não prova
nada. Cada arquivo foi então verificado por mutação: quebrar o fechamento do
painel do filtro, o fechamento do dropdown e a gravação da preferência derruba
exatamente os testes correspondentes, e só eles.

### O órfão que ninguém achava

O `3efb0cf` subiu o seletor de dono. Mas para usar o seletor o staff precisa
primeiro **achar** o equipamento órfão, e não tinha como: a listagem só
oferecia busca por nome e situação.

O ponto que decidiu a forma da solução: **`list_equipments` é paginada no
servidor**. Filtrar no navegador varreria só a página aberta — com 200
equipamentos e 20 por página, o órfão da página 7 ficaria invisível para
sempre, que é exatamente o caso que o filtro existe para resolver. Precisava
ser parâmetro novo do endpoint.

Entre um `without_owner: bool` e um filtro de dono genérico, ficou o booleano.
Não por ser menor: as duas coisas **não são alternativas**, são ortogonais.
"Sem dono" é a *ausência* de `owner_id` e não caberia num `owner_id=<uuid>` sem
inventar um valor sentinela para o nulo — e sentinela em query param é o tipo
de contrato que ninguém lembra seis meses depois. Um filtro por dono
específico, se fizer falta, entra ao lado deste sem renegociar nada.

O detalhe que virou teste: o filtro **soma** ao escopo por dono do cliente,
nunca substitui. Cliente pedindo `without_owner=true` recebe `owner_id = <ele>`
**E** `owner_id IS NULL`, que não casa com nada — lista vazia. A versão errada
dessa mesma linha seria uma enumeração do parque órfão inteiro por qualquer
cliente autenticado, então ela tem teste próprio dizendo isso.

### Uma porta que já estava trancada por dentro

`/onboarding` ficava sob o `AuthGuard` e fora do `OnboardingGuard`. Qualquer
autenticado abria a tela digitando a URL: o staff, que não tem onboarding
nenhum, e o cliente que já completou — para quem refazer significaria
sobrescrever dados de cadastro já revisados.

Ficar fora do `OnboardingGuard` era proposital: ele redireciona *para*
`/onboarding`, então colocá-la dentro apontaria o redirecionamento para si
mesmo. O que faltava não era mover a rota, era o **par**: o `OnboardingGuard`
empurra para a tela quem ainda deve preencher, o `OnboardingOnlyRoute` novo
tira de lá todo o resto.

Vale dizer o que isto **não** é: não é correção de segurança. A porta que
importava — o endpoint — já foi fechada no `b1ab978`. Isto é higiene de rota,
só no front.

### Doze cópias de uma regra que dizia demais

Aprovado o levantamento, foi execução. O `403` de chamado alheio dizia
"existe, mas não é seu" — meia resposta a mais do que quem só tem o id deveria
conseguir. Com uma lista de UUIDs dava para enumerar o sistema sem ler um
chamado sequer.

O tamanho real do problema só apareceu no levantamento: a regra estava copiada
em **quatro arquivos sob três nomes** — `_check_ticket_access` nos anexos,
`_get_ticket_or_403` no chat e mais quatro cópias inline em tickets e
avaliações. Doze pontos de entrada. A premissa de que o helper dos anexos era
compartilhado entre routers não se sustentou: ele nunca saiu do arquivo dele;
o que viajou foi a *ideia*, recopiada à mão cada vez.

Passa a existir `ensure_ticket_visible` em `app/utils/`. **Ele não abre exceção
para staff** — quem decide isso é o call site, e essa foi a decisão explícita
do Rickelme. O motivo tem precedente no `2ad773c`: um helper que "sabe" que
admin passa vira passe-livre invisível no dia em que alguém o chamar de um
endpoint novo sem ler o corpo dele. Aqui a regra é só "é seu?", e cada endpoint
diz em voz alta quem submete a ela.

**Só para cliente.** Técnico e admin já listam o sistema inteiro sem escopo, de
modo que `404` entre eles não fecharia oráculo nenhum e quebraria
assumir/atender — escopo entre técnicos seria regra de acesso nova, conversa de
produto. E onde a recusa é de **papel**, o `403` fica: técnico na observação do
cliente, staff que não abriu o chamado na avaliação. Trocar por `404` ali não
esconderia existência de nada e trocaria "seu perfil não faz isso" por uma
mentira que manda o admin caçar um bug que não há. Os dois casos têm teste
dizendo isso.

#### Três coisas que uma varredura de status HTTP não acharia

1. **`GET /attachments/{id}` vazava duas vezes** — pelo id do anexo *e* pelo do
   chamado pai, com três respostas distinguíveis. O cliente agora recebe a
   mesma nos três casos, e ela fala do **anexo**: responder "chamado não
   encontrado" a quem pediu o anexo já confirmaria que o anexo existe.
2. **O WebSocket tinha o mesmo oráculo em código de fechamento** — `4003`
   contra `4004`. Quem tivesse a lista de ids enumerava o sistema pelo chat sem
   nunca receber um HTTP `403`. Fecha `4004` nos dois casos, com o mesmo
   motivo. Não havia teste nenhum de WS no repositório; agora há, com um
   harness que dispensa o lifespan da app (que abre conexão real com o
   Postgres).
3. **`"Attachment not found"` não tinha tradução** em `apiError.ts`. O
   Rickelme pegou isso conferindo o dicionário antes de aprovar. Sem somar a
   entrada, a correção de backend entregaria ao cliente um toast cru em inglês
   — exatamente o bug que o `2db8dfa` consertou para equipamento. Foi no mesmo
   commit: o texto só passa a chegar ao cliente por causa da mudança do
   backend, e separar deixaria uma janela com a tela em inglês.

#### O que impede a regra de divergir de novo

O texto da recusa e o do id inexistente saem de **uma constante por recurso**
em cada router. Não é enfeite: dois `404` com mensagens diferentes continuariam
separando "não é seu" de "não existe", só que com mais disfarce. Além disso,
cada arquivo ganhou um teste de paridade no molde do
`test_ownership_refusal_message_is_the_same_everywhere` que já guardava os
equipamentos — a versão anterior desta regra divergiu justamente por uma cópia
esquecida, então o contrato agora é executável.

Cobertura nova nos três ramos que não tinham teste nenhum: `observation`,
`GET /attachments/{id}` e o WebSocket. Sem migration, sem backfill. **471 → 490
testes no backend.**

### O oráculo que ainda não existe

O envio de e-mail do `forgot-password` era aguardado dentro do handler, e o
SMTP só é chamado no ramo da conta existente. Enquanto for assim, os dois ramos
respondem em tempos diferentes e o **relógio diz o que a mensagem cala** — o
mesmo oráculo de enumeração que o `f8e6013` fechou no login, renascendo ao lado
dele.

O que torna o caso interessante é que **ele não existe em produção hoje**. Não
por cuidado nosso: só porque não há SMTP configurado. O oráculo nasceria pronto
no dia em que o Erick ligasse o SMTP, sem ninguém ter tocado numa linha de
código. É a diferença entre uma dívida e uma armadilha com data marcada — e o
motivo de o Rickelme ter mandado entrar antes.

`BackgroundTasks` nos dois endpoints com o mesmo formato — `forgot-password` e
`resend-verification`. A resposta sai antes de o envio começar.

O teste não mede relógio. Mock de rede não tem latência real, e teste de tempo
em CI compartilhado é instável por natureza — ele mediria o runner, não o
código. Mede a **ordem**: chamando a app pelo ASGI cru dá para ver os eventos
que saem. Antes da correção a sequência era
`['envio', 'response.start', 'response.body']`; agora o envio vem por último.
Mais dois testes garantem que os ramos neutros não agendam envio nenhum —
agendar seria pior que aguardar, porque mandaria e-mail a quem não tem conta.

Ficou de fora, de propósito: o `register` também envia inline. Lá a resposta já
difere por ramo (`409` de e-mail duplicado), então o relógio não acrescenta
nada ao que o status já conta. Quando o **#3.1** tornar o register neutro, este
mesmo tratamento precisa ir junto — senão a neutralidade nasce furada pelo
tempo.

### O tema passa a perguntar antes de decidir

Ontem o teste do `ThemeContext` registrou que o padrão era escuro fixo e que o
app não lia `prefers-color-scheme`. Registrar em vez de consertar foi o certo:
era decisão de produto, não bug. O Rickelme decidiu mudar.

Agora quem nunca escolheu recebe a preferência do sistema operacional; quem já
escolheu manda, contra o sistema inclusive — o SO é o palpite inicial, não uma
ordem. Duas consequências que a mudança de regra arrastou junto, e que não eram
óbvias no enunciado:

1. **A gravação saiu do efeito de montagem.** O código antigo gravava o tema no
   `localStorage` a cada montagem. Mantendo isso, o valor do SO seria capturado
   na primeira visita e **congelado ali**: quem trocasse o tema do sistema
   depois nunca mais veria a mudança refletida, e "seguir o sistema" valeria
   por uma visita só. A gravação foi para o `toggleTheme` — só escolha de gente
   é gravada.
2. **O `index.html` tinha a regra duplicada.** Existe ali um script anti-flash,
   que roda antes do bundle, com a lógica antiga ("se não for `light`,
   escurece"). Sem acompanhar, quem usa o SO no claro veria um flash escuro em
   **toda** visita — exatamente o que aquele script existe para evitar. Ele
   precisa repetir a regra à mão porque roda antes do JS da aplicação; os dois
   lados agora apontam um para o outro em comentário, e está escrito no arquivo
   que essa cópia não tem teste que a segure.

No teste, o ciclo escolher/sair/voltar continua — agora com o SO fingindo o
tema **oposto** ao escolhido. Sem isso ele passaria pelo motivo errado, caindo
no padrão do sistema em vez de ler o que foi gravado.

E as duas linhas mortas que ontem ficaram registradas viraram remoção: o
comentário de `products.py` citando um helper que o `7371bc7` apagou, e o
`!disabled &&` do `FormDropdown` que a verificação por mutação mostrou nunca
rodar — o atributo `disabled` do `<button>` já impede o navegador de disparar o
clique.

### O serial deixa de ser único no mundo

A unicidade de número de série era global. Duas coisas erradas: empresas
diferentes podem ter aparelhos de mesmo número — fabricantes repetem séries
entre lotes e linhas — e o `409` global era um oráculo: contava ao cliente que
**outra** empresa tinha cadastrado aquele serial.

**Uma correção na minha análise, que precisa constar.** Na proposta eu descrevi
o custo do escopo por `owner_id` invertido: escrevi que dois usuários da mesma
empresa *não* poderiam cadastrar o mesmo serial. É o contrário. Com unicidade
por `owner_id`, cada colega tem o próprio escopo, então **dois usuários da mesma
empresa podem cadastrar o mesmo aparelho físico, um por cabeça**. Esse é o
**furo aceito** — o Rickelme decidiu com o trade-off já corrigido: `owner_id`
agora, porque a migration é segura e sem backfill; a evolução para escopo por
empresa/CNPJ fica na fila, **condicionada à normalização do campo CNPJ**, que
hoje é texto livre digitado no onboarding (dois usuários da mesma empresa podem
ter gravado `12.345.678/0001-90` e `12345678000190`). Rodada própria.

A migration tem **dois índices**, porque em SQL `NULL` não conflita com `NULL`:
só o composto `(owner_id, serial_number)` deixaria dois equipamentos sem dono
com o mesmo serial passarem em silêncio — e órfão é estado transitório que
alguém vai consertar, então o conflito apareceria tarde. O índice parcial
`WHERE owner_id IS NULL` fecha isso sem depender de `NULLS NOT DISTINCT`
(Postgres 15). O índice simples por serial fica, não-único: a busca de chamados
usa a coluna.

O upgrade é seguro por construção: a regra nova é estritamente mais fraca que a
antiga, então nada que existia viola o índice novo — raciocínio que dispensa
consultar produção. O **downgrade pode falhar** se, depois do upgrade, dois donos
cadastrarem o mesmo serial; é a natureza da volta e está no docstring.

**Testado num Postgres efêmero (`pgserver`), não no banco do `.env`** — que
aponta para produção. Upgrade com os três índices; mesmo dono repetindo
recusado; donos distintos aceitos; órfão × com-dono aceito; dois órfãos
recusados; downgrade recusado com duplicado entre donos e OK depois de limpar;
upgrade de volta. Dois tropeços meus no caminho, ambos antes do commit: escolhi
o `down_revision` pela data do arquivo e acertei numa revisão que já existia
(`s9n0…`) — o Alembic acusou "present more than once"; e o detector de erro do
meu script lia só stdout enquanto o `psql` mandava as violações para stderr, o
que produziu dois "inesperado" que eram, na verdade, o banco recusando
corretamente.

No código, as quatro cópias da checagem viram `_recusa_serie_duplicada`. O
`PATCH` de staff valida o **par final** (dono, serial): mover um equipamento
para um dono que já tem aquele serial não muda o serial, e um check de "o serial
mudou?" deixaria passar. A suíte mocka o banco, então o mock **emula a tabela**
— lê os parâmetros compilados da consulta e só devolve a linha se o par bater.
É o que permite provar "dois donos com o mesmo serial passa" sem Postgres.

### O chip que dizia Vencido para quem já tinha respondido

A hipótese do Rickelme estava certa, e o mecanismo era mais simples do que ela.
O `SlaChip` recebia `dueAt` e `breached` e usava cada um para uma coisa: o
**texto** vinha do relógio, a **cor** vinha do backend. Chamado respondido no
prazo e reaberto: âmbar (certo) com "Resposta: Vencido" (errado). E sem
reabertura nenhuma: respondeu às 9h, prazo às 14h, às 15h dizia Vencido.

A causa real: `sla_first_response` **não era enviado ao front**. O chip não
tinha como saber. Passou a ser exposto (leitura, sem migration), e o chip
ganhou `respondedAt` — preenchido, diz "Respondido" e para o relógio.

Por que **não** silenciar pelo `breached`, que seria o reflexo: `check_breaches`
só roda em caminhos de **escrita**, nunca na leitura nem num timer. Um chamado
que venceu há duas horas e ninguém tocou chega com `breached = false`, e a
contagem ao vivo é o único lugar que conta a verdade sobre ele. Esconder o
Vencido pela flag trocaria uma mentira por outra, na direção mais perigosa. Está
em comentário no chip e em teste.

O chip saiu de dentro da `TicketDetailPage` para `components/ui`, onde dá para
testar; verificado por mutação. A lista de chamados tinha o mesmo bug em outra
roupa — a barra de "1ª Resposta" virava "SLA Vencido" por `timeLeft <= 0`, e o
chamado respondido pelo chat, que desde o `230d670` não sai de `open`, ficava
vermelho com a resposta dada há horas. Mesmo tratamento.

**O que fica para depois, registrado:** dar ao ciclo reaberto um prazo de
resposta próprio. Hoje o chip diz "Respondido" com base no ciclo 1 — verdade,
mas não a medição que a operação vai querer um dia. Campo por ciclo.

### O Playwright ganha um lugar para rodar — com um veto no meio

Ordem combinada: seed do cliente → `e2e.yml` só com `workflow_dispatch` → duas
execuções manuais verdes → ligar o `schedule`. O arquivo já traz o bloco de
agendamento comentado com essa instrução.

O **veto do Rickelme** mudou onde o seed mora, e é o ponto mais importante da
frente: os usuários do e2e **não podem** entrar no `app/seeds.py`. Ele roda no
boot de produção (`start.sh`), e isso criaria contas de teste com senha em
texto claro conhecida no banco real. O cliente e2e vive em `app.seeds_e2e`,
módulo separado que só o workflow chama e que **se recusa a rodar em produção
antes de abrir sessão** — nem para ler. Dois testes são o contrato: em produção
levanta e não toca no banco; `app.seeds` rodado num banco vazio não cria conta
nenhuma com e-mail de teste, e o código-fonte dele não menciona e2e.

O resto do levantamento virou linha do workflow, cada uma com o motivo escrito
no arquivo: `APP_ENV=testing` porque a suíte faz ~16 logins do mesmo IP contra
um limite de 5 por 15 minutos; chaves JWT efêmeras geradas no job com `openssl`
(nenhum segredo do repositório); Redis como service mesmo o boot só avisando,
porque chat e blacklist de token usam; o cliente nasce com
`onboarding_completed`, senão o guard o joga em `/onboarding` e o spec que
espera `/403` morre no primeiro passo.

A credencial de técnico saiu do `helpers.ts` em vez de ganhar usuário: nenhum
spec loga como técnico. Um teste no backend garante que `helpers.ts` e
`seeds_e2e` têm os mesmos valores — se um lado mudar e o outro não, o e2e
falharia no login sem dizer por quê.

**Fase 3 (k6): sem mudança, e de propósito.** Teste de carga contra os
`services` de um runner do GitHub mede o runner, não a aplicação — Postgres em
container efêmero, sem volume, sem os dois workers do `start.sh`, sem a rede do
EasyPanel. O número que saísse teria aparência de medição, e isso é pior que
nenhum número. Segue aguardando staging.

### Decisões registradas, sem código

- **Guard de produção: fica como está.** O `fail-fast` do boot quando falta
  `CORS_ORIGINS` já pegou configuração errada duas vezes. O silêncio custou
  semanas; o barulho custou minutos. Não vira aviso.
- **Reunião da Helô** segue com o Rickelme. Fase 1 continua bloqueada por ela,
  sem ação técnica nossa.

### O que fica na mesa

- **`CORS_ORIGINS`, porta 8000 e SMTP** seguem no painel, com o Rickelme e o
  Erick.
- **`register` neutro (#3.1)** — quando entrar, o `BackgroundTasks` precisa ir
  junto, senão a neutralidade nasce furada pelo tempo de resposta.
- **Serial único por empresa/CNPJ** — evolução do escopo por `owner_id`, para
  fechar o furo aceito (colegas da mesma empresa duplicando o mesmo aparelho).
  Condicionada à normalização do campo CNPJ; rodada própria.
- **SLA por ciclo de reabertura** — o chip agora diz a verdade sobre o ciclo 1;
  dar prazo próprio ao ciclo reaberto é outra conversa.
- **`e2e.yml`: duas execuções manuais verdes e depois ligar o `schedule`** (o
  bloco está comentado no arquivo). O primeiro run vai dizer se a estimativa de
  8–12 min por execução bate.
- **k6 / Fase 3** aguarda staging. Não tocar.

---

## 20/08/2026 — O SLA passa a medir conversa, não clique

Primeira frente da Helô — e a única que não depende da reunião com o cliente.
O Welton desenhou o atendimento por IA em
[`2026-08-11-helo-atendimento-ia-design.md`](docs/superpowers/specs/2026-08-11-helo-atendimento-ia-design.md);
a revisão contra o código (`87dd05a`) achou um pré-requisito que ninguém tinha
previsto, porque **já estava quebrado sem a Helô**.

| Commit | O que foi feito |
|---|---|
| `230d670` | `fix:` **primeira resposta do SLA passa a exigir uma fala ao cliente** |
| `docs:` | Desenho da regra nova + fechamento |

### O indicador media o tempo até alguém clicar

`sla_first_response` era gravado em três lugares, sempre sob
`old_status == TicketStatus.open`. Como o mapa de transições só deixa `open`
virar `in_progress` ou `cancelled`, "primeira resposta" queria dizer, na
prática, **"alguém assumiu ou cancelou o chamado"**.

O levantamento dos treze caminhos (tabela completa no
[desenho](docs/superpowers/specs/2026-08-20-primeira-resposta-sla-design.md))
achou distorções nas duas direções ao mesmo tempo:

- **Dois falsos negativos, no caminho mais usado.** `chat.py` não tocava no
  SLA — zero ocorrências. Técnico que responde pelo chat sem mexer no status
  não registrava nada. Pior: o `_apply_chat_transition` nem transiciona a
  partir de `open`, então o chamado ficava parado e mudo para o indicador.
- **Três falsos positivos.** Atribuir marcava. Assumir marcava. E **cancelar
  pelo `PATCH /status` marcava** — chamado cancelado entrava no tempo médio de
  resposta com poucos segundos. Cancelar pelo `DELETE`, o outro caminho, não
  marcava: dois jeitos de cancelar, dois resultados de SLA.
- **Um buraco.** Resolver um chamado que já saíra de `open` não marcava nada.
  Atendido, resolvido, e invisível para a métrica.

### O achado que apareceu no meio do caminho

Melhor que o problema original. Nos três pontos a ordem era esta:

```
ticket.sla_first_response = now
check_breaches(ticket, now)      # ← já vê o campo preenchido
```

E `check_breaches` só avalia o prazo **enquanto `sla_first_response` é nulo**.
Um chamado assumido três dias depois do prazo saía limpo, com
`sla_response_breach = False`. A condição viva do dashboard também exige o
campo nulo, então a violação sumia dos dois lados. **Na prática, primeira
resposta atrasada quase nunca era contada como violação.**

O conserto é a ordem: `register_first_response` avalia o prazo e só então
carimba. Autocontida, a ordem nos call sites deixou de importar.

### A regra nova não menciona status nenhum

Marca a **primeira mensagem de chat de quem não é o autor do chamado**, mais a
resolução como rede de segurança — a nota de resolução é texto que o cliente
lê, e sem ela o buraco continuaria.

"Não é o autor" em vez de "é staff" foi decisão deliberada: é o mesmo critério
que o `_notify_other_party` já usa para decidir a quem notificar. Mesma
pergunta — há alguém do outro lado? —, uma só resposta no código. Cobre de
graça o admin que abre chamado interno e responde a si mesmo.

Mudança de status **não conta**, nem para `awaiting_client` manual. Se a
equipe atende por telefone, a fala tem que virar mensagem no chamado de
qualquer jeito — para o SLA e para o próximo técnico que pegar o caso.

Não olhar para status é o que torna a correção pré-requisito da Helô, e não
consequência dela: o chamado que nasce em `ai_handling` e nunca passa por
`open` funciona igual. E a mensagem da IA é excluída por dois filtros
independentes, `is_ai` e remetente nulo — o teste do remetente nulo já está no
repositório, antes de a Helô existir.

### Sem migration e sem backfill

A regra decide quando gravar; não reescreve o que já está gravado. Chamado
fechado mantém o valor, relatório antigo não muda, e chamado vivo se corrige
na próxima mensagem.

O backfill era possível — `chat_messages` tem `sender_id` e `created_at` — e
foi recusado por dois motivos. Migration roda sozinha no boot do container, e
um `UPDATE` varrendo `tickets × chat_messages` é a categoria de coisa que
derruba a API na subida, como o guard de CORS derrubou na véspera. E
**reescrever números que a equipe já viu em relatório é pior do que ter um
passado torto e datado**.

### O número vai piorar, e foi combinado antes

O card de violação de resposta sobe e o tempo médio sobe, porque o indicador
deixa de apagar violação atrasada e deixa de contar clique como conversa. Não
é regressão — é ele parando de mentir. Como o deploy é manual, a comunicação
com a equipe acontece no tempo de quem sobe.

### Fica na fila: a reabertura entrega metade do que anunciou

Conferido de passagem, e é contradição de verdade. O changelog do produto da
v1.4.0 diz que "reabrir um chamado devolve um prazo de atendimento novo, em
vez de trazê-lo de volta já vencido". O `reopen_ticket` renova só o prazo de
**resolução** — o de resposta fica no dia da abertura original.

Dá para ver na tela: o `TicketDetailPage` desenha dois chips lado a lado, e o
chamado reaberto volta com "Resolução" contando de novo e **"Resposta:
Vencido"**, permanentemente. Metade da promessa.

Não é conserto trivial, e por isso não entrou: renovar o prazo de resposta
obriga a decidir o que fazer com o `sla_first_response` do ciclo anterior —
zerá-lo apaga o único registro que existe dele, o que provavelmente pede um
campo por ciclo em vez de um campo por chamado. Decisão de produto própria.

### Testes

17 novos, nenhum dependendo do relógio: `now` é sempre injetado por parâmetro
e a função não chama `datetime.now()`. Dez sobre o núcleo puro (incluindo
resposta atrasada preservando a violação, pausa esticando o prazo e o
remetente nulo da Helô), dois nas rotas de chat e cinco de regressão — assumir,
cancelar e atribuir **não** marcam; resolver fora de `open` marca. Suíte
completa em 466 testes, cobertura 82,65%.

---

## 19/08/2026 (noite) — Terceira rodada da revisão

Um `/code-review` sobre 51 arquivos desde `154ec74` verificou token a token que
a reformatação do black (`57ca9d9`) é semanticamente idêntica e aprovou o
403→404, o `field_validator` do `APP_ENV`, o guard do
`EMAIL_VERIFICATION_ENABLED` e os testes novos do front. Sobraram três achados,
todos fechados aqui.

| Commit | O que foi feito |
|---|---|
| `a1bbd94` | `fix:` **o dummy do login dessincronizava de `BCRYPT_ROUNDS`** — a única piora que a rodada anterior introduziu, e ela veio justamente de consertar outra coisa |
| `b1ab978` | `fix:` **staff criava equipamento pertencente a staff** em `POST /equipment/my` |
| `3efb0cf` | `feat:` **seletor de dono na ProductsPage**, fechando o ciclo do `51a9cb8` |

### O knob vivo virou armadilha (`a1bbd94`)

Ligar `bcrypt_rounds` ao `pwd_context` (`b06228f`) tirou a configuração morta —
e criou uma pior: o dummy seguia fixado em 12 por literal. Medido antes de
corrigir, com `BCRYPT_ROUNDS=14`: **o e-mail desconhecido custava 486 ms e o
cadastrado 1777 ms**. O oráculo de tempo que o `f8e6013` fechou reabria maior
do que era originalmente (1 ms contra 250 ms).

O teste de paridade não pegava, e a razão importa: ele comparava o dummy com o
`pwd_context` **do processo que roda a suíte**, que nunca tem `BCRYPT_ROUNDS`
no ambiente. Afirmava 12 == 12 e passava verde enquanto produção divergia — um
teste verdadeiro sobre o ambiente errado.

Agora o import se encarrega: `_dummy_no_custo_do_contexto` compara o custo
embutido no literal com o do contexto e **só regera quando divergem**. No
caminho normal não paga bcrypt nenhum, que era o motivo de o hash ser fixo;
quem sobe os rounds paga um hash por processo, uma vez. O contrato de teste
passa a ser contra `settings.bcrypt_rounds`, não contra o contexto do processo.
Depois da correção: **1846 ms contra 1796 ms**.

### `/equipment/my` é do cliente, nos verbos que escrevem (`b1ab978`)

`POST /equipment/my` fazia `owner_id = actor.id` com qualquer perfil, então
técnico e admin criavam equipamento pertencente a staff — o mesmo estado que o
`_valida_dono` recusa com 400 nos endpoints de staff. Equipamento assim some da
listagem escopada e nunca vira chamado.

`POST`, `PATCH` e `DELETE` passam a exigir `authorize(UserRole.client)`. A
**leitura fica aberta de propósito**: se algum usuário virou staff depois de ter
sido cliente, o equipamento antigo continua existindo, e negar o `GET`
esconderia dele o que já era seu. Verificado antes que nenhuma tela quebra —
`/equipment` não tem `RoleGuard`, mas o link da sidebar é `roles: ["client"]` e
a `EquipmentPage` não ramifica por perfil; staff só chegava lá digitando a URL.

Efeito colateral saudável: o ramo de 403 para staff no `_check_equipment_owner`
virou código morto e saiu junto, com o teste que o cobria — ele passava, mas
por um motivo que deixou de existir.

### Seletor de dono (`3efb0cf`)

O `productService` omitia `owner_id` nos tipos de payload, então o backend
aceitava o campo desde `51a9cb8` e nenhum caller o enviava.

Entra um `SearchSelect` em `components/ui`, com **busca no servidor**. Um
dropdown pré-carregado não serve: `GET /users` tem `limit` máximo de 100 e
ordena por `created_at desc`, então quebraria em silêncio ao passar de 100
clientes — mostrando os 100 mais recentes, ordem que não ajuda a procurar um
nome. O componente não conhece a API (recebe `onSearch`), o que mantém `ui/`
apresentacional.

O campo aparece ao criar **e** ao editar, com "— Sem dono —": é o que conserta
os órfãos existentes um a um, sem migration. Sem backfill automático — o
sistema não tem como adivinhar dono.

Detalhe que só aparece implementando: o RED do service foi no **`tsc`**, não no
Vitest. O runtime já repassava o payload inteiro; quem barrava era o tipo.

### Fila desta rodada

- **Higiene de rota**: `/onboarding` está sob `AuthGuard` mas **fora** do
  `OnboardingGuard`, então staff consegue abrir a tela de onboarding digitando
  a URL. O bloqueio no backend (`b1ab978`) já fechou a porta que importava — a
  `OnboardingPage` chama `createMyEquipment` —, mas a rota em si continua
  aberta. Higiene, sem urgência.
- **Filtro "sem dono"** na listagem de equipamentos da ProductsPage, para o
  staff encontrar os órfãos remanescentes sem varrer página por página.

---

## 19/08/2026 — Push, ressurreição do CI e destrave do login

O push dos 24 commits da frente de segurança revelou que **o CI do main
estava vermelho desde 06/08** — e como o black rodava antes do pytest, **a
suíte do backend nunca rodava**: o gate de testes estava morto sem ninguém
perceber. Duas causas empilhadas, corrigidas em sequência, e um bug de
produção reportado pelo Rickelme no mesmo dia.

| Commit | Tipo | O que foi feito |
|---|---|---|
| `57ca9d9` | style | Reformata o backend com o black pinado (27 arquivos, zero lógica) — decisão do Rickelme; era a 1ª causa do CI vermelho |
| `4449ce2` | test | 2ª causa, revelada quando o pytest voltou a rodar: `keys/` é gitignored e o CI não tinha chaves JWT — 54 testes com `FileNotFoundError`. O conftest agora gera par RSA efêmero por sessão; `pytest` roda em máquina zerada |
| `1b3d355` | fix | **Login travado em produção** ("Confirme seu e-mail" sem e-mail chegar): a exigência era *inferida* de `SMTP_USER`/`SMTP_FROM_EMAIL` preenchidos — e o `.env.example` vem com os dois preenchidos (senha `CHANGE_ME`). Agora a adoção é explícita: `EMAIL_VERIFICATION_ENABLED` (default `false`) **e** SMTP presente; flag ligada sem SMTP recusa o boot em produção. Contas presas voltam a entrar sem mexer no banco |

Resultado: **CI verde de ponta a ponta no `4449ce2`** — o primeiro do main
desde antes de 06/08, com a suíte do backend (agora 435 testes, 82,35%)
rodando como gate de verdade.

**Fica na fila para quando o SMTP for adotado**: ligar
`EMAIL_VERIFICATION_ENABLED=true` no painel e decidir o que fazer com as
contas antigas criadas como não-verificadas (backfill ou reenvio de link).

**Aviso ao time**: a reformatação tocou 27 arquivos — trabalho local em
andamento terá conflitos cosméticos ao puxar (resolver com pull +
reaplicar `black .`). Código novo no backend deve passar pelo black antes
do commit, senão o CI volta a ficar vermelho.

### Segunda rodada da revisão (`51a9cb8` … `701df8e`)

Um segundo `/code-review`, agora sobre o diff completo contra o upstream (13
arquivos), confirmou o núcleo dos commits anteriores e trouxe seis achados mais
um fora do diff. Todos resolvidos nesta rodada.

| Commit | O que foi corrigido |
|---|---|
| `51a9cb8` | `feat:` **equipamento órfão** — staff criava equipamento sem `owner_id` e nenhum endpoint atribuía dono depois. Com o escopo por dono, esse equipamento ficava invisível ao cliente real *para sempre*: fora da listagem, barrado no `GET`, recusado no vínculo de chamado, e recadastrar batia no `409` do número de série. `owner_id` opcional entra nos endpoints de **staff**, validando que o dono existe e é cliente |
| `b06228f` | `fix:` **`BCRYPT_ROUNDS` era knob morto** — documentado no `.env.example`, lido pelo `Settings` e nunca passado ao `pwd_context`. Subir para `14` no painel não mudava nada, e a paridade de custo do hash descartável seguia dependendo de coincidência |
| `a06daa4` | `refactor:` **normalização do `APP_ENV` só existia em produção** — `is_development` e o rate limiter comparavam a string crua: `APP_ENV=Testing` num job de CI subia o limiter **ligado** contra o `redis_url`, e `Development` desligava o `/docs` calado. Vira `field_validator` no campo, com três propriedades irmãs lendo o valor já normalizado |
| `4d8fbbf` | `test:` **`_env_file=None` não isola do ambiente** — só do `.env`. Variável exportada vence o default do pydantic-settings, então quem tivesse `CORS_ORIGINS` no shell via os testes de default quebrarem. O helper passa a limpar as quatro sensíveis enquanto constrói |
| `637ad0f` | `fix:` **oráculo 403/404** — equipamento alheio devolvia `403` e inexistente `404`, o que dizia ao cliente quais ids existem. Ver a decisão revista abaixo |
| `701df8e` | `feat:` **`FORWARDED_ALLOW_IPS`** — o achado fora do diff. Ver o aviso de topologia abaixo |
| — | `docs:` este registro e o `Changelog.md`, com a entrada do escopo de equipamento movida de **Desempenho** para **Segurança**: o texto dela descreve vazamento de número de série entre clientes, e quem varresse o changelog atrás de mudanças de segurança antes de um deploy passaria batido |

O `owner_id` ficou em `EquipmentStaffCreate`/`EquipmentStaffUpdate`, herdados
dos schemas compartilhados, e **não** nos corpos aceitos pelos
`/equipment/my*`. Colocá-lo no schema comum daria ao cliente o controle do
dono, porque o `PATCH /equipment/my/{id}` aplica o corpo inteiro com `setattr`
— há dois testes só para acusar isso se alguém unificar os schemas mais tarde.
Falta a tela: o seletor de dono na `ProductsPage` não entrou nesta rodada, a
API veio primeiro.

#### Decisão revista: `404` no lugar do `403` para equipamento alheio

Na rodada anterior o `403` foi mantido por **consistência com o `403` dos
chamados**. A revisão apontou que isso deixa em pé um oráculo de existência
dentro da própria mudança feita para fechar oráculos, e o argumento novo vence:
distinguir "não é seu" de "não existe" não entrega nada ao usuário legítimo e
custa zero para fechar.

Agora, para o perfil **cliente**, a recusa sai como `404` com o mesmo texto de
um id inexistente — constante única, porque mensagens diferentes devolveriam
pelo detalhe o que o status parou de contar. Vale também para os
`/equipment/my*`. Para **staff** continua `403`: quem já enxerga o parque
inteiro pelo `GET /equipments/{id}` não ganha nada com o `404`, que ali seria
só uma resposta enganosa.

Os **chamados seguem como estão**. Aplicar o mesmo critério lá é refactor
maior, com mais call sites e mais perfis envolvidos — fica na fila.

> ⚠️ **TOPOLOGIA RESPONDIDA — a porta 8000 do backend ESTÁ PUBLICADA na
> internet** (confirmado pelo Rickelme em 19/08/2026). **Não definir
> `FORWARDED_ALLOW_IPS` enquanto isso for verdade.**
>
> O contexto: o `start.sh` sobe o uvicorn sem autorizar proxy nenhum, e o
> default do uvicorn (`FORWARDED_ALLOW_IPS=127.0.0.1`) faz o
> `get_remote_address` do rate limiter enxergar o IP do **proxy**, não o de
> quem chamou. Para o tráfego que entra pelo proxy, o
> `RATE_LIMIT_LOGIN=5/15minutes` é hoje **um balde único**: cinco senhas
> erradas de qualquer pessoa travam o login de todos os usuários.
>
> Ligar a variável resolveria isso — e, com a porta publicada, abriria coisa
> pior: quem chamasse a porta direto forjaria o `X-Forwarded-For` e **furaria o
> rate limit por completo**, uma chave por requisição. Trocar um limite fraco
> por nenhum limite não é troca.
>
> **Plano, nesta ordem — a ordem é a correção:**
>
> 1. **Fechar a publicação da porta 8000 no EasyPanel**, deixando só o proxy
>    alcançar o container. Conferir antes que nada legítimo dependa da porta
>    direta — o front chama a API pelo domínio, via proxy.
> 2. **Só então** definir `FORWARDED_ALLOW_IPS=*` no painel. Com a porta
>    fechada, o único que consegue mandar `X-Forwarded-For` é o próprio proxy,
>    e o rate limit passa a valer por IP real.
>
> Inverter os passos é o cenário ruim descrito acima. Enquanto o passo 1 não
> acontecer, o balde global fica — é o estado seguro dos dois.
>
> O passo 1 vale por si, além do rate limit: com a porta aberta, a API é
> alcançável passando por fora do proxy, e com ela tudo o que o proxy faz na
> frente.
>
> O `start.sh` de propósito não ganhou flag: o uvicorn já lê essa variável do
> ambiente, e uma flag criaria duas fontes que podem divergir. O boot em
> produção avisa no log enquanto a variável estiver vazia — o aviso é
> **esperado** até o passo 2, não é regressão.

### Rodada de testes do front (`0cd019a` … `3ae937c`)

Um test review do frontend (skill `help-test-review`) mapeou a suíte Vitest
contra o código e priorizou os gaps por risco. O review corrigiu de passagem
uma informação da própria skill: **Vitest RODA no CI** desde `1583b8b` — teste
de front quebrado bloqueia merge. O que segue fora do CI é só Playwright e k6.

| Commit | O que entrou |
|---|---|
| `0cd019a` | `test:` **interceptor do axios** (`api.ts`, era 0%) — o código que governa toda requisição: Bearer, refresh no 401, fila de chamadas concorrentes durante o refresh. 11 casos cobrindo os três guards anti-loop, os dois desfechos de logout forçado e a concorrência (dois 401 → UM refresh). Dois mutantes nos guards confirmaram que a suíte pega regressão |
| `f51685f` | `test:` **guards de rota** (`AuthGuard`, `RoleGuard`, `OnboardingGuard`, eram 0% e invisíveis) — `src/components/layout/` estava fora do `include` de cobertura do Vitest, então o relatório nem sabia que a camada existia. 10 casos + o include corrigido no `vite.config.ts` |
| `d792686` | `test:` **equipmentService** (era 0%) — superfície de front da mudança de dono de equipamento. Fixa o `product_id` na query do POST, o desempacote de `items`, o `is_active=false` na query e a limpeza de máscara do CNPJ/CEP |
| `2db8dfa` | `fix:` **"Equipment not found" sem tradução** — achado do review cruzando a mudança `637ad0f` do backend com o `TRANSLATIONS` do `apiError.ts`: desde o 403→404, essa é a mensagem que o cliente recebe para equipamento alheio, e o toast mostrava a string crua em inglês. A entrada antiga `Not your equipment` cobria o fluxo que deixou de existir |
| `6049181` | `test:` **toastError** (caminho de erro da aplicação inteira, era 0%) e os ramos de objeto/array do `cn` |
| `3ae937c` | `chore:` `frontend/coverage/` no `.gitignore` — o relatório do `test:coverage` ficava commitável e o eslint tropeçava nos js gerados |

Suíte do front: **192 → 229 testes** (30 arquivos), tudo verde; lint e
typecheck limpos (os 3 warnings restantes do eslint pré-existem em
`ChatPanel`, `ThemeContext` e `GroupsPage`). Cobertura da parte medida:
50,6% → 54,4% — com `api.ts`, os 3 guards, `equipmentService`, `toastError` e
`utils` em 100%.

**Deixado de fora de propósito:** os serviços 0% restantes (`groupService`,
`reportService`, `chatService`, `calendarService`, `auditService`,
`dashboardService`, `slaService`, `tagService`) são wrappers finos de
`api.get/post` — testá-los daria cobertura sem dar confiança; cobrir apenas
quando ganharem transformação (o padrão `withAvatarUrl` do `userService`).
Componentes de apresentação (`Alert`, `Avatar`, `Card`, `Textarea`) idem. Os
que têm lógica real e seguem descobertos: `FilterSelect`, `FormDropdown` e
`ThemeContext` — fila de prioridade baixa.

---

## 18/08/2026 — Auditoria de segurança, correções e CI

Primeira rodada com as skills do projeto: auditoria de segurança completa,
correção dos dois achados graves e primeira fase do reforço de testes no CI.

### Commits

| Commit | Tipo | O que foi feito |
|---|---|---|
| `1d6e766` | docs | 11 skills `help-*` em `.claude/skills/` — revisão de código, segurança, endpoints, migrations, env, testes, deploy, commit, PR, refactor e changelog (adicionadas via `git add -f`, pois `.claude/` é gitignored) |
| `0c7164f` | fix | 🟠 Fecha XSS armazenado na Base de Conhecimento — `frontend/src/lib/markdown.ts` sanitiza o HTML renderizado com DOMPurify; 7 testes provam a neutralização |
| `464d9be` | fix | 🟠 Liga rate limiting (slowapi, 5/15min) nos endpoints de autenticação — login, register, forgot-password e resend-confirmation; teste prova o 429 e que o limiter desligado (padrão em `APP_ENV=testing`) não afeta a suíte |
| `1583b8b` | ci | Vitest no job do frontend, entre o typecheck e o build (Fase 1 do plano de testes no CI) |
| `ec3a86b` | docs | Este registro de mudanças e o [Changelog.md](Changelog.md) do repositório |
| `724322f` | fix | 🟡 Fecha o achado #5 — `GET /products/{id}/equipments` e `GET /equipments/{id}` deixam de vazar equipamento (e número de série) entre clientes: listagem filtrada por dono e 403 no detalhe alheio. Escrito em TDD — os testes falharam antes da correção |
| `f8e6013` | fix | 🟡 Fecha o achado #3.2 — o login pulava o bcrypt para e-mail inexistente e o tempo de resposta (~1 ms contra ~250 ms) denunciava quais contas existem. Passa a verificar contra um hash descartável de 12 rounds |
| `8ab84c8` | fix | 🟡 Fecha o achado #4 — o boot em `APP_ENV=production` passa a exigir `CORS_ORIGINS` com domínio real e a recusar `*`, ao lado da validação que já existia para a `SECRET_KEY` |

### Auditoria (Passo 1)

Varredura estática dos 17 routers do backend:

- **Nenhuma rota desprotegida** — o padrão de alias enganava o grep, mas a
  verificação manual confirmou a cobertura de autenticação.
- **2 achados 🟠** (graves): XSS armazenado na KB e ausência de rate limiting
  na autenticação — ambos confirmados e corrigidos nesta mesma rodada.
- **2 achados 🟡** (médios) e **1 🔵** (informativo) — registrados na fila
  abaixo.
- Controles corretos reconhecidos: `/files/{token}` com JWT assinado e guarda
  de path traversal; escopo do client consistente; resposta neutra no
  login/forgot; anonimização LGPD preservando o AuditLog.

### Verificação

- Backend: **399 testes passando**, cobertura **81,90%** (gate de 80% mantido).
  `pytest` roda verde **sem variável de ambiente no comando** desde o
  `e4ec7f2`.
- Frontend: **192 testes passando**, `tsc` e `ruff` limpos.
- Todo conserto veio acompanhado do teste que o prova.

### Achado #5 — equipamento escopado por dono (`724322f`)

Fechado ainda nesta data, depois da rodada inicial, com o ciclo invertido a
pedido: **os testes vieram antes da correção e falharam** (`200` onde se
esperava `403`), provando que exercitavam a lacuna real.

- **Regra**: cliente vê apenas o próprio equipamento; equipamento **sem dono**
  também é negado (*fail closed*, mesmo critério do `/equipment/my`). Staff
  (admin e técnico) continua com acesso total, porque precisa para suporte.
- **403, não 404** — consistência com o `_check_ticket_access` de tickets e
  anexos. A preocupação de enumeração está registrada no #3 e será tratada lá.
- **Nenhuma tela mudou**: verificado antes de codificar que o cliente só usa
  `/equipment/my*`, que a `ProductsPage` (única consumidora da listagem) está
  sob `RoleGuard` de staff e que o GET singular não é consumido pelo front.
- `test_get_equipment` foi atualizado para ator staff: como cliente, ele
  afirmava justamente o acesso que esta correção fecha.

### Investigado e documentado (sem esconder)

- **`black --check .` reprova no main** — não é culpa do `auth.py`: com o
  `black==25.1.0` pinado, 24 arquivos reprovam. Causa: muitas linhas acima de
  100 caracteres que o black quebraria, e o ruff do projeto ignora `E501`
  (`pyproject.toml`) — então ruff passa e black não. Decisão de time pendente:
  reformatar tudo de uma vez ou alinhar ruff/black. Os arquivos novos desta
  rodada são black-limpos.

  **Resolvido em 19/08/2026 (`57ca9d9`)**: o primeiro push da frente revelou a
  gravidade real — **o CI do main estava vermelho desde 06/08** (seis runs
  seguidos), e como o black roda antes do pytest no job, **a suíte do backend
  nunca rodava no CI**: o gate de testes estava morto sem ninguém perceber.
  Decisão do Rickelme: reformatação mecânica com o black pinado — 27 arquivos,
  zero mudança de lógica, suíte verde (431/82,34%) e ruff limpo depois.

### Achados #3.2 e #4 — enumeração por tempo e CORS (`f8e6013`, `8ab84c8`)

Mesma disciplina do #5: investigação primeiro, aprovação, testes falhando
antes da correção.

**#3.2 — tempo de resposta do login.** A mensagem de erro já era neutra, mas o
relógio não: com e-mail inexistente o `or` curto-circuitava, o bcrypt nunca
rodava e a resposta voltava em ~1 ms contra ~250 ms de um e-mail cadastrado
(`BCRYPT_ROUNDS=12`). Agora a senha é conferida contra um hash descartável
(`DUMMY_PASSWORD_HASH`, 12 rounds, em `app/core/security.py`) e os dois
caminhos custam o mesmo. **O teste não cronometra nada** — medir tempo seria
instável; ele afirma que a verificação de senha roda também no caminho do
usuário inexistente, e falha se alguém reintroduzir o curto-circuito.

**#4 — CORS.** O boot em `app_env=production` passa a recusar `CORS_ORIGINS`
apontando para localhost/127.0.0.1 ou contendo `*`, ao lado da validação da
`SECRET_KEY`. O que motivou o rigor: o `frontend/nginx.conf` **não faz proxy**
para a API, então o navegador fala com outro domínio e o CORS é obrigatório —
com o default, o front ficaria bloqueado sem nenhum erro no backend.

> ⚠️ **Dependência de ambiente no deploy:** o boot de produção agora depende de
> **`CORS_ORIGINS`** (com o domínio real do front), de **`FRONTEND_URL`** e de
> **`APP_ENV`**. Hoje as duas primeiras existem no EasyPanel — confirmado antes
> da mudança —, mas **recriar o serviço sem elas derruba a API na subida**, com
> o container reiniciando em loop. Se algum dia o serviço for recriado do zero,
> configure-as antes do primeiro boot.
>
> Vale também para **migração avulsa**: `alembic/env.py` instancia `Settings`,
> então rodar `alembic upgrade` num shell de produção sem essas variáveis falha
> do mesmo jeito — não é só o boot da API.

Registrado como possibilidade futura, sem ação nesta rodada: o
`CORSMiddleware` usa `allow_credentials=True`, dispensável porque a
autenticação é por Bearer token no header, não por cookie. Remover reduziria
superfície, mas mexe em comportamento de rede.

### Correções da revisão de código (`e4ec7f2` … `53312aa`)

Um `/code-review` profundo sobre os commits locais confirmou que os fixes
funcionam como testados, mas achou bordas que valia fechar antes do push,
enquanto o histórico ainda era local.

| Commit | O que foi corrigido |
|---|---|
| `e4ec7f2` | `test:` **suíte dependia do `.env` local** — `pytest` na máquina de quem desenvolve pegava `APP_ENV=development` e subia o rate limiter **ligado**, fazendo os testes de login competirem com o limite de 5/15min. Verde no CI, intermitente local. Agora um `conftest.py` fixa o ambiente antes dos imports, e `pytest` sem env explícito roda verde |
| `72f31bc` | `fix:` **bcrypt no event loop** — o mais sério: `verify_password` é síncrono (~250 ms) e travava o loop, com todas as requisições em voo; o hash de custo igualado tinha estendido o bloqueio ao caminho do e-mail inexistente. Vai para `run_in_threadpool`, e os dois pontos de verificação viraram um |
| `ef636fe` | `fix:` **cinco bordas do guard de produção** — lista vazia passava (`any()` sobre lista vazia é falso); `APP_ENV=Production`/`prod` pulava **todas** as validações, inclusive a da `SECRET_KEY`; o formato JSON não fazia strip e estourava `JSONDecodeError` cru; `localhost` como substring barrava domínio legítimo e deixava passar `[::1]`/`0.0.0.0` (agora compara o host via `urlparse`); e `FRONTEND_URL` ganhou o mesmo guard |
| `9634d7e` | `test:` **paridade de custo do hash descartável** — os 12 rounds batiam por coincidência (`settings.bcrypt_rounds` nunca foi aplicado ao `pwd_context`). Se o dummy ficar mais barato, a enumeração por tempo reabre sem nenhum teste perceber; agora é contrato |
| `2ad773c` | `refactor:` **recusa de equipamento alheio unificada** — o check de dono estava inline em três endpoints, e o 403 mais novo divergia no texto. Vira `_check_equipment_owner`, no espírito do `_check_ticket_access`, sem ampliar permissão: `/equipment/my` segue estrito até para admin |
| `53312aa` | `test:` limpeza — harness duplicado que pagava dois bcrypts reais, e mock que decidia o retorno pela ordem das chamadas |
| `751bfeb` | `fix:` **bcrypt no event loop nos endpoints restantes** — o mesmo defeito do `72f31bc` nos pontos que sobraram: `register`, `reset-password`, `POST /users` e `change-password`. Cinco chamadas, quatro endpoints, todas para `run_in_threadpool` |

O `reset-password` não estava na lista da revisão: apareceu ao varrer todos os
call sites de bcrypt antes de corrigir, e entrou porque é o mesmo defeito. O
espião de thread virou utilitário no `conftest.py`, agora que três arquivos de
teste precisam dele.

### Fila para a próxima rodada

Decisões de produto levantadas pela revisão, registradas sem correção:

- **Unicidade global de número de série** — o `409` do `POST`/`PATCH
  /equipment/my` responde por seriais de qualquer dono, então serve de oráculo:
  dá para descobrir se um serial existe no sistema. Decidir primeiro a regra de
  negócio: serial é único global, ou a unicidade deve ser por dono?
- ~~**Equipamento sem dono fica órfão**~~ — **API resolvida em `51a9cb8`**
  (`owner_id` opcional nos endpoints de staff). Falta a **tela**: seletor de
  dono na `ProductsPage`, para o staff atribuir sem chamar a API na mão.
- **Oráculo de timing em `forgot-password`/`resend-verification`** — o envio de
  e-mail é síncrono e só acontece no ramo da conta existente, então o tempo de
  resposta vai denunciar quais e-mails têm conta **quando o SMTP entrar**.
  Correção natural: `BackgroundTasks`. Agrupar com a rodada do SMTP/#3.1.
- ~~`hash_password` e `verify_password` fora do login~~ — **resolvido em
  `751bfeb`** (aprovado depois de registrado aqui).

- 🟢 **#3.1 Register neutro — aprovado em desenho, aguardando SMTP em
  produção.** O SMTP ainda não está configurado, e sem ele a resposta neutra
  criaria um beco sem saída: o usuário legítimo que digitasse um e-mail já
  cadastrado ficaria sem conta e sem aviso, porque o e-mail de "você já tem
  conta" não sairia. O `409` do register fica como está por enquanto. Quando o
  SMTP entrar, a implementação **já está pré-autorizada** neste formato, sem
  rediscutir UX: resposta `201` neutra + tela "Falta um passo" (que já existe
  em `RegisterPage.tsx`) + e-mail "você já tem conta"; sai o bloco
  `if (status === 409)` do front.
- **Recusa por dono nos chamados** — o `403` de `_check_ticket_access` tem o
  mesmo formato de oráculo que o de equipamentos acabou de perder. Aplicar o
  mesmo critério lá é refactor maior, com mais call sites e mais perfis
  envolvidos; fica para uma rodada própria.
- **CI Fase 2/3** — Playwright em `e2e.yml` separado (workflow_dispatch +
  noturno) e k6 contra staging; proposta escrita, aguardando decisão de
  investir no ambiente.
