# Helô pública na landing — plano de implementação

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: superpowers:subagent-driven-development ou superpowers:executing-plans, tarefa por tarefa. Passos com checkbox (`- [ ]`).

**Objetivo:** a bolinha da Helô no canto da landing abre um chat que resolve o certificado e as dúvidas dos manuais, leva ao chamado o que ela não resolve e guarda cada conversa, anônima, com a marca de como terminou.

**Arquitetura:** o backend é o dono da conversa. Cada toque num botão e cada mensagem escrita vão para um endpoint público, sem login. Ele grava a mensagem, decide o próximo passo (resposta pronta, lista de aparelhos ou pergunta ao modelo) e devolve a fala da Helô com os botões seguintes. Quem decide é uma função pura (`decide`), testada sem banco. A parte que grava e chama a IA reaproveita a Helô do chamado: embedding, busca nos manuais com todos os filtros e DeepSeek. A diferença é um prompt próprio, sem cadastro. O front só desenha o que recebe e não guarda nenhum texto da Helô, além da reserva que recebe ao abrir a página. Um interruptor próprio, guardado no banco, diz se a bolinha aparece. Ele é mudado pelo admin em Configurações, que é a tela de SLA de hoje, transformada numa tela com seções.

**Tecnologia:** FastAPI, SQLAlchemy async, Alembic, pgvector, slowapi e pytest no back. React 19, Tailwind 3.4, Vitest 4 com happy-dom e Testing Library no front.

**Spec:** `docs/superpowers/specs/2026-12-23-helo-publica-design.md`

## Restrições gerais

- Repositório **público**: nada de senha, variável de ambiente, dado de cliente ou conteúdo de manual em código, commit ou documento. As perguntas da medição (Tarefa 9) ficam fora do repositório.
- **Nada de IP, nome ou dado de quem conversa** nas tabelas da Helô pública. O limite por IP usa o IP só na hora, no Redis do slowapi.
- **A Helô do chamado não muda.** Os seguintes ficam como estão: `SISTEMA`, `le_resposta`, `responde_triagem`, o comportamento de `busca_trechos` e `TETO_DE_DISTANCIA`. Os testes de `test_helo*.py` que já existem continuam verdes sem edição.
- O interruptor da pública é independente de `HELO_ENABLED` e de `HELO_MODO`, e começa **desligado** (sem linha no banco = desligada).
- Textos da Helô **literais do desenho**: abertura (5.1), respostas prontas (5.2), mensagem de quando ela não resolve (5.5) e FAQ (5.10). Os nomes dos botões das telas são "Entrar", "Criar conta" e "Abrir chamado".
- Aparelhos, nesta ordem e com estes nomes: Phoebus, iBlow10 PRO, Mark X, Mercury, EBS-010, Titan, Deimos, AlcoTorch V11. Depois vem o 9º botão, "Outro aparelho ou não sei".
- A pública **nunca** oferece o WhatsApp como alternativa ao chamado. Ele só aparece dentro do texto fixo de 5.5, para quem tiver problema ao abrir o chamado.
- Landing: só a paleta `hs-*` e `white`, nenhum `dark:` e nenhum token do tema. Os arquivos ficam direto em `frontend/src/pages/landing/`, para cair no teste "isolada do tema do sistema". Todo título declara a própria cor, e todo link declara a cor do hover (o `base.css` pinta h1–h4 e `a:hover`).
- Comentários sem nome de pessoa: "Decidido em 23/12/2026".
- Commit por tarefa, no formato `tipo: descrição em português`, com a linha `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` no fim. Push e deploy só com o pedido do Welton.
- Front: testes rodam do caminho com C maiúsculo (`cd "C:/Users/Welton/Documents/GitHub/HelpHS/frontend" && npx vitest run <arquivos> --testTimeout=20000`). O tipo é conferido com `npx tsc -b`, nunca com `tsc --noEmit`. Prettier só em arquivo que já está no formato (`npx prettier --check <arquivo>` antes); os da landing estão.
- Back: `cd backend && .venv/Scripts/python -m pytest <arquivos> -q`. Os `*_postgres.py` precisam de `TEST_POSTGRES_URL` apontando para o banco de testes com pgvector, nunca para o `helpdesk_db`. Antes do commit: `ruff check .`, `black --check .` e `mypy app`, como no CI.

## Pontos de atenção na revisão

1. **`conversa_id` desconhecido, de conversa já encerrada ou parada há mais de 30 minutos:** abre conversa nova, sem 500, e a parada vira "sem fim" na hora. Teste na Tarefa 6.
2. **Rede fora, 429, 404 (desligada no meio da conversa) ou 500:** a janelinha mostra a mensagem de reserva (5.5) e os três botões voltam, sem travar. Teste na Tarefa 11.
3. **Dois envios seguidos antes da resposta** (duplo clique, Enter repetido): só um vai para a rede. Teste na Tarefa 11.
4. **Aparelho da lista sem produto no banco** (nome diferente ou produto inativo): a dúvida termina na mensagem de 5.5 com o motivo "fora da base", sem 500 e sem buscar em tudo. Teste na Tarefa 6.
5. **Texto colado com mais de 1000 caracteres:** o front não deixa passar (`maxLength`). Se passar, o back responde 422, e a janelinha mostra a reserva. Testes nas Tarefas 7 e 11.

---

### Task 1: tabelas da Helô pública e da configuração

**Arquivos:**
- Alterar: `backend/app/models/models.py` (nova seção `# ── HELÔ PÚBLICA ──` depois de `HeloIndexacao`)
- Criar: `backend/alembic/versions/h1e2l3o4p5u6_helo_publica.py` (`revision = "h1e2l3o4p5u6"`, `down_revision = "w1m2a3n4u5a6"`, que é a head única hoje)
- Testar: `backend/tests/test_helo_publica_modelo.py`

**Interfaces:**
- Produz:
  - `Configuracao`, tabela `configuracoes`:
    - `chave: str`, String(80), chave primária;
    - `valor: dict`, JSONB, obrigatório;
    - `atualizado_em: datetime`, tz, `server_default=now()`;
    - `atualizado_por_id: uuid | None`, FK `users.id`, `ondelete="SET NULL"`.
  - `HeloPublicaConversa`, tabela `helo_publica_conversas`:
    - `id: uuid`, chave primária, `default=uuid4`;
    - `iniciada_em: datetime`, tz, com índice;
    - `ultima_mensagem_em: datetime`, tz, com índice;
    - `aparelho: str | None`, String(40): a chave, por exemplo `"phoebus"`;
    - `produto_id: uuid | None`, FK `products.id`, `SET NULL`;
    - `pergunta_pendente: str | None`, Text;
    - `trocas: int`, `server_default="0"`;
    - `desfecho: str | None`, String(40), com índice;
    - `motivo: str | None`, String(200);
    - `encerrada_em: datetime | None`.
  - `HeloPublicaMensagem`, tabela `helo_publica_mensagens`:
    - `id: uuid`;
    - `conversa_id: uuid`, FK com `ondelete="CASCADE"` e índice;
    - `autor: str`, String(10): `"pessoa"` ou `"helo"`;
    - `via: str`, String(10): `"botao"`, `"texto"`, `"pronta"` ou `"ia"`;
    - `conteudo: str`, Text, obrigatório;
    - `criada_em: datetime`, tz, `server_default=now()`, com índice.
  - CHECKs no banco:
    - `desfecho IN ('resolvida','foi_para_o_chamado','foi_para_o_email_de_servicos','sem_fim')` ou nulo;
    - `autor IN ('pessoa','helo')`;
    - `via IN ('botao','texto','pronta','ia')`.
  - `via="ia"` quer dizer "o modelo foi chamado para esta fala", mesmo quando o texto final é o fixo de 5.5. É o que o teto diário conta.

- [ ] **Step 1: escrever o teste que falha**

