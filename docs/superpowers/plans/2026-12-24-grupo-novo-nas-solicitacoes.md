# Grupo novo nas Solicitações de vínculo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Em Grupos › Solicitações, quando a empresa do cliente não tem grupo, a equipe cria o grupo ali mesmo (nome sugerido e editável), e grupo, empresa e vínculo saem num clique só. A empresa leva a razão social da Receita, nome de grupo repetido é barrado, e a tela aponta a possível filial pela raiz do CNPJ, sem vincular nada sozinha.

**Architecture:** O backend ganha `POST /api/v1/groups/from-suggestion`, que cria grupo, empresa e vínculos numa transação e recusa nome de grupo repetido. Ele reaproveita a lógica do `from-suggestion` de hoje, extraída em funções comuns. A sugestão (`GET /companies/suggestions`) passa a trazer `same_root_companies`. No front, o `SolicitacoesModal` consulta `GET /auth/cnpj/{cnpj}` uma vez por solicitação. Com a mesma resposta ele dá o nome da empresa (razão social) e sugere o do grupo (fantasia). O erro "sem grupo" vira uma pergunta e um formulário enxuto (Nome e Descrição).

**Tech Stack:** FastAPI, SQLAlchemy async, pytest (SQLite em `tests/test_groups.py`); React 19, TS, Vitest e Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-24-grupo-novo-nas-solicitacoes-design.md`

## Global Constraints

- Nada é criado nem vinculado sem o clique final da pessoa.
- Formulário do grupo novo: só **Nome** e **Descrição**.
- 409 no endpoint novo não deixa grupo, empresa nem vínculo gravados.
- Nome de grupo repetido (sem diferença de maiúsculas e minúsculas e sem os espaços das pontas) é recusado nas Solicitações, no "Novo grupo" (+) e no renomear do "Editar". Os repetidos antigos ficam como estão.
- Nome da empresa criada pelas Solicitações: razão social da Receita, ou o nome do cliente como reserva. É decidido no front e enviado em `name`.
- Permissão: admin e técnico (`_AdminDep`), igual ao `from-suggestion`.
- Sem migration: nenhuma coluna nova.
- Repositório público: só dados fictícios em testes e documentos (CNPJs `11222333000181` matriz e `11222333000262` filial).
- Textos da tela (exatos):
  - nome da empresa: `A empresa será criada como "<nome>".`, depois `Nome: razão social na Receita.` ou `Nome: informado pelo cliente.`; enquanto consulta, `Consultando o CNPJ na Receita...`;
  - pergunta: título `Esta empresa ainda não tem grupo.`, texto `Quer criar um grupo novo para ela?`, botões `Escolher na lista` e `Criar grupo novo`;
  - formulário: título `Grupo novo`, campos `Nome do grupo` e `Descrição`, botões `Voltar` e `Criar grupo e vincular`;
  - ajuda do nome do grupo: `Sugestão: nome fantasia na Receita.`, `Sugestão: razão social na Receita.` ou `Sugestão: nome informado pelo cliente.`;
  - informação: `A empresa "<nome da empresa>" será criada neste grupo.`;
  - nome repetido (front e `detail` do 409): `Já existe um grupo chamado "<nome existente>". Volte e escolha-o na lista.`;
  - erros: `Dê um nome ao grupo.` e `O nome do grupo pode ter até 255 caracteres.`;
  - sucesso: `Grupo "<grupo>" criado, com a empresa "<empresa>" e <n> cliente(s) vinculado(s).`;
  - filial na lista: `Parece filial de <empresa> (grupo <grupo>)`;
  - filial no detalhe: título `Parece filial de "<empresa>", do grupo <grupo>.`, texto `Mesma raiz de CNPJ. O grupo dela já vem escolhido. Nada é vinculado até você clicar em "Criar empresa e vincular". Troque o grupo se não for.`
- Commits: `tipo: descrição em português`, sem escopo, terminando com a linha `Co-Authored-By` do projeto. O operador deu o OK em 24/12/2026 para commitar cada tarefa deste plano, subir na main e implantar na homologação. Produção só com novo OK.
- Front: validar com `./node_modules/.bin/tsc -b` e `npm run build` (o `tsc --noEmit` não checa nada). Vitest roda com o drive em maiúscula.

## Review Focus

1. A pessoa clica antes de a Receita responder: o botão espera, e o nome enviado nunca depende da pressa (Task 4, `o botão espera a Receita responder`).
2. Consulta de CNPJ com 429, 404 ou erro de rede: nenhum erro na tela e o nome do cliente fica (Task 4, `sem razão social ou com a consulta falhando...`).
3. Cliente vinculado por outra pessoa entre a tela e o clique: 409 e nenhum grupo órfão (Task 2, `..._nao_grava_nem_o_grupo`).
4. Nome repetido com outra caixa e espaços, com a lista do front desatualizada: o back barra mesmo assim (Task 2, `..._nome_repetido_sem_diferenca_de_caixa`).
5. Clique duplo em "Criar grupo e vincular": um pedido só (Task 5, `clique duplo cria um grupo so`).

---

### Task 1: Filial pela raiz do CNPJ nas sugestões (backend)

**Files:**
- Modify: `backend/app/schemas/groups.py` (`CompanySuggestion`)
- Modify: `backend/app/routers/groups.py` (`get_company_suggestions`, ~linhas 1014-1095)
- Test: `backend/tests/test_groups.py` (seção das sugestões)

**Interfaces:**
- Produces: `CompanySuggestion.same_root_companies: list[EmpresaJaCadastrada] = []`. Contém as empresas com os mesmos 8 primeiros dígitos (comparando só os dígitos), CNPJ diferente do declarado e fora de `existing_companies`, ordenadas por `Company.name`.

- [ ] **Step 1: Escrever os testes que falham** (em `tests/test_groups.py`, usando `_grupo`, `_empresa`, `_cliente` e `cliente_http`):

```python
async def _sugestoes(cliente_http):
    resp = await cliente_http.get("/api/v1/companies/suggestions")
    assert resp.status_code == 200
    return resp.json()