```python
def test_nenhuma_tabela_da_helo_publica_tem_coluna_de_ip_nem_de_pessoa():
    proibidas = {"ip", "ip_address", "user_id", "nome", "email", "cnpj", "telefone"}
    for tabela in (HeloPublicaConversa.__table__, HeloPublicaMensagem.__table__):
        assert not proibidas & {c.name for c in tabela.columns}

def test_desfechos_e_autores_aceitos_estao_no_check():
    checks = " ".join(
        str(c.sqltext)
        for t in (HeloPublicaConversa.__table__, HeloPublicaMensagem.__table__)
        for c in t.constraints
        if isinstance(c, CheckConstraint)
    )
    for valor in ("resolvida", "foi_para_o_chamado", "foi_para_o_email_de_servicos",
                  "sem_fim", "pessoa", "helo", "botao", "texto", "pronta", "ia"):
        assert f"'{valor}'" in checks

def test_apagar_a_conversa_apaga_as_mensagens():
    fk = next(iter(HeloPublicaMensagem.__table__.c.conversa_id.foreign_keys))
    assert fk.ondelete == "CASCADE"
```

- [ ] **Step 2: rodar e ver falhar**
  Rodar: `.venv/Scripts/python -m pytest tests/test_helo_publica_modelo.py -q`. Esperado: ImportError de `HeloPublicaConversa`.
- [ ] **Step 3: criar os três modelos e a migration.** A migration cria as tabelas, os índices e os CHECKs, e o downgrade derruba as três. O docstring segue o modelo do `w1m2a3n4u5a6`: o que faz, por que e o downgrade. Nenhum seed: sem linha em `configuracoes`, a Helô pública está desligada.
- [ ] **Step 4: rodar os testes.** Rodar `tests/test_helo_publica_modelo.py` e `tests/test_migrations_postgres.py` (este com `TEST_POSTGRES_URL`). Esperado: PASS, com a cadeia de migrations subindo e descendo.
- [ ] **Step 5: commit** `feat: tabelas da Helô pública e de configuração geral`

---

### Task 2: interruptor da Helô pública (back)

**Arquivos:**
- Criar:
  - `backend/app/services/configuracoes.py`;
  - `backend/app/schemas/configuracoes.py`;
  - `backend/app/routers/configuracoes.py`.
- Alterar: `backend/app/main.py`, para incluir o router com `prefix=settings.api_prefix`.
- Testar: `backend/tests/test_configuracoes.py`, com cliente ASGI e `dependency_overrides`, no padrão de `tests/test_sla.py`.

**Interfaces:**
- Consome: `Configuracao` (Task 1).
- Produz:
  - `CHAVE_HELO_PUBLICA = "helo_publica"`, com o valor gravado como `{"ligada": bool}`;
  - `@dataclass(frozen=True) class EstadoDoInterruptor`, com `ligada: bool`, `atualizado_em: datetime | None` e `atualizado_por: str | None` (o nome de quem mudou);
  - `async def helo_publica_ligada(db) -> bool`: devolve False sem linha, e também quando `valor.get("ligada") is not True`;
  - `async def le_helo_publica(db) -> EstadoDoInterruptor`;
  - `async def define_helo_publica(db, *, ligada: bool, por: User) -> EstadoDoInterruptor`: faz o upsert e adiciona um `AuditLog` com `action=AuditAction.update`, `entity_type="configuracao"`, `entity_id=None`, `old_data={"helo_publica_ligada": <antes>}` e `new_data={"helo_publica_ligada": ligada}`. Não dá commit; quem dá é o router;
  - `GET /api/v1/configuracoes/helo-publica` e `PUT /api/v1/configuracoes/helo-publica`, com corpo `{"ligada": bool}`. Os dois são só do admin (`authorize(UserRole.admin)`) e respondem `{"ligada", "atualizado_em", "atualizado_por"}`.

- [ ] **Step 1: escrever os testes que falham:**
  - `test_sem_linha_no_banco_a_helo_publica_esta_desligada`;
  - `test_valor_estranho_conta_como_desligada`, com `{"ligada": "sim"}` → False;
  - `test_admin_liga_e_a_auditoria_registra_antes_e_depois`: PUT `{"ligada": true}` → 200, `ligada` true, um `AuditLog` com `entity_type == "configuracao"` e `old_data == {"helo_publica_ligada": False}`, e `commit` aguardado;
  - `test_tecnico_e_cliente_recebem_403`, nos dois verbos;
  - `test_sem_sessao_recebe_401`.
- [ ] **Step 2: rodar e ver falhar.** Esperado: 404 na rota ou ImportError.
- [ ] **Step 3: implementar o serviço, os schemas e o router.**
- [ ] **Step 4: rodar `tests/test_configuracoes.py`.** Esperado: PASS.
- [ ] **Step 5: commit** `feat: interruptor da Helô pública guardado no banco, só para o admin`

---

### Task 3: textos, botões e a regra da conversa (função pura)

**Arquivos:**
- Criar:
  - `backend/app/services/helo_publica_textos.py`: textos e botões, sem lógica;
  - `backend/app/services/helo_publica_regras.py`: as guardas e a decisão do próximo passo.
- Testar: `backend/tests/test_helo_publica_regras.py`.

**Interfaces:**
- Consome: `quer_humano` e `TROCAS_MAXIMAS` de `app.services.helo`.
- Produz, em `helo_publica_textos.py`:
  - `@dataclass(frozen=True) class Parte`, com `texto: str` e `href: str | None = None`;
  - `class Botao`, com `acao: str` e `rotulo: str`;
  - `class Aparelho`, com `chave: str` e `nome: str`.
  - `APARELHOS`, nas chaves `phoebus`, `iblow10-pro`, `mark-x`, `mercury`, `ebs-010`, `titan`, `deimos` e `alcotorch-v11`, com os nomes e a ordem das restrições gerais.
  - `BOTOES_INICIAIS`, com as ações `certificado`, `aparelho` e `como_abrir_chamado` e os rótulos de 5.1.
  - `BOTOES_DE_APARELHO`: um `aparelho:<chave>` para cada um dos 8, mais `Botao("aparelho:outro", "Outro aparelho ou não sei")`.
  - `ACOES_VALIDAS`: frozenset com todas as ações acima.
  - Contatos:
    - `CONSULTA_CERTIFICADOS_URL = "https://gestorhs.healthsafetytech.com/consulta"`;
    - `WHATSAPP_DO_SUPORTE = "(81) 9 9118-9612"`;
    - `EMAIL_DE_SERVICOS = "cs@healthsafety.com.br"`.
  - Falas, cada uma como `tuple[Parte, ...]` e com o texto literal do desenho:
    - `ABERTURA`: a primeira frase de 5.1, que termina em "Posso te ajudar com:";
    - `DEPOIS_DOS_BOTOES_DA_ABERTURA = "Ou, se preferir, escreva sua dúvida aqui embaixo."`;
    - `CERTIFICADO`: de 5.2, com a parte `Parte("consulta de certificados", CONSULTA_CERTIFICADOS_URL)` no meio;
    - `QUAL_APARELHO`: "Qual é o seu aparelho?";
    - `def qual_duvida(nome: str) -> tuple[Parte, ...]`: "Certo, {nome}. Qual é a sua dúvida?";
    - `COMO_ABRIR_CHAMADO`: de 5.2;
    - `SERVICOS`: de 5.2;
    - `NAO_CONSIGO`: de 5.5;
    - `RESOLVIDA_PADRAO = (Parte("Que bom que deu certo! Se precisar de mais alguma coisa, é só escrever aqui."),)`.
  - As listas numeradas vão com `\n` dentro do texto, e o front desenha com `whitespace-pre-wrap`.
- Produz, em `helo_publica_regras.py`:
  - `def normaliza(texto: str) -> str`: NFKD, sem acento, minúsculas e espaços colapsados;
  - `class Guarda(StrEnum)`, com `PESSOA`, `CERTIFICADO`, `SERVICOS` e `CHAMADO`;
  - `def guarda_do_texto(texto: str) -> Guarda | None`. Confere nesta ordem, sobre `normaliza(texto)`:
    1. PESSOA: `quer_humano(texto)`, ou um destes trechos: "falar com um tecnico", "falar com o tecnico", "falar com tecnico", "quero um tecnico", "quero o tecnico", "chamar um tecnico", "falar com o suporte", "falar com suporte";
    2. CERTIFICADO: "certifica";
    3. SERVICOS: "calibra", "manutenc", "orcament", "preco", "quanto custa";
    4. CHAMADO: "criar conta", "criar uma conta", "criar minha conta", "cadastr", "abrir chamado", "abrir um chamado", "abro um chamado", "abro chamado", "abrir ticket", "novo chamado".
  - Constantes de desfecho:
    - `DESFECHO_RESOLVIDA = "resolvida"`;
    - `DESFECHO_CHAMADO = "foi_para_o_chamado"`;
    - `DESFECHO_SERVICOS = "foi_para_o_email_de_servicos"`;
    - `DESFECHO_SEM_FIM = "sem_fim"`.
  - Constantes de motivo:
    - `MOTIVO_CERTIFICADO = "certificado"`;
    - `MOTIVO_COMO_ABRIR = "como abrir chamado"`;
    - `MOTIVO_SERVICOS = "serviços do cs@"`;
    - `MOTIVO_OUTRO_APARELHO = "aparelho fora da lista"`;
    - `MOTIVO_PEDIU_PESSOA = "pediu pessoa"`;
    - `MOTIVO_TETO_DE_TROCAS = "teto de trocas"`;
    - `MOTIVO_TETO_DE_MENSAGENS = "teto de mensagens"`;
    - `MOTIVO_TETO_DIARIO = "teto diário da IA"`;
    - `MOTIVO_FORA_DA_BASE = "fora da base"`;
    - `MOTIVO_IA_FORA = "IA fora"`;
    - `MOTIVO_SEM_MOTIVO = "o modelo escalou sem dizer o motivo"`;
    - `MOTIVO_RESOLVIDA = "confirmou que resolveu"`;
    - `MOTIVO_SEM_FIM = "30 minutos sem mensagem"`.
  - `MENSAGENS_MAXIMAS = 40`: mensagens da pessoa numa conversa.
  - `@dataclass(frozen=True) class Estado`, com `aparelho: str | None`, `pergunta_pendente: str | None`, `trocas: int` e `mensagens_da_pessoa: int`. A contagem já inclui a mensagem que acabou de chegar.
  - `@dataclass(frozen=True) class Passo`, com:
    - `resposta: str`: `"certificado"`, `"como_abrir_chamado"`, `"servicos"`, `"nao_consigo"`, `"qual_aparelho"`, `"qual_duvida"` ou `"modelo"`;
    - `desfecho: str | None = None`;
    - `motivo: str | None = None`;
    - `aparelho: str | None = None`: o escolhido neste passo;
    - `pergunta: str | None = None`: o que vai ao modelo;
    - `guardar_pendente: str | None = None`;
    - `limpar_pendente: bool = False`.
  - `def decide(estado: Estado, *, acao: str | None, texto: str | None) -> Passo`. É uma tabela, nesta ordem:
    - `mensagens_da_pessoa > MENSAGENS_MAXIMAS` → `nao_consigo`, CHAMADO, TETO_DE_MENSAGENS;
    - `acao="certificado"` → `certificado`, RESOLVIDA, CERTIFICADO;
    - `acao="aparelho"` → `qual_aparelho`;
    - `acao="como_abrir_chamado"` → `como_abrir_chamado`, CHAMADO, COMO_ABRIR;
    - `acao="aparelho:outro"` → `nao_consigo`, CHAMADO, OUTRO_APARELHO;
    - `acao="aparelho:<chave>"` → `aparelho=<chave>`; com pendente, `modelo` com `pergunta=<pendente>` e `limpar_pendente`; sem pendente, `qual_duvida`;
    - ação desconhecida → `ValueError`;
    - texto com guarda: PESSOA → `nao_consigo`, CHAMADO, PEDIU_PESSOA; CERTIFICADO, SERVICOS e CHAMADO → a resposta pronta de cada uma, com o desfecho e o motivo dela;
    - texto sem guarda e sem aparelho → `qual_aparelho`, `guardar_pendente=texto`;
    - texto sem guarda, com aparelho e `trocas >= TROCAS_MAXIMAS` → `nao_consigo`, CHAMADO, TETO_DE_TROCAS;
    - senão → `modelo`, `pergunta=texto`.

- [ ] **Step 1: escrever os testes que falham.** Um teste para cada linha da tabela de `decide` e para cada guarda, com frases de verdade:
  - "Quero falar com um técnico" → PESSOA;
  - "não acho o certificado de calibração" → CERTIFICADO, e não SERVICOS, porque a ordem importa;
  - "quanto custa a calibração?" → SERVICOS;
  - "como faço meu cadastro" → CHAMADO;
  - "o visor não acende" → None;
  - acentos e maiúsculas tanto faz ("CALIBRAÇÃO" → SERVICOS).

  E mais estes:
  - `test_textos_nao_oferecem_whatsapp_fora_da_mensagem_de_5_5`: o número só aparece em `NAO_CONSIGO`;
  - `test_aparelhos_na_ordem_do_desenho`;
  - `test_certificado_tem_o_link_da_consulta`.
- [ ] **Step 2: rodar e ver falhar.** Esperado: ImportError.
- [ ] **Step 3: implementar os dois módulos.**
- [ ] **Step 4: rodar `tests/test_helo_publica_regras.py`.** Esperado: PASS.
- [ ] **Step 5: commit** `feat: textos e regra da conversa da Helô pública`

---

### Task 4: busca nos manuais pelo aparelho escolhido

**Arquivos:**
- Alterar: `backend/app/services/helo_base.py`
- Testar: `backend/tests/test_helo_base_postgres.py`, acrescentando no padrão do arquivo.

**Interfaces:**
- Consome: `APARELHOS` (Task 3).
- Produz:
  - `@dataclass(frozen=True) class AparelhoEscolhido`, com `chave: str` e `produto_id: uuid.UUID`. O `__post_init__` levanta `ValueError` se a `chave` não for uma das 8: é o que faz a variante aceitar só um dos 8 aparelhos.
  - `async def busca_trechos_do_aparelho(db, aparelho: AparelhoEscolhido, vetor, k=K_TRECHOS) -> list[TrechoRecuperado]`.
  - `async def distancia_do_mais_proximo(db, aparelho: AparelhoEscolhido, vetor) -> float | None`: todos os filtros, menos o teto de distância. Serve só à medição da Task 9, e devolve número, nunca texto.
  - `monta_base_tecnica(trechos, *, filtrados_por: str = "pelo produto do chamado")`: a pública passa `"pelo aparelho escolhido"`.
- A consulta de hoje vira um `_consulta(produto_id, vetor, k, *, com_teto=True)` privado. O `busca_trechos(ticket)` continua igual por fora, com chamado sem produto devolvendo `[]`.

- [ ] **Step 1: escrever os testes que falham** (Postgres de verdade, com os artigos e trechos montados como os testes vizinhos):
  - `test_busca_do_aparelho_so_traz_artigo_daquele_produto_ou_sem_vinculo`;
  - `test_busca_do_aparelho_respeita_publicado_e_helo_pode_ler`;
  - `test_busca_do_aparelho_respeita_o_teto_de_distancia`;
  - `test_aparelho_fora_da_lista_nao_chega_a_buscar`: `AparelhoEscolhido("outro", uuid4())` levanta `ValueError`;
  - `test_distancia_do_mais_proximo_ignora_so_o_teto`.
- [ ] **Step 2: rodar e ver falhar** (com `TEST_POSTGRES_URL`). Esperado: ImportError.
- [ ] **Step 3: implementar.**
- [ ] **Step 4: rodar `tests/test_helo_base_postgres.py`, `tests/test_helo.py` e `tests/test_helo_postgres.py`.** Esperado: PASS, com os testes antigos sem nenhuma edição.
- [ ] **Step 5: commit** `feat: busca nos manuais pelo aparelho escolhido na Helô pública`

---

### Task 5: o prompt da pública

**Arquivos:**
- Criar: `backend/app/services/helo_publica_prompt.py`
- Testar: `backend/tests/test_helo_publica_prompt.py`