@pytest.mark.asyncio
async def test_sugestao_aponta_empresa_de_mesma_raiz_como_possivel_filial(db, cliente_http):
    g = await _grupo(db, "Padarias")
    matriz = await _empresa(db, g, name="Padaria Nova Matriz", cnpj="11222333000181")
    u = await _cliente(db, company_name="Padaria Nova Filial", cnpj="11222333000262")
    [s] = await _sugestoes(cliente_http)
    assert s["existing_companies"] == []
    assert s["same_root_companies"] == [
        {"id": str(matriz.id), "name": "Padaria Nova Matriz",
         "group_id": str(g.id), "group_name": "Padarias"}
    ]
    await db.refresh(u)
    assert u.company_id is None, "sugerir não vincula"

@pytest.mark.asyncio
async def test_mesma_raiz_compara_so_os_digitos_do_cnpj_antigo_com_mascara(db, cliente_http):
    g = await _grupo(db, "Padarias")
    await _empresa(db, g, name="Padaria Nova Matriz", cnpj="11.222.333/0001-81")
    await _cliente(db, company_name="Padaria Nova Filial", cnpj="11222333000262")
    [s] = await _sugestoes(cliente_http)
    assert [e["name"] for e in s["same_root_companies"]] == ["Padaria Nova Matriz"]

@pytest.mark.asyncio
async def test_mesmo_cnpj_fica_em_existentes_e_nao_repete_como_filial(db, cliente_http):
    g = await _grupo(db, "Padarias")
    await _empresa(db, g, name="Padaria Nova", cnpj="11222333000181")
    await _cliente(db, company_name="Padaria Nova", cnpj="11222333000181")
    [s] = await _sugestoes(cliente_http)
    assert [e["name"] for e in s["existing_companies"]] == ["Padaria Nova"]
    assert s["same_root_companies"] == []

@pytest.mark.asyncio
async def test_raiz_diferente_nao_e_filial(db, cliente_http):
    g = await _grupo(db, "Outros")
    await _empresa(db, g, name="Outra", cnpj="99888777000100")
    await _cliente(db, company_name="Padaria Nova Filial", cnpj="11222333000262")
    [s] = await _sugestoes(cliente_http)
    assert s["same_root_companies"] == []

@pytest.mark.asyncio
async def test_sugestao_sem_cnpj_nao_procura_filial(db, cliente_http):
    g = await _grupo(db, "Padarias")
    await _empresa(db, g, name="Padaria Nova Matriz", cnpj="11222333000181")
    await _cliente(db, company_name="Padaria sem CNPJ")
    [s] = await _sugestoes(cliente_http)
    assert s["same_root_companies"] == []
```

- [ ] **Step 2: Rodar e ver falhar**

Run (de `backend/`): `.venv/Scripts/python -m pytest tests/test_groups.py -k "raiz or filial" -q --no-cov -p no:warnings`
Expected: FAIL com `KeyError: 'same_root_companies'`.

- [ ] **Step 3: Implementar.** Adicione o campo ao schema, com docstring dizendo que é só uma sugestão de grupo e nunca um vínculo. Em `get_company_suggestions`, depois do bloco de `existing_companies`:
  - calcule `raizes = {d[:8] for d in (re.sub(r"\D", "", s.cnpj) for s in sugestões com cnpj) if len(d) == 14}`;
  - faça uma consulta só: `select(Company.id, Company.name, Company.cnpj, Group.id, Group.name).join(Group, ...).where(func.substr(_so_digitos(Company.cnpj), 1, 8).in_(raizes)).order_by(Company.name)`;
  - distribua em Python, por sugestão, tirando quem tem os mesmos 14 dígitos do declarado e quem já está em `existing_companies`.

  `_so_digitos` é portátil para SQLite e PostgreSQL, sem `regexp_replace`. O CNPJ das empresas antigas fica como está: a comparação por dígitos é o que serve para elas e para as próximas.

```python
def _so_digitos(coluna: ColumnElement[str]) -> ColumnElement[str]:
    """Só os dígitos de um CNPJ gravado com ou sem máscara (`.`, `/`, `-`, espaço)."""
    for sinal in (".", "/", "-", " "):
        coluna = func.replace(coluna, sinal, "")
    return coluna
```

- [ ] **Step 4: Rodar e ver passar, junto com o resto do arquivo**

Run: `.venv/Scripts/python -m pytest tests/test_groups.py -q --no-cov -p no:warnings`
Expected: todos passam.

- [ ] **Step 5: Lint e commit (OK do operador de 24/12/2026)**

Run: `.venv/Scripts/black app/routers/groups.py app/schemas/groups.py tests/test_groups.py && .venv/Scripts/ruff check app tests && .venv/Scripts/mypy app`
Commit: `feat: solicitações de vínculo apontam a possível filial pela raiz do CNPJ`

### Task 2: `POST /groups/from-suggestion` — grupo, empresa e vínculo numa transação (backend)

**Files:**
- Modify: `backend/app/schemas/groups.py`
- Modify: `backend/app/routers/groups.py` (extrair do `create_company_from_suggestion`, ~linhas 1124-1258, e criar a rota nova logo depois)
- Test: `backend/tests/test_groups.py`

**Interfaces:**
- Consumes: `_trava_ator`, `_trava_clientes`, `_audita_vinculo`, `_propaga_empresa_aos_aparelhos`, `_company_to_response`, `_group_to_response` (já existem).
- Produces:
  - `class GroupFromSuggestionCreate(CreateCompanyFromSuggestion)` com `group_name: str = Field(..., min_length=1, max_length=255)` e `group_description: str | None = None`. O `AppBaseModel` já tira os espaços das pontas, então só espaços dá 422.
  - `class GroupFromSuggestionResponse(CompanyFromSuggestionResponse)` com `group: GroupResponse`.
  - Rota `POST /api/v1/groups/from-suggestion` → `201 GroupFromSuggestionResponse`.
  - Helpers internos:
    - `async def _confere_clientes_da_sugestao(db, ator, client_ids: list[uuid.UUID], grupo_para_log: uuid.UUID | None) -> list[User]`: trava e devolve os clientes, com os mesmos dois 409 e o mesmo `logger.warning` de hoje.
    - `async def _cria_empresa_e_vincula(db, ator, group_id: uuid.UUID, body: CreateCompanyFromSuggestion, alvos: list[User], empresa: Company | None) -> tuple[Company, bool]`: cria a empresa se `None`, com a auditoria de hoje, vincula, audita e propaga aos aparelhos. **Não comita.**
    - `async def _grupo_com_o_mesmo_nome(db, nome: str) -> Group | None`: compara `nome.strip().casefold()` com o de cada grupo, em Python. A tabela de grupos é pequena, e o `lower()` do SQLite não dobra acento.

- [ ] **Step 1: Escrever os testes que falham** (reusando `_sugestao_body` e `_auditorias`):

```python
@pytest.mark.asyncio
async def test_grupo_da_sugestao_cria_grupo_empresa_e_vinculo_de_uma_vez(db, cliente_http):
    u1 = await _cliente(db, name="Um", company_name="Acme", cnpj=CNPJ_DIGITOS)
    u2 = await _cliente(db, name="Dois", company_name="Acme", cnpj=CNPJ_DIGITOS)
    resp = await cliente_http.post(
        "/api/v1/groups/from-suggestion",
        json=await _sugestao_body(
            [u1, u2], name="ACME COMERCIO LTDA", group_name="  Acme  ", group_description="Rede"
        ),
    )
    assert resp.status_code == 201
    corpo = resp.json()
    assert corpo["group"]["name"] == "Acme"
    assert corpo["group"]["description"] == "Rede"
    assert corpo["group"]["company_count"] == 1
    assert corpo["company"]["name"] == "ACME COMERCIO LTDA"
    assert corpo["company"]["group_id"] == corpo["group"]["id"]
    assert corpo["company_created"] is True
    for u in (u1, u2):
        await db.refresh(u)
        assert str(u.company_id) == corpo["company"]["id"]
    tipos = [(r.entity_type, r.action) for r in await _auditorias(db)]
    assert tipos.count(("group", AuditAction.create)) == 1
    assert tipos.count(("company", AuditAction.create)) == 1
    assert tipos.count(("user", AuditAction.assign)) == 2

@pytest.mark.asyncio
async def test_grupo_da_sugestao_com_cliente_ja_vinculado_nao_grava_nem_o_grupo(db, cliente_http):
    g = await _grupo(db, "Outro")
    outra = await _empresa(db, g, name="Outra")
    u = await _cliente(db, company_name="Acme", cnpj=CNPJ_DIGITOS, company_id=outra.id)
    resp = await cliente_http.post(
        "/api/v1/groups/from-suggestion", json=await _sugestao_body([u], group_name="Acme")
    )
    assert resp.status_code == 409
    nomes = (await db.execute(select(Group.name))).scalars().all()
    assert "Acme" not in nomes
    assert (await db.execute(select(func.count()).select_from(Company))).scalar_one() == 1