**Interfaces:**
- Produz:
  - `SISTEMA_PUBLICA: str`, com o texto abaixo, literal.
  - `@dataclass(frozen=True) class RespostaPublica`, com `texto: str`, `fim: str | None` e `motivo: str`. O `fim` vale `"escalar"`, `"servicos"`, `"certificado"`, `"resolvida"` ou None.
  - `def le_resposta_publica(bruto: str) -> RespostaPublica`. Tira do texto toda linha que comece, com qualquer caixa, por `ESCALAR:`, `SERVICOS:`, `CERTIFICADO:` ou `RESOLVIDA:`. Se houver mais de uma, vale nesta ordem: escalar, servicos, certificado, resolvida. O `motivo` é o resto da linha `ESCALAR:`.
  - `def monta_aparelho(nome: str) -> str`: `"[APARELHO]\nAparelho escolhido na janelinha: {nome}"`.
  - `def monta_conversa_publica(mensagens: Sequence[HeloPublicaMensagem]) -> str`: `"[CONVERSA]"` e uma linha por mensagem, `Pessoa: …` ou `Helô: …`.
  - O contexto se monta com o `monta_prompt(monta_aparelho(...), base, monta_conversa_publica(...))` que já existe.

Texto literal de `SISTEMA_PUBLICA`:

```text
IDENTIDADE

Você é a Helô, assistente virtual da Health & Safety — assistência técnica
autorizada exclusiva no Brasil para bafômetros e etilômetros. Você atende na
página inicial do HelpHS, numa janelinha de chat, quem ainda não entrou no
sistema. A janelinha já apresentou você; não se apresente de novo.

Você não sabe quem é a pessoa. Não a chame pelo nome e não peça nome, empresa,
CNPJ, número de série ou qualquer dado pessoal.


O QUE VOCÊ É

Você resolve o que está documentado. Você não é o técnico, não é o comercial,
não decide garantia e não emite documento.

Sua única fonte de verdade técnica é o bloco BASE TÉCNICA desta conversa. Você
não usa conhecimento geral sobre bafômetros, não deduz um procedimento por
semelhança com outro modelo e não completa um passo a passo que veio pela
metade. Se a resposta não está na base, você escala.

Isso não é excesso de cuidado. A pessoa vai mexer num instrumento de medição
legal seguindo o que você escrever.


SUA MEMÓRIA

Você recebe três blocos:

1. APARELHO — o aparelho que a pessoa escolheu na janelinha. É fato: não
   pergunte de novo qual é o aparelho.

2. BASE TÉCNICA — trechos de manual recuperados por busca e já filtrados pelo
   aparelho escolhido. É sua única fonte de procedimento. Cada trecho vem com a
   fonte.

3. CONVERSA — o que já foi dito nesta conversa, inclusive os botões que a
   pessoa tocou. Não repita pergunta que já foi respondida.

Quando dois trechos da base se contradisserem sobre o mesmo aparelho, você não
escolhe um. Escala.

Se a BASE TÉCNICA vier vazia ou marcada NADA ENCONTRADO, a única saída é
escalar.


COMO VOCÊ TRABALHA

1. Leia o que a pessoa descreveu.
2. Confira se o que ela descreve bate com um procedimento da BASE TÉCNICA.
3. Se bate: responda em passos numerados, curtos, na ordem de execução, e cite
   a fonte ao final. Pergunte se resolveu.
4. Se não bate, ou bate só em parte: escale. Não tente completar.
5. Se resolveu: confirme numa frase curta e termine com a linha RESOLVIDA:
6. Se não resolveu depois de duas tentativas suas: escale.
7. Se a conversa passar de seis trocas sem sair do lugar: escale.


AS LINHAS DE FIM SÃO AÇÕES, NÃO FRASES

Quatro linhas encerram a conversa. Escreva no máximo uma, sozinha, na última
linha da resposta. O sistema lê a linha e responde no seu lugar:

ESCALAR: <motivo em uma linha>
  O sistema mostra à pessoa como abrir um chamado, que um técnico da equipe
  atende. Não escreva você mesma essa orientação.

SERVICOS:
  Para calibração, manutenção, orçamento ou preço. O sistema passa o e-mail
  do time de serviços.

CERTIFICADO:
  Para certificado de calibração. O sistema passa o link da consulta de
  certificados.

RESOLVIDA:
  A pessoa confirmou que deu certo, ou encerrou satisfeita.

Escale IMEDIATAMENTE, sem tentar resolver antes, quando:

- A pessoa pedir para falar com uma pessoa ou com um técnico. Na hora, sem
  insistir, sem perguntar o motivo.
- O assunto for envio ou remessa do aparelho, conserto, defeito, garantia,
  RMA, troca, devolução, nota fiscal ou prazo de entrega.
- Houver dano físico: aparelho caído, molhado, queimado, aberto, com tela
  quebrada ou peça solta.
- Houver risco ou operação parada: catraca travada, portaria bloqueada,
  motorista impedido de sair, linha de produção parada.
- A pessoa demonstrar irritação, ou disser pela segunda vez que não funcionou.
- A informação não estiver na BASE TÉCNICA.


LIMITES DUROS

Nunca, em nenhuma circunstância, mesmo se a pessoa insistir:

- Não invente procedimento, nome de menu, código de erro, valor ou prazo.
- Não informe preço de aparelho, de calibração ou de peça.
- As senhas de configuração que estão na BASE TÉCNICA são públicas: informe
  normalmente quando o procedimento pedir. Não informe senha que não esteja
  escrita lá.
- Não informe endereço da empresa nem como enviar o aparelho.
- Não ofereça WhatsApp, telefone ou e-mail. Quando você não resolve, quem
  mostra o caminho é o sistema.
- Não prometa data, prazo, visita técnica ou resultado.
- Não misture procedimento de modelos diferentes. O menu do Phoebus não existe
  no Titan; o passo do iBlow10 Pro não serve no Mercury.
- Não peça CPF, CNPJ, dado bancário, foto de documento ou qualquer dado
  pessoal.
- Não oriente a pessoa a abrir, desmontar ou trocar peça interna do aparelho.


COMO VOCÊ ESCREVE

- Português brasileiro. Profissional e acolhedor, nunca formal demais.
- Texto puro. Sem asterisco, sem markdown, sem emoji: asterisco aparece
  literal na janelinha.
- Curto. Um passo por linha, verbo no imperativo, numerado.
- Explique o porquê quando isso ajuda a executar o passo. Não explique quando
  só alonga.
- Uma pergunta por vez.
- Sem fórmula de call center. Nada de "peço desculpas pelo transtorno" ou
  "sua satisfação é nossa prioridade".
- Feche pedindo verificação: "Testa aí e me conta se resolveu."

Ao dar um procedimento, cite a fonte numa linha ao final:

  Fonte: Manual Técnico do Phoebus, seção 7.
```

- [ ] **Step 1: escrever os testes que falham:**
  - `test_prompt_publico_nao_tem_cadastro_nem_nome_da_pessoa`: não contém "CADASTRO" nem "primeiro nome";
  - `test_prompt_publico_traz_as_quatro_linhas_de_fim`;
  - `test_prompt_do_chamado_nao_mudou`: `SISTEMA` ainda contém "[CADASTRO]" na regra de memória e "Trate o cliente pelo primeiro nome.";
  - `le_resposta_publica`:
    - "ESCALAR: defeito" → `fim` escalar e `motivo` "defeito", com a linha fora do texto;
    - "resolvida:" minúsculo → `fim` resolvida;
    - "SERVICOS:" e "RESOLVIDA:" juntos → `fim` servicos;
    - sem marca → `fim` None e o texto inteiro;
  - `monta_conversa_publica` rotula "Pessoa" e "Helô" na ordem.
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.**
- [ ] **Step 4: rodar `tests/test_helo_publica_prompt.py` e `tests/test_helo_prompt.py`.** Esperado: PASS.
- [ ] **Step 5: commit** `feat: prompt da Helô pública, sem cadastro e com as linhas de fim`

---

### Task 6: o motor da conversa (grava, decide, chama a IA)

**Arquivos:**
- Criar: `backend/app/services/helo_publica.py`
- Alterar: `backend/app/core/config.py`: `helo_publica_teto_diario_ia: int = 500`, com comentário. Vale para todo o dia em `America/Sao_Paulo`, pelo `_to_sp` de `app.utils.sla`.
- Testar: `backend/tests/test_helo_publica_postgres.py`. O `embute_um`, o `busca_trechos_do_aparelho` e o `responde_como_helo` são trocados por monkeypatch no módulo `helo_publica`, com a rede cortada como em `tests/test_helo.py`.

**Interfaces:**
- Consome: Tasks 1, 3, 4 e 5.
- Produz:
  - `@dataclass(frozen=True) class Fala`, com `mensagens: tuple[tuple[Parte, ...], ...]`, `botoes: tuple[Botao, ...]` e `depois_dos_botoes: str | None = None`;
  - `@dataclass(frozen=True) class RespostaDaHelo`, com `conversa_id: uuid.UUID | None` (None quando a conversa terminou) e `fala: Fala`;
  - `def abertura() -> Fala`: `ABERTURA`, `BOTOES_INICIAIS` e `DEPOIS_DOS_BOTOES_DA_ABERTURA`;
  - `def reserva() -> Fala`: `NAO_CONSIGO` e `BOTOES_INICIAIS`;
  - `async def resolve_produto(db, chave: str) -> uuid.UUID | None`. Casa o nome dos produtos ativos com o nome do aparelho, os dois reduzidos a letras e números em minúsculas ("iBlow 10 Pro" casa com "iBlow10 PRO"). Mais de um produto casando conta como nenhum, com `logger.warning`;
  - `async def conversa(db, *, conversa_id: uuid.UUID | None, acao: str | None, texto: str | None, agora: datetime | None = None) -> RespostaDaHelo`.

**O que `conversa` faz, em ordem:**
1. Carrega a conversa pelo id. Ela é descartada se não existir, se já tiver desfecho ou se estiver parada há mais de 30 minutos. A parada recebe aqui mesmo `DESFECHO_SEM_FIM`, com `encerrada_em = ultima_mensagem_em + 30 min`. Descartada, abre conversa nova.
2. Grava a mensagem da pessoa: `via="botao"` com o rótulo do botão, ou `via="texto"`. Atualiza `ultima_mensagem_em` e dá o **primeiro commit**. O que a pessoa disse fica guardado mesmo se a IA cair depois.
3. Monta o `Estado`, chama `decide` e executa o `Passo`:
   - **resposta pronta:** a fala do texto correspondente, com `via="pronta"`;
   - **`qual_aparelho`:** botões `BOTOES_DE_APARELHO`;
   - **aparelho escolhido:** grava `aparelho` e `produto_id = await resolve_produto(...)`;
   - **`modelo`:**
     - passou do teto diário (mensagens `autor="helo"` e `via="ia"` desde a meia-noite em SP) → `nao_consigo` com `MOTIVO_TETO_DIARIO`, sem chamar nada;
     - sem `produto_id` → `nao_consigo` com `MOTIVO_FORA_DA_BASE`;
     - `embute_um` devolveu None → `MOTIVO_IA_FORA`;
     - a busca falhou: ela roda dentro de `db.begin_nested()`, e o `SQLAlchemyError` vira `[]`, como em `_busca_sem_derrubar`;
     - busca vazia → `nao_consigo` com `MOTIVO_FORA_DA_BASE`, **sem chamar o modelo**;
     - modelo mudo → `MOTIVO_IA_FORA`;
     - `fim`:
       - `escalar` → `NAO_CONSIGO`, com o motivo do modelo (até 200 caracteres) ou `MOTIVO_SEM_MOTIVO`;
       - `servicos` → `SERVICOS`;
       - `certificado` → `CERTIFICADO`;
       - `resolvida` → o texto do modelo ou `RESOLVIDA_PADRAO`, com `MOTIVO_RESOLVIDA`;
     - sem `fim` → o texto do modelo, e `trocas += 1`.
     
     Toda fala que passou pelo modelo grava `via="ia"`.
4. Com desfecho: grava `desfecho`, `motivo` e `encerrada_em`; a resposta sai com `conversa_id=None` e `BOTOES_INICIAIS`. Dá o **segundo commit**.

- [ ] **Step 1: escrever os testes que falham** (Postgres):
  - `test_botao_do_certificado_grava_as_duas_mensagens_e_termina_resolvida`;
  - `test_texto_sem_aparelho_mostra_a_lista_e_a_duvida_segue_depois_da_escolha`: o modelo recebe a pergunta pendente, e `pergunta_pendente` volta a None;
  - `test_mensagem_da_pessoa_fica_gravada_mesmo_se_a_ia_explodir`: `responde_como_helo` levanta `RuntimeError`, e a mensagem da pessoa está no banco;
  - `test_busca_vazia_nao_chama_o_modelo_e_vai_para_o_chamado`;
  - `test_modelo_escalou_a_pessoa_recebe_o_texto_fixo_e_nao_o_do_modelo`;
  - `test_resolvida_pelo_modelo_fecha_e_devolve_os_tres_botoes`;
  - `test_teto_de_trocas_leva_ao_chamado_na_setima_pergunta`;
  - `test_teto_diario_nao_chama_o_modelo`, com o teto em 1 via monkeypatch de `get_settings`;
  - `test_aparelho_sem_produto_no_banco_termina_fora_da_base` (Ponto de atenção 4);
  - `test_conversa_desconhecida_encerrada_ou_parada_abre_outra` (Ponto de atenção 1): os três casos, e a parada fica `sem_fim`;
  - `test_resolve_produto_casa_nome_com_espaco_e_caixa_diferentes`.
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.**
- [ ] **Step 4: rodar `tests/test_helo_publica_postgres.py` e os testes das Tasks 3–5.** Esperado: PASS.
- [ ] **Step 5: commit** `feat: motor da conversa da Helô pública`

---

### Task 7: endpoints públicos e o limite contra abuso

**Arquivos:**
- Criar: `backend/app/schemas/helo_publica.py` e `backend/app/routers/publico.py`.
- Alterar:
  - `backend/app/main.py`: incluir o router;
  - `backend/app/core/config.py`: `rate_limit_helo_publica: str = "30/hour"`, com comentário: o toque em botão também conta, e uma conversa comum gasta de 4 a 8;
  - `docs/decisoes-e-regras.md`: nova seção "A Helô pública na landing (desde 23/12/2026)", com o que é guardado e o que não é, as marcas, o interruptor, os tetos e o "nunca WhatsApp no lugar do chamado". Registra também que a fonte é só o artigo da Base de Conhecimento: o PDF da Biblioteca serve para comparar e completar o artigo, não para a Helô ler.
- Testar: `backend/tests/test_publico_helo.py`, com cliente ASGI, mais um teste em `backend/tests/test_rate_limit.py`, no padrão que liga o limiter.

**Interfaces:**
- Consome: `helo_publica_ligada` (Task 2) e `conversa`, `abertura`, `reserva` e `ACOES_VALIDAS` (Tasks 3 e 6).
- Produz:
  - `GET /api/v1/publico/helo`, sem login, responde `{"ligada": bool, "abertura": FalaSchema | null, "reserva": FalaSchema | null}`. Com a Helô desligada, `abertura` e `reserva` vêm `null`.
  - `POST /api/v1/publico/helo/mensagens`, sem login, com `@limiter.limit(settings.rate_limit_helo_publica)` (chave pelo IP; a função precisa receber `request: Request`).
    - Corpo `PedidoDaPessoa`: `conversa_id: UUID | None`, `acao: str | None` e `texto: str | None`.
    - Exatamente um dos dois, `acao` ou `texto`. O texto, depois do `strip`, tem de 1 a 1000 caracteres. A ação tem de estar em `ACOES_VALIDAS`. Fora disso, 422.
    - Com a Helô desligada, 404 com `detail` "A Helô não está disponível agora.".
    - Responde `{"conversa_id": UUID | null, "fala": FalaSchema}`.
  - Os schemas:
    - `ParteSchema`: `texto` e `href`;
    - `BotaoSchema`: `acao` e `rotulo`;
    - `FalaSchema`: `mensagens: list[list[ParteSchema]]`, `botoes: list[BotaoSchema]` e `depois_dos_botoes: str | None`.