@pytest.mark.asyncio
async def test_grupo_da_sugestao_recusa_nome_repetido_sem_diferenca_de_caixa(db, cliente_http):
    await _grupo(db, "Padarias")
    u = await _cliente(db, company_name="Acme", cnpj=CNPJ_DIGITOS)
    resp = await cliente_http.post(
        "/api/v1/groups/from-suggestion", json=await _sugestao_body([u], group_name="  PADARIAS ")
    )
    assert resp.status_code == 409
    assert resp.json()["detail"] == (
        'Já existe um grupo chamado "Padarias". Volte e escolha-o na lista.'
    )
    assert (await db.execute(select(func.count()).select_from(Group))).scalar_one() == 1
    assert (await db.execute(select(func.count()).select_from(Company))).scalar_one() == 0
    await db.refresh(u)
    assert u.company_id is None

@pytest.mark.asyncio
async def test_grupo_da_sugestao_recusa_nome_em_branco(db, cliente_http):
    u = await _cliente(db, company_name="Acme", cnpj=CNPJ_DIGITOS)
    resp = await cliente_http.post(
        "/api/v1/groups/from-suggestion", json=await _sugestao_body([u], group_name="   ")
    )
    assert resp.status_code == 422
    assert (await db.execute(select(func.count()).select_from(Group))).scalar_one() == 0
```

  Acrescente o técnico ao `test_tecnico_tambem_ve_e_vincula_as_solicitacoes` (ou num teste irmão com o mesmo override): `POST /api/v1/groups/from-suggestion` dá 201. Um cliente (`UserRole.client`) dá 403.

- [ ] **Step 2: Rodar e ver falhar**

Run: `.venv/Scripts/python -m pytest tests/test_groups.py -k "grupo_da_sugestao or tecnico" -q --no-cov -p no:warnings`
Expected: FAIL com 404 ou 405 na rota nova.

- [ ] **Step 3: Implementar.**
  1. Extraia `_confere_clientes_da_sugestao` e `_cria_empresa_e_vincula` do `create_company_from_suggestion`. Ele continua com a ordem de travas atual (ator → grupo → empresa reaproveitada → clientes), comita e monta a resposta como hoje.
  2. Em `create_group_from_suggestion`, siga esta ordem:
     - `_trava_ator`;
     - `_grupo_com_o_mesmo_nome`, que dá 409 com o `detail` do spec usando o nome **do grupo existente**;
     - `_confere_clientes_da_sugestao(..., grupo_para_log=None)`.
  3. **Só depois** disso: `Group(name=body.group_name, description=body.group_description)`, `flush`, e o `AuditLog(action=create, entity_type="group", entity_id=grupo.id, new_data={"name": grupo.name})`.
  4. Chame `_cria_empresa_e_vincula(..., empresa=None)`, faça `commit`, e responda com `group=await _group_to_response(db, grupo)`.
  5. A docstring da rota explica três coisas: é uma rota só porque duas chamadas deixariam grupo vazio num 409; o nome repetido é barrado aqui, no + e no renomear (decidido em 24/12/2026); e dois cliques simultâneos com o mesmo nome ainda passam, porque não há índice único.

- [ ] **Step 4: Rodar o arquivo inteiro**

Run: `.venv/Scripts/python -m pytest tests/test_groups.py -q --no-cov -p no:warnings`
Expected: todos passam, inclusive os do `from-suggestion` de hoje, que guardam a extração. (A Task 6 reaproveita `_grupo_com_o_mesmo_nome`.)

- [ ] **Step 5: Lint e commit (OK do operador de 24/12/2026)**

Run: o mesmo trio da Task 1.
Commit: `feat: criar grupo, empresa e vínculo de uma vez pela solicitação`

### Task 3: Aviso de possível filial na tela, sem vincular sozinho (front)

**Files:**
- Modify: `frontend/src/services/groupService.ts` (`CompanySuggestion`)
- Modify: `frontend/src/pages/groups/SolicitacoesModal.tsx`
- Test: `frontend/src/test/pages/SolicitacoesModal.test.tsx`, `frontend/src/test/services/groupService.test.ts` (só o fixture)

**Interfaces:**
- Consumes: `same_root_companies` da Task 1.
- Produces: `CompanySuggestion.same_root_companies: EmpresaJaCadastrada[]` (obrigatório, porque o backend sempre manda).

- [ ] **Step 1: Teste que falha.** Acrescente `same_root_companies: []` aos fixtures existentes (`COM_EMPRESA`, `SEM_EMPRESA`, `sugestao`) e crie:

```tsx
const FILIAL: CompanySuggestion = {
  ...SEM_EMPRESA,
  company_name: "Padaria Nova Filial",
  cnpj: "11222333000262",
  same_root_companies: [
    { id: "e-matriz", name: "Padaria Nova Matriz", group_id: "g-novo", group_name: "Clientes novos" },
  ],
};