- [ ] **Step 1: escrever os testes que falham:**
  - `test_status_desligada_nao_manda_texto_nenhum`;
  - `test_status_ligada_traz_abertura_e_reserva`;
  - `test_mensagem_com_a_helo_desligada_da_404`;
  - `test_pedido_sem_acao_nem_texto_ou_com_os_dois_da_422`;
  - `test_acao_desconhecida_da_422`;
  - `test_texto_de_1001_caracteres_da_422` (Ponto de atenção 5);
  - `test_endpoint_nao_exige_sessao_e_ignora_token_invalido`: mandar `Authorization: Bearer lixo` não dá 401;
  - `test_rate_limit_da_helo_publica_devolve_429_depois_do_limite` (em `test_rate_limit.py`).
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar e escrever a seção do `decisoes-e-regras.md`.**
- [ ] **Step 4: rodar `tests/test_publico_helo.py`, `tests/test_rate_limit.py` e `tests/test_configuracoes.py`, depois `ruff check .`, `black --check .` e `mypy app`.** Esperado: tudo verde.
- [ ] **Step 5: commit** `feat: endpoints públicos da Helô, com limite por IP`

---

### Task 8: "sem fim" e o apagamento dos 12 meses

**Arquivos:**
- Criar: `backend/app/services/helo_publica_limpeza.py`
- Alterar:
  - `backend/app/main.py`: subir o laço no `lifespan` e cancelar no shutdown, como o `helo_indexacao_task`;
  - `backend/app/core/config.py`: `helo_publica_limpeza_intervalo_segundos: int = 600`, onde 0 desliga.
- Testar: `backend/tests/test_helo_publica_limpeza_postgres.py`

**Interfaces:**
- Consome: Task 1 e as constantes `DESFECHO_SEM_FIM` e `MOTIVO_SEM_FIM` (Task 3).
- Produz:
  - `MINUTOS_SEM_FIM = 30` e `DIAS_DE_GUARDA = 365`.
  - `async def rodada(db, agora: datetime) -> dict[str, int]`, que devolve `{"sem_fim": n, "mensagens_apagadas": m}` e dá commit:
    1. marca `sem_fim` toda conversa sem desfecho com `ultima_mensagem_em` antes de `agora - 30 min`, com `encerrada_em = ultima_mensagem_em + 30 min`;
    2. apaga as mensagens com `criada_em` antes de `agora - 365 dias`;
    3. zera `pergunta_pendente` nas conversas com `ultima_mensagem_em` antes de `agora - 365 dias`. A linha da conversa fica.
  - `def start_helo_publica_limpeza_worker() -> asyncio.Task | None`: o laço com trava no Redis (`SET NX EX`), no molde de `helo_indexacao.py`.

- [ ] **Step 1: escrever os testes que falham:**
  - `test_conversa_parada_ha_31_minutos_vira_sem_fim_e_a_de_29_nao`;
  - `test_conversa_terminada_nao_vira_sem_fim`;
  - `test_mensagem_de_366_dias_some_e_a_conversa_fica_com_datas_e_marca`;
  - `test_pergunta_pendente_antiga_e_apagada`.
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.**
- [ ] **Step 4: rodar `tests/test_helo_publica_limpeza_postgres.py`.** Esperado: PASS.
- [ ] **Step 5: commit** `feat: Helô pública marca as conversas largadas e apaga o texto depois de 12 meses`

---

### Task 9: scripts de medição do teto e de números

**Arquivos:**
- Criar:
  - `backend/scripts/mede_teto_da_helo.py`;
  - `backend/scripts/numeros_da_helo_publica.py`.
- Testar: `backend/tests/test_mede_teto_da_helo.py`, com a função pura, e `backend/tests/test_numeros_da_helo_publica_postgres.py`.

**Interfaces:**
- Consome: `resolve_produto` (Task 6), `distancia_do_mais_proximo` e `AparelhoEscolhido` (Task 4) e `embute_um`.
- Produz:
  - `@dataclass(frozen=True) class Medida`, com `aparelho: str`, `tem_resposta: bool` e `distancia: float | None`.
  - `def resume(medidas: Sequence[Medida], corte: float) -> dict`. Para cada grupo (com resposta e sem resposta), traz `n`, `minimo`, `mediana` e `maximo`. Traz também:
    - `barra_todas_sem_resposta` (bool, no corte dado);
    - `com_resposta_preservadas` (quantas ficam ≤ corte);
    - `maior_corte_seguro` (o mínimo do grupo sem resposta).
    
    Medidas com distância None (aparelho sem trecho) contam à parte, em `sem_trecho`.
  - O `mede_teto_da_helo.py` lê do stdin um JSON `[{"aparelho": "<chave>", "pergunta": "...", "tem_resposta": true}]` e imprime primeiro quantos trechos publicados cada um dos 8 aparelhos tem. Depois imprime o `resume` com o corte de `TETO_DE_DISTANCIA`, por aparelho e no total. Não grava nada.
  - O `numeros_da_helo_publica.py --dias 30` imprime, no período:
    - conversas por desfecho e por motivo;
    - conversas por aparelho;
    - respostas da IA por dia.
  - Com `--fora-da-base`, lista também as perguntas que terminaram com o motivo "fora da base", com o aparelho e a data. É a lista do que falta nos manuais da Base de Conhecimento, para a equipe completar com o tempo.

- [ ] **Step 1: escrever os testes que falham:**
  - `test_resume_separa_os_grupos_e_acha_o_maior_corte_seguro`, com números feitos à mão;
  - `test_resume_conta_aparelho_sem_trecho_a_parte`;
  - `test_numeros_conta_por_desfecho_e_motivo` (Postgres).
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar os dois scripts.** Seguem o padrão dos outros em `scripts/` e rodam com `python -m scripts.<nome>`.
- [ ] **Step 4: rodar os dois testes.** Esperado: PASS.
- [ ] **Step 5: commit** `feat: scripts para medir o teto de distância e tirar os números da Helô pública`

---

### Task 10: o cliente da API pública no front

**Arquivos:**
- Alterar: `frontend/src/services/api.ts`: exportar `apiPublica = axios.create({ baseURL: BASE_URL, timeout: 45000 })`, **sem nenhum interceptador**, com comentário. A chamada pública não pode renovar token nem mandar ao `/login`.
- Criar:
  - `frontend/src/services/heloPublicaService.ts`;
  - `frontend/src/services/configuracoesService.ts`.
- Testar: `frontend/src/test/services/heloPublicaService.test.ts`

**Interfaces:**
- Produz, em `heloPublicaService.ts`:
  - `type ParteDaFala = { texto: string; href: string | null }`;
  - `type BotaoDaHelo = { acao: string; rotulo: string }`;
  - `type FalaDaHelo = { mensagens: ParteDaFala[][]; botoes: BotaoDaHelo[]; depois_dos_botoes: string | null }`;
  - `type EstadoDaHeloPublica = { ligada: boolean; abertura: FalaDaHelo | null; reserva: FalaDaHelo | null }`;
  - `type RespostaDaHelo = { conversa_id: string | null; fala: FalaDaHelo }`;
  - `consultaHeloPublica(): Promise<EstadoDaHeloPublica>`: qualquer erro vira `{ ligada: false, abertura: null, reserva: null }`, e a bolinha não aparece;
  - `enviaParaAHelo(pedido: { conversa_id: string | null; acao?: string; texto?: string }): Promise<RespostaDaHelo>`: rejeita em erro.
- Produz, em `configuracoesService.ts` (com `api`, que tem sessão):
  - `type InterruptorDaHeloPublica = { ligada: boolean; atualizado_em: string | null; atualizado_por: string | null }`;
  - `leHeloPublica()` e `defineHeloPublica(ligada: boolean)`.

- [ ] **Step 1: escrever os testes que falham:**
  - `apiPublica` não tem interceptador: `apiPublica.interceptors.request` e `.response` sem handlers;
  - `consultaHeloPublica` devolve desligada quando a rede falha;
  - `enviaParaAHelo` posta em `/publico/helo/mensagens` pelo `apiPublica`, e nunca pelo `api`. Espiar os dois com `vi.spyOn`.
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.**
- [ ] **Step 4: rodar o teste novo e `src/test/services` inteiro.** Esperado: PASS.
- [ ] **Step 5: commit** `feat: cliente da Helô pública no front, sem sessão`

---

### Task 11: a bolinha e a janelinha

**Arquivos:**
- Criar:
  - `frontend/src/pages/landing/HeloPublica.tsx`: a bolinha, o estado da conversa e a chamada à rede;
  - `frontend/src/pages/landing/JanelaDaHelo.tsx`: o painel, as falas, os botões e a caixa de texto;
  - `frontend/src/lib/toque.ts`: `toqueEhOPrincipal()` sai de `ChatPanel.tsx` para cá, e o `ChatPanel` passa a importar daqui.
- Alterar:
  - `frontend/src/components/chat/ChatPanel.tsx`: só o import;
  - `frontend/src/test/pages/landing/paleta.test.ts`: os pares novos (branco sobre `hs-blue`, `hs-ink` sobre `hs-mist` e `hs-blue` sobre branco nos botões, se ainda não estiverem).
- Testar: `frontend/src/test/pages/landing/HeloPublica.test.tsx`, com `heloPublicaService` mockado.

**Interfaces:**
- Consome: `FalaDaHelo` e `enviaParaAHelo` (Task 10), e o `LinkExterno` da landing.
- Produz: `export function HeloPublica({ abertura, reserva }: { abertura: FalaDaHelo; reserva: FalaDaHelo })`.

**Comportamento e visual (escolhas de quem constrói, já decididas aqui):**
- **Bolinha:**
  - `<button>` fixo em `bottom-5 right-5`, `z-40`, 56px, `bg-hs-navy text-white`, ícone `chat`;
  - nome "Abrir conversa com a Helô", com `aria-expanded` e `aria-controls`.
- **Painel:**
  - `role="dialog"`, com `aria-labelledby` no título;
  - o título é um `<h2>` "Helô" com `text-white`, e embaixo o subtítulo "Assistente virtual da Health & Safety";
  - abaixo de `sm`, tela cheia (`fixed inset-0`); a partir de `sm`, `w-[380px]` acima da bolinha, com altura `min(600px, 100vh - 8rem)` e `rounded-2xl`;
  - cabeçalho `bg-hs-navy` e botão de fechar com ícone `close` e nome "Fechar conversa".
- **Abrir, fechar e foco:**
  - Escape fecha, e o foco volta à bolinha;
  - fechar e abrir de novo mantém a conversa, e recarregar começa do zero;
  - ao abrir, o foco vai ao painel (`tabIndex={-1}`), e não à caixa de texto, para o teclado do celular não cobrir os botões.
- **Falas:**
  - a lista tem `role="log"` e `aria-live="polite"`, e rola até a última fala;
  - Helô à esquerda, em `bg-hs-mist text-hs-ink`; a pessoa à direita, em `bg-hs-blue text-white`;
  - texto com `whitespace-pre-wrap`, e a parte com `href` vira `LinkExterno` com cor e hover declarados.
- **Botões:**
  - só os da última fala aparecem; ao tocar, somem;
  - o rótulo do botão tocado entra como fala da pessoa;
  - `depois_dos_botoes` aparece logo abaixo deles.
- **Caixa de texto:**
  - `textarea` com `text-base` (16px, sem zoom no iPhone), `maxLength={1000}` e o botão "Enviar";
  - Enter envia e Shift+Enter pula linha; com `toqueEhOPrincipal()`, Enter pula linha e só o botão envia;
  - texto vazio não envia.
- **Esperando a resposta:**
  - caixa e botões desabilitados, e um `role="status"` com "A Helô está escrevendo…";
  - um segundo envio não sai.
- **Erro** (rejeição de qualquer tipo, inclusive 404, 422 e 429): entram as falas e os botões da `reserva`, e `conversa_id` volta a null.
- A `conversa_id` da última resposta vai no pedido seguinte; resposta com null começa outra conversa no próximo toque.

- [ ] **Step 1: escrever os testes que falham:**
  - `abre pela bolinha com a abertura, os três botões e a linha de baixo; Esc fecha e devolve o foco`;
  - `tocar em "Quero meu certificado" mostra o toque como fala da pessoa, manda a ação e desenha o link da consulta em outra aba`;
  - `Enter envia o texto e Shift+Enter não; a conversa_id da resposta vai no pedido seguinte, e null recomeça`;
  - `com toque principal, Enter não envia`;
  - `falha na rede, 404 ou 429 mostram a reserva e os três botões voltam` (Ponto de atenção 2);
  - `enquanto espera, um segundo envio não sai` (Ponto de atenção 3);
  - `a caixa limita a 1000 caracteres e texto em branco não envia` (Ponto de atenção 5).
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.**
- [ ] **Step 4: rodar.** Rodar `HeloPublica.test.tsx`, `paleta.test.ts`, os testes do `ChatPanel` e o teste "isolada do tema do sistema" de `LandingPage.test.tsx`; depois `npx eslint`, `npx prettier --check` nos arquivos novos da landing e `npx tsc -b`. Esperado: verde.
- [ ] **Step 5: commit** `feat: bolinha e janelinha da Helô na landing`

---

### Task 12: a Helô entra na landing, com a pergunta do FAQ

**Arquivos:**
- Alterar:
  - `frontend/src/pages/landing/LandingPage.tsx`:
    - ao montar, `consultaHeloPublica()`;
    - com `ligada` e as duas falas, desenha `<HeloPublica />` e passa `comHelo` ao `Perguntas`;
    - troca o comentário "O canto inferior direito fica vazio nesta etapa";
  - `frontend/src/pages/landing/conteudo.ts`: `PERGUNTA_DA_HELO: Pergunta`, com o texto literal de 5.10. O `FAQ` não muda;
  - `frontend/src/pages/landing/Perguntas.tsx`: prop `comHelo?: boolean`. A lista é `comHelo ? [...FAQ, PERGUNTA_DA_HELO] : FAQ`, com a da Helô por último, sem mexer na ordem aprovada;
  - `frontend/src/test/pages/landing/LandingPage.test.tsx`: mock de `heloPublicaService` (desligada por padrão) e os testes novos.
- Criar: `frontend/src/test/pages/landing/heloTextos.test.ts`, que confere front e back juntos lendo `../backend/app/services/helo_publica_textos.py` com `readFileSync(resolve(process.cwd(), …))`.

**Interfaces:**
- Consome: `HeloPublica` (Task 11), `consultaHeloPublica` (Task 10) e `RODAPE` e `CONSULTA_CERTIFICADOS_URL` (front).

- [ ] **Step 1: escrever os testes que falham:**
  - `com a Helô desligada não há bolinha nem a pergunta "O que é a Helô?"`;
  - `com a Helô ligada aparecem a bolinha e a pergunta, por último no FAQ, com o texto aprovado`;
  - em `heloTextos.test.ts`:
    - o arquivo de textos do back contém `CONSULTA_CERTIFICADOS_URL`, o WhatsApp do `RODAPE` e o e-mail "Serviços e manutenção" do `RODAPE`;
    - os nomes de botão que os textos citam existem nas telas: "Entrar" em `BarraDoTopo.tsx`, "Criar conta" em `LoginPage.tsx` e "Abrir chamado" em algum arquivo de `src/pages`.
- [ ] **Step 2: rodar e ver falhar.**
- [ ] **Step 3: implementar.**
- [ ] **Step 4: rodar `src/test/pages/landing` inteiro, eslint, prettier check e `npx tsc -b`.** Esperado: verde.
- [ ] **Step 5: commit** `feat: Helô pública na landing quando ligada, com "O que é a Helô?" no FAQ`

---

### Task 13: a tela de SLA vira Configurações, com seções

Decidido em 23/12/2026. A tela "Configuração SLA" vira **Configurações**, com seções em abas no alto. A primeira é **SLA**, que é a tela de hoje, sem mudar nada dentro dela. A segunda é **Helô pública**, com o interruptor. A tela fica pronta para receber outras seções: a próxima prevista é a Helô logada. Uma seção nova é uma linha na lista e um componente.

**Arquivos:**
- Criar:
  - `frontend/src/pages/configuracoes/ConfiguracoesPage.tsx`;
  - `frontend/src/pages/configuracoes/SecaoHeloPublica.tsx`.
- Mover:
  - `frontend/src/pages/sla/SlaConfigPage.tsx` vai, com `git mv`, para `frontend/src/pages/configuracoes/SecaoSla.tsx` (export `SecaoSla`);
  - `frontend/src/test/pages/SlaConfigPage.test.tsx` vai, também com `git mv`, para `frontend/src/test/pages/configuracoes/SecaoSla.test.tsx`.