it("filial: avisa, já deixa o grupo dela escolhido e só vincula no clique", async () => {
  vi.mocked(getCompanySuggestions).mockResolvedValue([FILIAL]);
  vi.mocked(createCompanyFromSuggestion).mockResolvedValue({ ...RESULTADO, company_created: true });
  montar();
  expect(
    await screen.findByText("Parece filial de Padaria Nova Matriz (grupo Clientes novos)"),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Cadastrar e vincular" }));
  expect(screen.getByText('Parece filial de "Padaria Nova Matriz", do grupo Clientes novos.')).toBeTruthy();
  expect(screen.getByRole("button", { name: /Grupo da empresa nova/ }).textContent).toContain("Clientes novos");
  expect(createCompanyFromSuggestion).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Criar empresa e vincular" }));
  await waitFor(() => expect(createCompanyFromSuggestion).toHaveBeenCalledTimes(1));
  expect(vi.mocked(createCompanyFromSuggestion).mock.calls[0].slice(0, 3)).toEqual([
    "g-novo", FILIAL, ["c2"],
  ]);
});
```

  O 4º argumento (nome da empresa) chega na Task 4, por isso a asserção olha só os três primeiros.

- [ ] **Step 2: Rodar e ver falhar**

Run (de `frontend/`, com o drive em maiúscula: `C:/...`, não `c:/...`): `npx vitest run src/test/pages/SolicitacoesModal.test.tsx --testTimeout=20000`
Expected: FAIL, porque o texto de filial não aparece.

- [ ] **Step 3: Implementar.**
  - Lista: sem `existing_companies` e com `same_root_companies[0]`, a linha mostra o texto de filial.
  - Detalhe: o `useState` do grupo nasce com `existentes.length === 0 ? solicitacao.same_root_companies[0]?.group_id ?? null : null`, e aparece o `Alert variant="info"` de filial abaixo do aviso "Nenhuma empresa cadastrada".
  - Nenhuma chamada de gravação sai fora do `confirmar`.

- [ ] **Step 4: Rodar os dois arquivos e o typecheck**

Run: `npx vitest run src/test/pages/SolicitacoesModal.test.tsx src/test/services/groupService.test.ts --testTimeout=20000 && timeout 300 ./node_modules/.bin/tsc -b < /dev/null`
Expected: tudo passa e o `tsc` sai sem erro.

- [ ] **Step 5: Prettier e commit (OK do operador de 24/12/2026)**

Run: `npx prettier --write` nos arquivos tocados.
Commit: `feat: solicitação aponta a possível filial e já escolhe o grupo dela`

### Task 4: Empresa nova com a razão social da Receita (front)

**Files:**
- Modify: `frontend/src/services/groupService.ts`
- Modify: `frontend/src/pages/groups/SolicitacoesModal.tsx`
- Test: `frontend/src/test/services/groupService.test.ts`, `frontend/src/test/pages/SolicitacoesModal.test.tsx`

**Interfaces:**
- Consumes: `lookupCnpj(cnpj: string): Promise<CnpjInfo>` de `services/equipmentService.ts` (`company_name`, `trade_name`).
- Produces:
  - `createCompanyFromSuggestion(groupId, suggestion, clientIds, companyName?: string)`: o corpo leva `name: companyName ?? suggestion.company_name`.
  - Helper privado `corpoDaEmpresa(suggestion: CompanySuggestion, companyName: string)` com os campos de empresa, reaproveitado na Task 5.
  - No `SolicitacoesModal`:
    - `type Receita = { estado: "sem-cnpj" | "consultando" | "pronta" | "falhou"; razaoSocial: string; fantasia: string }`;
    - `useReceita(cnpj: string | null, ligado: boolean): Receita`, que consulta uma vez quando `ligado && cnpj` e ignora a resposta depois de desmontar;
    - `nomeDaEmpresa(receita: Receita, s: CompanySuggestion): { nome: string; origem: "receita" | "cliente" }`.

- [ ] **Step 1: Testes que falham.**

  No `groupService.test.ts`: `createCompanyFromSuggestion("g1", sugestao, ["u1"], "ACME COMERCIO LTDA")` manda `name: "ACME COMERCIO LTDA"`. Os testes atuais, sem o 4º argumento, continuam mandando `"Acme"`.

  No `SolicitacoesModal.test.tsx`:
  - `vi.mock("../../services/equipmentService", () => ({ lookupCnpj: vi.fn() }))`, com padrão no `beforeEach`: `vi.mocked(lookupCnpj).mockRejectedValue(new Error("sem rede"))`;
  - os `toHaveBeenCalledWith` de `createCompanyFromSuggestion` que já existem ganham o 4º argumento: o `company_name` do próprio fixture (`SEM_EMPRESA.company_name`, ou `COM_EMPRESA.company_name` no "cadastrar como nova"), porque a consulta padrão falha;
  - crie `esperaReceita()`, que espera "Criar empresa e vincular" deixar de estar `disabled`. Use-o nos testes que clicam nele logo depois de abrir, inclusive o de filial da Task 3;
  - `RECEITA = { cnpj: "11222333000181", company_name: "PADARIA NOVA COMERCIO DE PAES LTDA", trade_name: "PADARIA NOVA", city: "Recife", state: "PE" }`.

  Os testes:
  - `empresa nova sai com a razão social da Receita`: `lookupCnpj` resolve `RECEITA`. Aparecem `A empresa será criada como "PADARIA NOVA COMERCIO DE PAES LTDA".` e `Nome: razão social na Receita.`. Escolha "Clientes novos", clique, e espere `("g-novo", SEM_EMPRESA, ["c2"], "PADARIA NOVA COMERCIO DE PAES LTDA")`. O `lookupCnpj` é chamado uma vez, com `"11222333000181"`;
  - `sem razão social ou com a consulta falhando, a empresa sai com o nome do cliente`, em dois casos: rejeitada, e resolvida com `company_name: "  "`. Aparece `Nome: informado pelo cliente.`, não aparece `Alert` de erro, e o 4º argumento é `"Padaria Nova"`;
  - `o botão espera a Receita responder`: com uma promessa resolvida depois pelo teste, "Criar empresa e vincular" está `disabled` e aparece `Consultando o CNPJ na Receita...`. Depois de resolver, o botão fica habilitado;
  - `com empresa existente, só consulta a Receita ao escolher cadastrar como nova`: em COM_EMPRESA, abrir não chama `lookupCnpj`. Escolher "Cadastrar como empresa nova" chama uma vez;
  - `sem CNPJ não consulta a Receita`: `{ ...SEM_EMPRESA, cnpj: null }` não chama `lookupCnpj`, e o botão fica habilitado.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/test/pages/SolicitacoesModal.test.tsx src/test/services/groupService.test.ts --testTimeout=20000`
Expected: FAIL, porque o texto `A empresa será criada como` não existe e o 4º argumento não é enviado.

- [ ] **Step 3: Implementar.**
  - `useReceita` liga com `criandoNova`.
  - `nomeDaEmpresa` usa `razaoSocial.trim()` quando não for vazio; senão, o `company_name` da sugestão.
  - "Criar empresa e vincular" fica `disabled` enquanto `estado === "consultando"`.
  - O `confirmar` passa o nome como 4º argumento.

- [ ] **Step 4: Rodar e typecheck**

Run: `npx vitest run src/test/pages/SolicitacoesModal.test.tsx src/test/services/groupService.test.ts --testTimeout=20000 && timeout 300 ./node_modules/.bin/tsc -b < /dev/null`
Expected: tudo passa.

- [ ] **Step 5: Prettier e commit (OK do operador de 24/12/2026)**

Commit: `feat: empresa criada pela solicitação leva a razão social da Receita`

### Task 5: "Criar grupo novo" na solicitação (front)

**Files:**
- Modify: `frontend/src/services/groupService.ts`
- Modify: `frontend/src/pages/groups/SolicitacoesModal.tsx`
- Test: `frontend/src/test/services/groupService.test.ts`, `frontend/src/test/pages/SolicitacoesModal.test.tsx`

**Interfaces:**
- Consumes: rota e 409 da Task 2; `Receita`, `useReceita`, `nomeDaEmpresa` e `corpoDaEmpresa` da Task 4.
- Produces:
  - `interface GroupFromSuggestionResult extends CompanyFromSuggestionResult { group: GroupResponse }`.
  - `createGroupFromSuggestion(group: { name: string; description?: string }, suggestion: CompanySuggestion, clientIds: string[], companyName?: string): Promise<GroupFromSuggestionResult>`. Faz `POST "/groups/from-suggestion"` com `group_name`, `group_description` (só se vier), `...corpoDaEmpresa(suggestion, companyName ?? suggestion.company_name)` e `client_ids`.

- [ ] **Step 1: Testes que falham.**

  No `groupService.test.ts`:

```ts
it("createGroupFromSuggestion manda grupo e empresa num pedido só", async () => {
  mockPost.mockResolvedValueOnce({ data: { group: { id: "g9" }, company: { id: "c1" }, company_created: true, linked_clients: [] } });
  await createGroupFromSuggestion({ name: "Acme" }, sugestao, ["u1"], "ACME COMERCIO LTDA");
  expect(mockPost).toHaveBeenCalledWith("/groups/from-suggestion", {
    group_name: "Acme", name: "ACME COMERCIO LTDA", cnpj: "11222333000181",
    address: "Rua A, 10", city: "Recife", state: "PE", client_ids: ["u1"],
  });
});
```

  No `SolicitacoesModal.test.tsx`:
  - acrescente `createGroupFromSuggestion: vi.fn()` ao mock do `groupService`;
  - crie o helper `abrirGrupoNovo()`, que clica em "Cadastrar e vincular", espera o botão habilitar, e clica em "Criar empresa e vincular" e "Criar grupo novo".

  Os testes:
  - **mude** `sem empresa cadastrada, exige o grupo antes de criar` para `sem grupo escolhido, pergunta antes; escolhendo na lista, cria no grupo escolhido`. Depois do primeiro clique aparece `Esta empresa ainda não tem grupo.`, e `queryByText("Escolha o grupo em que a empresa nova vai ficar.")` é `null`. "Escolher na lista" volta ao seletor e o fluxo segue como hoje;
  - `grupo novo vem com o nome fantasia da Receita e o nome é editável`: com `RECEITA`, o campo `Nome do grupo` vale `"PADARIA NOVA"` e aparecem `Sugestão: nome fantasia na Receita.` e `A empresa "PADARIA NOVA COMERCIO DE PAES LTDA" será criada neste grupo.`. Troque por `"Padaria"`, clique em "Criar grupo e vincular" e espere `({ name: "Padaria" }, SEM_EMPRESA, ["c2"], "PADARIA NOVA COMERCIO DE PAES LTDA")`;
  - `sem fantasia o grupo sugere a razão social; sem Receita, o nome do cliente`. Primeiro caso: `trade_name: ""` dá `"PADARIA NOVA COMERCIO DE PAES LTDA"` e `Sugestão: razão social na Receita.`. Segundo caso: a consulta rejeitada dá `"Padaria Nova"` e `Sugestão: nome informado pelo cliente.`;
  - `nome vazio não cria nada`: limpe o campo e clique. Aparece `Dê um nome ao grupo.` e não há chamada;
  - `nome de grupo repetido trava o botão`: digite `"  clientes NOVOS "`. Aparece `Já existe um grupo chamado "Clientes novos". Volte e escolha-o na lista.`, "Criar grupo e vincular" fica `disabled`, e clicar não chama `createGroupFromSuggestion`;
  - `clique duplo cria um grupo so`: o mock fica pendente, dois cliques, `toHaveBeenCalledTimes(1)`;
  - `cria grupo, empresa e vínculo e avisa o menu`: o mock devolve `group.name: "Padaria"` e `company.name: "PADARIA NOVA COMERCIO DE PAES LTDA"`. O `toast.success` é chamado com `Grupo "Padaria" criado, com a empresa "PADARIA NOVA COMERCIO DE PAES LTDA" e 1 cliente(s) vinculado(s).`, e também `avisos === 1` e `onMudou` 1 vez;
  - `a recusa do servidor ao criar o grupo fica no painel`: o mock rejeita com o 409 de nome repetido (lista do front desatualizada), a mensagem do servidor aparece no `Alert`, e `avisos === 0`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/test/pages/SolicitacoesModal.test.tsx src/test/services/groupService.test.ts --testTimeout=20000`
Expected: FAIL, porque `createGroupFromSuggestion` não existe e a tela ainda mostra o erro.

- [ ] **Step 3: Implementar.**
  - No `DetalheDaSolicitacao`, crie `etapa: "escolha" | "pergunta" | "grupo-novo"`. O `confirmar` sem grupo vai para `"pergunta"`, sem erro.
  - Em `"grupo-novo"`, o formulário inline (não é modal dentro de modal) tem `Input` "Nome do grupo" e `Textarea` "Descrição".
  - O nome nasce com `fantasia.trim() || razaoSocial.trim() || company_name`, e a ajuda mostra a origem. A Receita já respondeu nesse ponto, porque o botão anterior espera a consulta.
  - Na validação, use o nome com `trim()`: vazio ou com mais de 255 caracteres mostra os erros do spec.
  - O nome repetido compara com `grupos` por `trim()` + `toLocaleLowerCase("pt-BR")`. Bate com algum → mostra o aviso com o nome do grupo existente e o botão fica `disabled`.
  - O envio sai com `if (salvando) return` e o botão em `loading`. A descrição só vai se não for vazia, e o nome da empresa é o de `nomeDaEmpresa`.
  - No sucesso: o toast do spec, `avisaQueSolicitacoesMudaram()` e `onConcluido()`. O `onMudou` da página já recarrega os grupos.

- [ ] **Step 4: Rodar, typecheck e lint**

Run: `npx vitest run src/test/pages/SolicitacoesModal.test.tsx src/test/services/groupService.test.ts --testTimeout=20000 && timeout 300 ./node_modules/.bin/tsc -b < /dev/null && npm run lint`
Expected: tudo passa. O lint só mostra o aviso antigo que já existia.

- [ ] **Step 5: Prettier e commit (OK do operador de 24/12/2026)**

Commit: `feat: solicitação cria o grupo novo na hora, com o nome fantasia sugerido`

### Task 6: "Novo grupo" (+) e "Editar" também barram nome repetido (backend)

**Files:**
- Modify: `backend/app/routers/groups.py` (`create_group`, `update_group`)
- Test: `backend/tests/test_groups.py`

**Interfaces:**
- Consumes: `_grupo_com_o_mesmo_nome` da Task 2, que ganha `exceto: uuid.UUID | None = None` (o grupo que está sendo renomeado não conta).
- Produces: `POST /groups` e `PUT /groups/{id}` com `409` e `detail` `Já existe um grupo chamado "<nome existente>".` O front não muda: o `GroupModal` já mostra o `detail` com `toastApiError` e continua aberto.

- [ ] **Step 1: Testes que falham**

```python
@pytest.mark.asyncio
async def test_novo_grupo_recusa_nome_repetido_sem_diferenca_de_caixa(db, cliente_http):
    await _grupo(db, "Padarias")
    resp = await cliente_http.post("/api/v1/groups", json={"name": "  padarias "})
    assert resp.status_code == 409
    assert resp.json()["detail"] == 'Já existe um grupo chamado "Padarias".'
    assert (await db.execute(select(func.count()).select_from(Group))).scalar_one() == 1

@pytest.mark.asyncio
async def test_renomear_para_nome_de_outro_grupo_e_recusado(db, cliente_http):
    await _grupo(db, "Padarias")
    g = await _grupo(db, "Mercados")
    resp = await cliente_http.put(f"/api/v1/groups/{g.id}", json={"name": "PADARIAS"})
    assert resp.status_code == 409
    await db.refresh(g)
    assert g.name == "Mercados"

@pytest.mark.asyncio
async def test_renomear_o_proprio_grupo_so_na_caixa_passa(db, cliente_http):
    g = await _grupo(db, "padarias")
    resp = await cliente_http.put(f"/api/v1/groups/{g.id}", json={"name": "Padarias"})
    assert resp.status_code == 200
    assert resp.json()["name"] == "Padarias"
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `.venv/Scripts/python -m pytest tests/test_groups.py -k "repetido or renomear" -q --no-cov -p no:warnings`
Expected: FAIL nos dois primeiros (201 e 200 em vez de 409); o terceiro já passa e guarda o `exceto`.

- [ ] **Step 3: Implementar.** Em `create_group`, antes do `Group(...)`; em `update_group`, só quando `body.name is not None`, com `exceto=g.id`. A docstring do helper diz que os repetidos antigos ficam como estão.

- [ ] **Step 4: Rodar o arquivo inteiro.** Run: `.venv/Scripts/python -m pytest tests/test_groups.py -q --no-cov -p no:warnings`. Expected: todos passam.

- [ ] **Step 5: Lint e commit.** O trio da Task 1. Commit: `feat: novo grupo e renomear não aceitam nome de grupo que já existe`

### Task 7: Verificação final, changelog e homologação

**Files:**
- Modify: `frontend/src/data/changelog.ts`, `frontend/src/test/data/changelog.test.ts` (a v1.29.0 entra na tabela congelada), `backend/app/__init__.py`

- [ ] **Step 1: Suíte do backend**

Run (de `backend/`, em segundo plano, ~45 min): `TEST_POSTGRES_URL="postgresql://helpdesk_user:helpdesk_dev_123@localhost:5432/helphs_testes" .venv/Scripts/python -m pytest -q -p no:warnings`
Expected: tudo verde e a cobertura acima de 80%.

- [ ] **Step 2: Suíte e build do front**

Run (de `frontend/`, com o drive em maiúscula: `C:/...`, não `c:/...`): `npx vitest run --testTimeout=20000 && npm run build`
Expected: tudo verde e o build OK.

- [ ] **Step 3: Conferência manual na homologação** (nunca na produção):
  - uma solicitação sem empresa e sem grupo: a empresa aparece com a razão social, a pergunta aparece, o grupo vem com o nome fantasia, edite e crie, e o grupo novo aparece na lista;
  - repetir o nome de um grupo existente: o botão trava;
  - uma de filial: o grupo já vem escolhido e nada é vinculado antes do clique;
  - "Novo grupo" (+) com o nome de um grupo existente: aviso e o formulário fica aberto.

- [ ] **Step 4: Changelog v1.30.0** (separada da v1.29.0 da Helô pública, decidido em 24/12/2026). Use a skill `help-changelog-update`; commit `chore: prepara versão 1.30.0`. Depois, push e deploy na homologação (`helphs-api` e depois `helphs-sistema`) antes da conferência manual do Step 3. A entrada sugerida é do tipo `melhoria`:
  > "Solicitações de vínculo: quando a empresa ainda não tem grupo, dá para criar o grupo ali mesmo, com o nome já sugerido; a empresa é cadastrada com a razão social da Receita, e a tela avisa quando o CNPJ parece ser de uma filial já cadastrada."
  >
  > "Não dá mais para criar ou renomear um grupo com o nome de outro que já existe."