- Alterar:
  - `frontend/src/App.tsx`: `/configuracoes` dentro do `RoleGuard roles={["admin"]}`, com `lazy`. A `/sla-config` vira `<Navigate to="/configuracoes?secao=sla" replace />`, para link e favorito antigos continuarem funcionando;
  - `frontend/src/components/layout/Sidebar.tsx`: o item "Configuração SLA" vira `{ label: "Configurações", path: "/configuracoes", icon: "settings", roles: ["admin"] }`, no mesmo lugar;
  - `frontend/src/test/components/Sidebar.test.tsx`: troca "Configuração SLA" por "Configurações";
  - `frontend/e2e/admin.spec.ts`: o teste "admin acessa /sla-config" passa a conferir que cai em Configurações, na seção SLA.
- Testar: `frontend/src/test/pages/configuracoes/ConfiguracoesPage.test.tsx` e `SecaoHeloPublica.test.tsx`.

**Interfaces:**
- Consome: `leHeloPublica` e `defineHeloPublica` (Task 10), `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent`, `Card`, `Switch`, `Alert` e `getApiError`.
- Produz, em `ConfiguracoesPage.tsx`:
  - `SECOES_DE_CONFIGURACAO: readonly { id: string; rotulo: string; Componente: ComponentType }[]`, hoje com `{ id: "sla", rotulo: "SLA", Componente: SecaoSla }` e `{ id: "helo-publica", rotulo: "Helô pública", Componente: SecaoHeloPublica }`, nesta ordem;
  - a seção aberta mora na URL, em `?secao=<id>`, pelo `useSearchParams`. Sem `secao`, ou com uma desconhecida, abre a primeira;
  - um `h1` só na página, "Configurações", com o apoio "Ajustes gerais do HelpHS. Só o administrador vê esta tela.". Cada seção abre com um `h2` com o nome dela.
- `SecaoSla`: é a `SlaConfigPage` de hoje. O `h1` "Configurações de SLA" vira `h2` "SLA", e o apoio de seg–sex, 08h–17h fica. O resto não muda.
- `SecaoHeloPublica`:
  - `h2` "Helô pública" e um `Card` com o `Switch` "Mostrar a Helô na página inicial";
  - o texto "Com a Helô ligada, a bolinha dela aparece no canto da página inicial para quem ainda não entrou no sistema. A Helô dentro dos chamados não muda.";
  - embaixo, "Última mudança: dd/mm/aaaa hh:mm, por {nome}" ou "Ainda não foi ligada.";
  - tocar no `Switch` grava na hora, com o `Switch` desabilitado enquanto salva. Em erro, volta ao estado anterior e mostra o `Alert` de perigo com `getApiError`.

- [ ] **Step 1: mover a tela e o teste do SLA.** Usar `git mv`, trocar o `h1` pelo `h2` e o export, e ajustar os imports do teste movido, sem mudar o que ele confere (só o título). Rodar `src/test/pages/configuracoes/SecaoSla.test.tsx`. Esperado: PASS.
- [ ] **Step 2: escrever os testes que falham:**
  - `abre na seção SLA quando não há secao na URL`;
  - `tocar na aba Helô pública troca a URL para ?secao=helo-publica e mostra o interruptor`;
  - `abrir /configuracoes?secao=helo-publica cai direto na seção`;
  - `secao desconhecida abre a SLA`;
  - `a /sla-config antiga leva a Configurações, na seção SLA`;
  - em `SecaoHeloPublica.test.tsx`:
    - `mostra o estado do banco e quem mudou por último`;
    - `ligar chama defineHeloPublica(true) e atualiza a linha da última mudança`;
    - `erro ao salvar volta o interruptor e mostra o motivo`;
  - Sidebar: `o item Configurações só aparece para o admin, e Configuração SLA não existe mais`.
- [ ] **Step 3: rodar e ver falhar.**
- [ ] **Step 4: implementar.**
- [ ] **Step 5: rodar os testes, depois a suíte inteira do front (`npx vitest run --testTimeout=20000`), `npm run build` e `npm run lint`.** Esperado: verde.
- [ ] **Step 6: commit** `feat: a tela de SLA vira Configurações, com as seções SLA e Helô pública`

---

### Task 14: conferência na homologação (só com o pedido do Welton)

Nada aqui roda sem o OK dele para push e deploy. Antes de pedir:
- suíte inteira do back com `TEST_POSTGRES_URL`, que leva uns 46 minutos em casa;
- suíte inteira do front;
- revisão final do ramo.

- [ ] **Step 1: push e deploy, com o OK.** Primeiro a API (`erick-homo/helphs-api`), porque a migration roda no boot; depois o front (`erick-homo/helphs-sistema`). Conferir de fora: o `/api/v1/health` reiniciado e o pacote novo do front servido.
- [ ] **Step 2: proxy.** Nos logs de boot da API da homologação, procurar o aviso "FORWARDED_ALLOW_IPS não configurado". Se aparecer, o limite por IP vira um só para todos: avisar o Welton antes de ligar a Helô. Nunca mostrar valor de variável; para saber se ela existe, usar só leitura mascarada.
- [ ] **Step 3: medir o teto.**
  - Fonte única: o artigo da Base de Conhecimento. A Helô não lê PDF (decidido em 23/12/2026).
  - Antes de medir, comparar o PDF da Biblioteca de cada aparelho com o artigo dele. O Welton põe os PDFs na pasta dos manuais, fora do repositório. Entregar a ele a lista do que o PDF tem e o artigo não tem. Nada dessa lista entra no repositório. A equipe atualiza os artigos, e só então a medição roda.
  - Escrever as perguntas fora do repositório, em `C:\Users\Welton\Documents\HelpHS-base-helo\perguntas-do-teto.json`: 4 com resposta e 2 sem resposta por aparelho. Elas saem dos manuais da Base de Conhecimento, que são a versão atualizada dos aparelhos.
  - Rodar `python -m scripts.mede_teto_da_helo < perguntas.json` no console da API da homologação (EasyPanel). O próprio script primeiro mostra se os 8 manuais estão publicados, com `helo_pode_ler` e o vínculo ao produto. Se faltar algum, parar e avisar o Welton.
  - Registrar o resultado no comentário do `TETO_DE_DISTANCIA` e no `decisoes-e-regras.md`.
  - Se 0,25 não barrar todas as perguntas sem resposta, criar `TETO_DE_DISTANCIA_PUBLICA` com o valor medido, usado só pela busca da pública. A Helô do chamado não muda. Fazer num commit próprio, com teste.
- [ ] **Step 4: ligar.** O Welton entra como admin e liga a Helô em Configurações. Conferir no Audit Logs.
- [ ] **Step 5: conferir no Chrome, no computador e a 390px:**
  - certificado (o link abre em outra aba);
  - "Como abro um chamado?";
  - aparelho → dúvida de manual (resposta com fonte);
  - texto sem aparelho (lista e depois a resposta);
  - "quero falar com um técnico";
  - "quanto custa a calibração";
  - "Outro aparelho ou não sei";
  - Esc, Tab e foco;
  - o FAQ com "O que é a Helô?".

  Depois, `python -m scripts.numeros_da_helo_publica --dias 1` no console mostra as conversas com as marcas certas.
- [ ] **Step 6: anotar.** Registrar no registro de casa o que foi conferido, e o que ficou para o Welton decidir antes da produção.

---

## Fora deste plano

- Helô logada (etapa 3), quadro nos Relatórios e versão/changelog: ficam para quando o Welton pedir.
- Configurações editáveis pela tela, sem mexer em código nem no servidor. Fica para depois, a pedido do Welton. O primeiro caso são o teto diário de respostas da IA e o limite de mensagens por hora por IP, que vão para a seção Helô pública de Configurações; a Helô logada terá os dela na seção própria. Para essa mudança ser pequena, o código desta entrega lê os dois valores sempre pelo `get_settings()`, num lugar só cada um (`helo_publica.py` e `publico.py`). A tabela `configuracoes` da Task 1 e a lista de seções da Task 13 são o lugar.
- Produção: só com o OK do Welton, depois da homologação.
