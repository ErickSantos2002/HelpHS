"""
Cobertura do domínio de empresa em `groups.py`.

Até aqui, **nenhum** teste da suíte referenciava `Company`, `company_id` ou
qualquer endpoint de `/groups` — os únicos "company" em `tests/` eram
`company_name` e `company_cep`, colunas de onboarding do `User`. O router com
mais regra de negócio sobre empresa era o único sem rede.

Estes testes são de **caracterização**: prendem o que o código faz hoje, para
que a próxima mudança seja decisão e não descoberta. Dois comportamentos
entram aqui exatamente porque são silenciosos e ninguém os escolheu de
propósito — o `PUT` que ignora `None` e a exclusão que desvinculava cliente
sem avisar (esta, decidida na F1-D1: agora recusa com 409).

Banco de verdade, não mock. A exclusão de empresa **não dá para provar com
mock**: sem a recusa da F1-D1, quem desvincularia o cliente é o SQLAlchemy
(a relação `Company.clients` não tem cascade de exclusão, então o ORM anula
a FK) com a FK `ON DELETE SET NULL` por baixo. Um mock afirmaria que
`db.delete` foi chamado e passaria mesmo que a regra fosse o contrário — o
teste que promete mais do que prova. SQLite em memória serve: reproduz o mesmo resultado que o Postgres
efêmero mostrou no levantamento de 24/08, e roda no CI sem subir serviço.

`create_all` vai só no subconjunto de tabelas usado aqui porque `kb_articles`
tem uma coluna `ARRAY`, que o SQLite não compila.
"""

import uuid
from datetime import UTC, datetime

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event, func, select
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.pool import StaticPool

from app.core.database import get_db
from app.core.security import get_current_user
from app.main import app
from app.models.models import (
    AuditAction,
    AuditLog,
    Base,
    Company,
    CompanyNote,
    Group,
    User,
    UserRole,
    UserStatus,
)

_TABELAS = (
    "groups",
    "companies",
    "users",
    "company_notes",
    "audit_logs",
    # ECE-01: o vínculo propaga a empresa aos aparelhos do cliente e a exclusão
    # de empresa conta os aparelhos dela — as duas rotas tocam em `equipments`.
    "products",
    "equipments",
)


# `audit_logs` entrou no subconjunto com a F2-A1: vincular e desvincular
# cliente passaram a auditar na mesma transação. As colunas `old_data`/
# `new_data` são `JSONB`, que o SQLite não sabe criar; aqui elas viram `JSON`.
# Vale só para o dialeto SQLite — o PostgreSQL continua com `JSONB`.
@compiles(JSONB, "sqlite")
def _jsonb_no_sqlite(_tipo, _compilador, **_kw) -> str:
    return "JSON"


CNPJ_MASCARADO = "11.222.333/0001-81"
CNPJ_DIGITOS = "11222333000181"


@pytest_asyncio.fixture
async def db():
    """
    Sessão sobre SQLite em memória, com o schema real dos modelos.

    `StaticPool` é obrigatório: sem ele cada conexão nova abre um banco em
    memória **próprio** e a tabela criada no setup some na primeira consulta
    do endpoint. `PRAGMA foreign_keys=ON` também é — no SQLite a FK é
    desligada por padrão, e sem ela o `ON DELETE SET NULL` que este arquivo
    testa não valeria nada.
    """
    engine = create_async_engine(
        "sqlite+aiosqlite:///:memory:",
        poolclass=StaticPool,
        connect_args={"check_same_thread": False},
    )

    @event.listens_for(engine.sync_engine, "connect")
    def _liga_fk(dbapi_conn, _):
        dbapi_conn.execute("PRAGMA foreign_keys=ON")

    tabelas = [Base.metadata.tables[t] for t in _TABELAS]
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all, tables=tabelas)

    sessionmaker = async_sessionmaker(engine, expire_on_commit=False)
    async with sessionmaker() as sessao:
        yield sessao

    await engine.dispose()


@pytest_asyncio.fixture
async def cliente_http(db):
    """Cliente HTTP autenticado como admin, ligado à sessão do teste."""
    admin = User(
        name="Admin",
        email=f"admin-{uuid.uuid4()}@helphs.test",
        password="x",
        role=UserRole.admin,
        status=UserStatus.active,
    )
    db.add(admin)
    await db.commit()
    await db.refresh(admin)

    async def _get_db():
        yield db

    async def _get_current_user():
        return admin

    app.dependency_overrides[get_db] = _get_db
    app.dependency_overrides[get_current_user] = _get_current_user

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c

    app.dependency_overrides.clear()


async def _grupo(db, nome="Grupo Teste") -> Group:
    g = Group(name=nome)
    db.add(g)
    await db.commit()
    await db.refresh(g)
    return g


async def _empresa(db, grupo, **campos) -> Company:
    c = Company(group_id=grupo.id, name=campos.pop("name", "Acme"), **campos)
    db.add(c)
    await db.commit()
    await db.refresh(c)
    return c


async def _cliente(db, **campos) -> User:
    u = User(
        name=campos.pop("name", "Cliente"),
        email=campos.pop("email", f"cli-{uuid.uuid4()}@x.com"),
        password="x",
        role=UserRole.client,
        status=campos.pop("status", UserStatus.active),
        **campos,
    )
    db.add(u)
    await db.commit()
    await db.refresh(u)
    return u


async def _auditorias(db) -> list[AuditLog]:
    return list((await db.execute(select(AuditLog).order_by(AuditLog.created_at))).scalars())


# ═══════════════════════════════════════════════════════════════
# create_company
# ═══════════════════════════════════════════════════════════════


@pytest.mark.asyncio
async def test_cria_empresa_e_normaliza_o_cnpj_ate_o_banco(db, cliente_http):
    """
    Fecha o circuito do `62f022e`: o teste de schema provava a conversão, este
    prova que o que chega à coluna são os 14 dígitos.
    """
    g = await _grupo(db)

    resp = await cliente_http.post(
        f"/api/v1/groups/{g.id}/companies",
        json={"name": "Acme", "cnpj": CNPJ_MASCARADO},
    )

    assert resp.status_code == 201
    assert resp.json()["cnpj"] == CNPJ_DIGITOS

    gravada = (await db.execute(select(Company).where(Company.name == "Acme"))).scalar_one()
    assert gravada.cnpj == CNPJ_DIGITOS


@pytest.mark.asyncio
async def test_cria_empresa_sem_cnpj(db, cliente_http):
    g = await _grupo(db)
    resp = await cliente_http.post(f"/api/v1/groups/{g.id}/companies", json={"name": "Sem CNPJ"})
    assert resp.status_code == 201
    assert resp.json()["cnpj"] is None


@pytest.mark.asyncio
async def test_cria_empresa_com_cnpj_torto_e_recusado(db, cliente_http):
    g = await _grupo(db)
    resp = await cliente_http.post(
        f"/api/v1/groups/{g.id}/companies", json={"name": "Acme", "cnpj": "123"}
    )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_cria_empresa_em_grupo_inexistente_da_404(db, cliente_http):
    resp = await cliente_http.post(
        f"/api/v1/groups/{uuid.uuid4()}/companies", json={"name": "Acme"}
    )
    assert resp.status_code == 404


# ═══════════════════════════════════════════════════════════════
# update_company — o PUT que ignora None
# ═══════════════════════════════════════════════════════════════


@pytest.mark.asyncio
async def test_atualiza_empresa_troca_os_campos_enviados(db, cliente_http):
    g = await _grupo(db)
    c = await _empresa(db, g, name="Antiga", cnpj=CNPJ_DIGITOS)

    resp = await cliente_http.put(
        f"/api/v1/groups/{g.id}/companies/{c.id}", json={"name": "Nova", "city": "Recife"}
    )

    assert resp.status_code == 200
    await db.refresh(c)
    assert c.name == "Nova"
    assert c.city == "Recife"


@pytest.mark.asyncio
async def test_campo_ausente_no_put_nao_apaga_o_valor(db, cliente_http):
    """
    `update_company` pula valor `None` (`groups.py:282`), então campo não
    enviado fica como está. É o comportamento desejado num PUT parcial.
    """
    g = await _grupo(db)
    c = await _empresa(db, g, name="Acme", cnpj=CNPJ_DIGITOS, city="Recife")

    resp = await cliente_http.put(f"/api/v1/groups/{g.id}/companies/{c.id}", json={"name": "Acme2"})

    assert resp.status_code == 200
    await db.refresh(c)
    assert c.cnpj == CNPJ_DIGITOS
    assert c.city == "Recife"


@pytest.mark.asyncio
async def test_campo_enviado_vazio_limpa_o_valor(db, cliente_http):
    """
    Enviado vazio significa **limpar**; ausente significa **não mexer**.

    O laço antigo era `if val is not None`, e com ele os dois casos eram
    indistinguíveis: o admin apagava o CNPJ na tela, salvava, e o valor velho
    voltava sem nenhum aviso. A distinção agora vem do `model_fields_set` do
    pydantic, que diz o que o cliente **mandou** — não o que chegou nulo.
    """
    g = await _grupo(db)
    c = await _empresa(db, g, name="Acme", cnpj=CNPJ_DIGITOS, city="Recife")

    resp = await cliente_http.put(
        f"/api/v1/groups/{g.id}/companies/{c.id}",
        json={"name": "Acme", "cnpj": "", "city": None},
    )

    assert resp.status_code == 200
    await db.refresh(c)
    assert c.cnpj is None, "campo enviado vazio precisa limpar"
    assert c.city is None, "null explícito também limpa"


@pytest.mark.asyncio
async def test_nome_enviado_vazio_da_422_e_nao_500(db, cliente_http):
    """
    `companies.name` é `NOT NULL` no banco, mas `str | None` no schema.

    Sem guarda, "enviou, grava" mandaria `NULL` para uma coluna obrigatória e
    o admin veria erro de servidor no lugar de uma mensagem. Empresa sem nome
    não é estado válido — a recusa é do contrato, não do banco.
    """
    g = await _grupo(db)
    c = await _empresa(db, g, name="Acme")

    for vazio in ("", None):
        resp = await cliente_http.put(
            f"/api/v1/groups/{g.id}/companies/{c.id}", json={"name": vazio}
        )
        assert resp.status_code == 422, f"name={vazio!r} devia dar 422, veio {resp.status_code}"

    await db.refresh(c)
    assert c.name == "Acme", "a recusa não pode ter gravado nada"


@pytest.mark.asyncio
async def test_atualiza_empresa_de_outro_grupo_da_404(db, cliente_http):
    """`_get_company_or_404` casa empresa **e** grupo: id certo, grupo errado, 404."""
    g1 = await _grupo(db, "G1")
    g2 = await _grupo(db, "G2")
    c = await _empresa(db, g1, name="Acme")

    resp = await cliente_http.put(f"/api/v1/groups/{g2.id}/companies/{c.id}", json={"name": "X"})
    assert resp.status_code == 404


# ═══════════════════════════════════════════════════════════════
# assign_client / unassign_client
# ═══════════════════════════════════════════════════════════════


@pytest.mark.asyncio
async def test_vincula_cliente_a_empresa(db, cliente_http):
    g = await _grupo(db)
    c = await _empresa(db, g)
    u = await _cliente(db)

    resp = await cliente_http.post(
        f"/api/v1/groups/{g.id}/companies/{c.id}/clients", json={"user_id": str(u.id)}
    )

    assert resp.status_code == 201
    await db.refresh(u)
    assert u.company_id == c.id


@pytest.mark.asyncio
async def test_vincular_cliente_de_outra_empresa_recusa_sem_mover(db, cliente_http):
    """
    Até a F2-A1 este teste se chamava "move de uma empresa para outra sem
    reclamar": `assign_client` sobrescrevia o vínculo, sem 409 e sem rastro.
    Mover cliente de empresa é transferência, e transferência é operação
    própria (futura), não efeito colateral de "vincular". Para corrigir um
    vínculo errado: desvincular e vincular — duas ações, as duas auditadas.
    """
    g = await _grupo(db)
    c1 = await _empresa(db, g, name="Primeira")
    c2 = await _empresa(db, g, name="Segunda")
    u = await _cliente(db, company_id=c1.id)

    resp = await cliente_http.post(
        f"/api/v1/groups/{g.id}/companies/{c2.id}/clients", json={"user_id": str(u.id)}
    )

    assert resp.status_code == 409
    assert '"Primeira"' in resp.json()["detail"]
    await db.refresh(u)
    assert u.company_id == c1.id, "a recusa não move o cliente"
    assert await _auditorias(db) == []


@pytest.mark.asyncio
async def test_vincular_de_novo_na_mesma_empresa_e_idempotente(db, cliente_http):
    """Nada mudou: 200 (não 201), sem auditoria nova."""
    g = await _grupo(db)
    c = await _empresa(db, g)
    u = await _cliente(db, company_id=c.id)

    resp = await cliente_http.post(
        f"/api/v1/groups/{g.id}/companies/{c.id}/clients", json={"user_id": str(u.id)}
    )

    assert resp.status_code == 200
    assert resp.json()["id"] == str(u.id)
    await db.refresh(u)
    assert u.company_id == c.id
    assert await _auditorias(db) == []


@pytest.mark.asyncio
@pytest.mark.parametrize("situacao", [UserStatus.inactive, UserStatus.anonymized])
async def test_vincular_cliente_que_nao_esta_ativo_recusa(db, cliente_http, situacao):
    g = await _grupo(db)
    c = await _empresa(db, g)
    u = await _cliente(db, status=situacao)

    resp = await cliente_http.post(
        f"/api/v1/groups/{g.id}/companies/{c.id}/clients", json={"user_id": str(u.id)}
    )

    assert resp.status_code == 409
    await db.refresh(u)
    assert u.company_id is None
    assert await _auditorias(db) == []


@pytest.mark.asyncio
async def test_vincular_grava_auditoria_com_antes_e_depois(db, cliente_http):
    g = await _grupo(db)
    c = await _empresa(db, g)
    u = await _cliente(db)

    resp = await cliente_http.post(
        f"/api/v1/groups/{g.id}/companies/{c.id}/clients", json={"user_id": str(u.id)}
    )

    assert resp.status_code == 201
    (registro,) = await _auditorias(db)
    assert registro.action == AuditAction.assign
    assert (registro.entity_type, registro.entity_id) == ("user", u.id)
    assert registro.user_id is not None, "o autor fica registrado"
    assert registro.old_data == {"company_id": None}
    assert registro.new_data == {"company_id": str(c.id), "group_id": str(g.id)}


@pytest.mark.asyncio
async def test_vincular_quem_nao_e_cliente_da_404(db, cliente_http):
    """A busca filtra `role == client`: técnico não entra em empresa."""
    g = await _grupo(db)
    c = await _empresa(db, g)
    tecnico = User(
        name="Tec",
        email=f"tec-{uuid.uuid4()}@x.com",
        password="x",
        role=UserRole.technician,
    )
    db.add(tecnico)
    await db.commit()
    await db.refresh(tecnico)

    resp = await cliente_http.post(
        f"/api/v1/groups/{g.id}/companies/{c.id}/clients", json={"user_id": str(tecnico.id)}
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_desvincula_cliente(db, cliente_http):
    g = await _grupo(db)
    c = await _empresa(db, g)
    u = await _cliente(db, company_id=c.id)

    resp = await cliente_http.delete(f"/api/v1/groups/{g.id}/companies/{c.id}/clients/{u.id}")

    assert resp.status_code == 204
    await db.refresh(u)
    assert u.company_id is None
    (registro,) = await _auditorias(db)
    assert registro.action == AuditAction.assign
    assert (registro.entity_type, registro.entity_id) == ("user", u.id)
    assert registro.old_data == {"company_id": str(c.id), "group_id": str(g.id)}
    assert registro.new_data == {"company_id": None}


@pytest.mark.asyncio
async def test_desvincular_cliente_de_outra_empresa_da_404(db, cliente_http):
    g = await _grupo(db)
    c1 = await _empresa(db, g, name="Primeira")
    c2 = await _empresa(db, g, name="Segunda")
    u = await _cliente(db, company_id=c1.id)

    resp = await cliente_http.delete(f"/api/v1/groups/{g.id}/companies/{c2.id}/clients/{u.id}")

    assert resp.status_code == 404
    await db.refresh(u)
    assert u.company_id == c1.id
    assert await _auditorias(db) == []


# ═══════════════════════════════════════════════════════════════
# delete_company — recusa quando há conteúdo (F1-D1)
# ═══════════════════════════════════════════════════════════════
#
# Até 04/11/2026 os dois testes abaixo FIXAVAM o comportamento que ninguém
# tinha escolhido: excluir a empresa respondia 204, soltava os clientes
# (`company_id` nulo) e apagava as notas. Eles existiam "para que mudá-lo fosse
# decisão" — a decisão veio na F1-D1: empresa com cliente vinculado ou nota
# não sai. A prova completa, com concorrência e auditoria, está em
# `test_exclusao_grupos_empresas_postgres.py`; aqui fica a mesma regra no
# SQLite, que roda em qualquer máquina.


@pytest.mark.asyncio
async def test_excluir_empresa_com_clientes_recusa_e_mantem_o_vinculo(db, cliente_http):
    g = await _grupo(db)
    c = await _empresa(db, g)
    u1 = await _cliente(db, name="Um", company_id=c.id)
    u2 = await _cliente(db, name="Dois", company_id=c.id)

    resp = await cliente_http.delete(f"/api/v1/groups/{g.id}/companies/{c.id}")

    assert resp.status_code == 409
    assert "2 cliente(s) vinculado(s)" in resp.json()["detail"]
    for u in (u1, u2):
        await db.refresh(u)
        assert u.company_id == c.id, "a recusa não solta o cliente"
    assert (
        await db.execute(select(Company).where(Company.id == c.id))
    ).scalar_one_or_none() is not None


@pytest.mark.asyncio
async def test_excluir_empresa_com_notas_recusa_e_mantem_as_notas(db, cliente_http):
    g = await _grupo(db)
    c = await _empresa(db, g)
    admin = (await db.execute(select(User).where(User.role == UserRole.admin))).scalars().first()
    nota = CompanyNote(company_id=c.id, author_id=admin.id, content="interna")
    db.add(nota)
    await db.commit()
    nota_id = nota.id

    resp = await cliente_http.delete(f"/api/v1/groups/{g.id}/companies/{c.id}")

    assert resp.status_code == 409
    assert "1 nota(s)" in resp.json()["detail"]
    assert (
        await db.execute(select(CompanyNote).where(CompanyNote.id == nota_id))
    ).scalar_one_or_none() is not None


@pytest.mark.asyncio
async def test_cliente_desvinculado_volta_a_aparecer_como_sugestao(db, cliente_http):
    """
    `cnpj` e `company_name` do cliente sobrevivem ao desvínculo, então ele
    reaparece em `/companies/suggestions` — alimentando o bug de empresa
    duplicada, porque criar a empresa pela sugestão não vincula ninguém
    (defeito 1 do levantamento).

    Até a F1-D1 o desvínculo aqui vinha de excluir a empresa; agora excluir
    empresa com cliente recusa, e o caminho que solta o cliente é o
    `DELETE .../clients/{id}`.
    """
    g = await _grupo(db)
    c = await _empresa(db, g, name="Acme", cnpj=CNPJ_DIGITOS)
    u = await _cliente(db, company_id=c.id, company_name="Acme", cnpj=CNPJ_DIGITOS)

    antes = await cliente_http.get("/api/v1/companies/suggestions")
    assert antes.json() == [], "vinculado não é sugestão"

    resp = await cliente_http.delete(f"/api/v1/groups/{g.id}/companies/{c.id}/clients/{u.id}")
    assert resp.status_code == 204

    depois = await cliente_http.get("/api/v1/companies/suggestions")
    assert [s["company_name"] for s in depois.json()] == ["Acme"]


# ═══════════════════════════════════════════════════════════════
# get_company_suggestions — o agrupamento pela tupla inteira
# ═══════════════════════════════════════════════════════════════


@pytest.mark.asyncio
async def test_sugestao_agrupa_clientes_da_mesma_empresa(db, cliente_http):
    for nome in ("Um", "Dois"):
        await _cliente(db, name=nome, company_name="Acme", cnpj=CNPJ_DIGITOS, company_city="Recife")

    resp = await cliente_http.get("/api/v1/companies/suggestions")

    assert resp.status_code == 200
    assert len(resp.json()) == 1
    assert resp.json()[0]["client_count"] == 2


@pytest.mark.asyncio
async def test_sugestao_racha_em_duas_quando_o_endereco_diverge(db, cliente_http):
    """
    **Defeito 2 do levantamento.** O `GROUP BY` é pela tupla inteira, endereço
    incluído, então dois funcionários da mesma empresa que digitaram o
    endereço diferente viram duas sugestões — mesmo com o CNPJ idêntico, que é
    a única coisa que identifica a empresa de verdade.
    """
    await _cliente(
        db, name="Um", company_name="Acme", cnpj=CNPJ_DIGITOS, company_address="Rua A, 10"
    )
    await _cliente(
        db,
        name="Dois",
        company_name="Acme",
        cnpj=CNPJ_DIGITOS,
        company_address="Rua A, 10 - sala 2",
    )

    resp = await cliente_http.get("/api/v1/companies/suggestions")

    sugestoes = resp.json()
    assert len(sugestoes) == 2, "mesmo CNPJ, endereços diferentes: racha em duas"
    assert {s["cnpj"] for s in sugestoes} == {CNPJ_DIGITOS}
    assert all(s["client_count"] == 1 for s in sugestoes)


@pytest.mark.asyncio
async def test_sugestao_ignora_cliente_ja_vinculado(db, cliente_http):
    g = await _grupo(db)
    c = await _empresa(db, g, name="Acme")
    await _cliente(db, company_name="Acme", cnpj=CNPJ_DIGITOS, company_id=c.id)

    resp = await cliente_http.get("/api/v1/companies/suggestions")
    assert resp.json() == []


@pytest.mark.asyncio
async def test_sugestao_ignora_cliente_inativo(db, cliente_http):
    await _cliente(
        db,
        company_name="Acme",
        cnpj=CNPJ_DIGITOS,
        status=UserStatus.inactive,
    )

    resp = await cliente_http.get("/api/v1/companies/suggestions")
    assert resp.json() == []


@pytest.mark.asyncio
async def test_lista_clientes_sem_empresa(db, cliente_http):
    g = await _grupo(db)
    c = await _empresa(db, g)
    await _cliente(db, name="Solto")
    await _cliente(db, name="Vinculado", company_id=c.id)

    resp = await cliente_http.get("/api/v1/clients/unassigned")

    assert resp.status_code == 200
    assert [u["name"] for u in resp.json()] == ["Solto"]


@pytest.mark.asyncio
async def test_detalhe_da_empresa_traz_clientes_e_contagem(db, cliente_http):
    g = await _grupo(db)
    c = await _empresa(db, g, name="Acme")
    await _cliente(db, name="Um", company_id=c.id)
    await _cliente(db, name="Dois", company_id=c.id)

    resp = await cliente_http.get(f"/api/v1/groups/{g.id}/companies/{c.id}")

    assert resp.status_code == 200
    corpo = resp.json()
    assert corpo["client_count"] == 2
    assert sorted(u["name"] for u in corpo["clients"]) == ["Dois", "Um"]


@pytest.mark.asyncio
async def test_data_de_criacao_da_empresa_e_preenchida(db, cliente_http):
    """Guarda contra `server_default` que não roda: o response exige a data."""
    g = await _grupo(db)
    resp = await cliente_http.post(f"/api/v1/groups/{g.id}/companies", json={"name": "Acme"})
    assert resp.status_code == 201
    criada = datetime.fromisoformat(resp.json()["created_at"])
    # O SQLite devolve naive; o Postgres, com fuso. O que importa é existir.
    agora = datetime.now(UTC) if criada.tzinfo else datetime.now(UTC).replace(tzinfo=None)
    assert criada <= agora


# Possível filial: mesma raiz de CNPJ (8 primeiros dígitos), CNPJ diferente.
# É só sugestão de grupo; ninguém é vinculado por isso (decidido em 24/12/2026).


async def _sugestoes(cliente_http):
    resp = await cliente_http.get("/api/v1/companies/suggestions")
    assert resp.status_code == 200, resp.text
    return resp.json()


@pytest.mark.asyncio
async def test_sugestao_aponta_empresa_de_mesma_raiz_como_possivel_filial(db, cliente_http):
    g = await _grupo(db, "Padarias")
    matriz = await _empresa(db, g, name="Padaria Nova Matriz", cnpj="11222333000181")
    u = await _cliente(db, company_name="Padaria Nova Filial", cnpj="11222333000262")
    [s] = await _sugestoes(cliente_http)
    assert s["existing_companies"] == []
    assert s["same_root_companies"] == [
        {
            "id": str(matriz.id),
            "name": "Padaria Nova Matriz",
            "group_id": str(g.id),
            "group_name": "Padarias",
        }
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
async def test_empresa_antiga_com_mascara_e_o_mesmo_cnpj_aparece_como_ja_cadastrada(
    db, cliente_http
):
    # A empresa antiga gravada com máscara e o cliente com o mesmo CNPJ só em
    # dígitos: é a mesma empresa. Some das duas listas e a tela oferecia criar
    # um grupo novo, duplicando o cliente.
    g = await _grupo(db, "Padarias")
    antiga = await _empresa(db, g, name="Padaria Nova", cnpj="11.222.333/0001-81")
    await _cliente(db, company_name="Padaria Nova", cnpj="11222333000181")
    [s] = await _sugestoes(cliente_http)
    assert [e["id"] for e in s["existing_companies"]] == [str(antiga.id)]
    assert s["same_root_companies"] == []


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


# ═══════════════════════════════════════════════════════════════
# POST /companies/from-suggestion — o laço que se fecha (Passo 3B)
# ═══════════════════════════════════════════════════════════════
#
# Criar empresa a partir de uma sugestão passava a NÃO vincular ninguém: os
# clientes que geraram o card seguiam com `company_id` nulo, a sugestão
# reaparecia e clicar de novo criava empresa duplicada. O contador "3 clientes"
# era uma promessa que a ação não cumpria.
#
# O vínculo é pela lista EXPLÍCITA que o admin confirmou, não por uma consulta
# que o servidor refaz: o que a tela mostrou é o que é gravado, e ninguém
# vincula em massa um conjunto que não viu.


async def _sugestao_body(clientes, **over):
    corpo = {
        "name": "Acme",
        "cnpj": CNPJ_DIGITOS,
        "client_ids": [str(u.id) for u in clientes],
    }
    corpo.update(over)
    return corpo


@pytest.mark.asyncio
async def test_criar_da_sugestao_cria_a_empresa_e_vincula_os_clientes(db, cliente_http):
    g = await _grupo(db)
    u1 = await _cliente(db, name="Um", company_name="Acme", cnpj=CNPJ_DIGITOS)
    u2 = await _cliente(db, name="Dois", company_name="Acme", cnpj=CNPJ_DIGITOS)

    resp = await cliente_http.post(
        f"/api/v1/groups/{g.id}/companies/from-suggestion",
        json=await _sugestao_body([u1, u2]),
    )

    assert resp.status_code == 201
    corpo = resp.json()
    assert corpo["company_created"] is True
    assert corpo["company"]["cnpj"] == CNPJ_DIGITOS
    assert sorted(c["name"] for c in corpo["linked_clients"]) == ["Dois", "Um"]

    for u in (u1, u2):
        await db.refresh(u)
        assert u.company_id is not None

    empresa_id = corpo["company"]["id"]
    registros = await _auditorias(db)
    assert [(r.action, r.entity_type) for r in registros if r.entity_type == "company"] == [
        (AuditAction.create, "company")
    ]
    vinculos = {r.entity_id: r for r in registros if r.entity_type == "user"}
    assert set(vinculos) == {u1.id, u2.id}, "uma linha por cliente vinculado"
    for r in vinculos.values():
        assert r.action == AuditAction.assign
        assert r.old_data == {"company_id": None}
        assert r.new_data == {"company_id": empresa_id, "group_id": str(g.id)}


@pytest.mark.asyncio
async def test_criar_da_sugestao_reusando_empresa_nao_audita_criacao(db, cliente_http):
    """Empresa reaproveitada não foi criada: só os vínculos são registrados."""
    g = await _grupo(db)
    existente = await _empresa(db, g, name="Acme", cnpj=CNPJ_DIGITOS)
    u = await _cliente(db, company_name="Acme", cnpj=CNPJ_DIGITOS)

    resp = await cliente_http.post(
        f"/api/v1/groups/{g.id}/companies/from-suggestion", json=await _sugestao_body([u])
    )

    assert resp.status_code == 201
    assert resp.json()["company_created"] is False
    registros = await _auditorias(db)
    assert [(r.entity_type, r.entity_id) for r in registros] == [("user", u.id)]
    assert registros[0].new_data == {"company_id": str(existente.id), "group_id": str(g.id)}


@pytest.mark.asyncio
@pytest.mark.parametrize("situacao", [UserStatus.inactive, UserStatus.anonymized])
async def test_criar_da_sugestao_recusa_cliente_que_nao_esta_ativo(db, cliente_http, situacao):
    g = await _grupo(db)
    ativo = await _cliente(db, name="Ativo", company_name="Acme", cnpj=CNPJ_DIGITOS)
    parado = await _cliente(
        db, name="Parado", company_name="Acme", cnpj=CNPJ_DIGITOS, status=situacao
    )

    resp = await cliente_http.post(
        f"/api/v1/groups/{g.id}/companies/from-suggestion",
        json=await _sugestao_body([ativo, parado]),
    )

    assert resp.status_code == 409
    for u in (ativo, parado):
        await db.refresh(u)
        assert u.company_id is None, "recusa é de tudo: ninguém é vinculado"
    empresas = (await db.execute(select(Company))).scalars().all()
    assert empresas == []
    assert await _auditorias(db) == []


@pytest.mark.asyncio
async def test_a_sugestao_some_depois_de_criada(db, cliente_http):
    """O defeito original: a sugestão reaparecia porque ninguém era vinculado."""
    g = await _grupo(db)
    u = await _cliente(db, company_name="Acme", cnpj=CNPJ_DIGITOS)

    await cliente_http.post(
        f"/api/v1/groups/{g.id}/companies/from-suggestion", json=await _sugestao_body([u])
    )

    assert (await cliente_http.get("/api/v1/companies/suggestions")).json() == []


@pytest.mark.asyncio
async def test_clicar_de_novo_reusa_a_empresa_em_vez_de_duplicar(db, cliente_http):
    """
    O bug da empresa duplicada. `Company.group_id` é **NOT NULL e único**, então
    reuso é sempre dentro do grupo: reaproveitar empresa de outro grupo seria
    *mudá-la de grupo*, não reutilizá-la.
    """
    g = await _grupo(db)
    u1 = await _cliente(db, name="Um", company_name="Acme", cnpj=CNPJ_DIGITOS)
    u2 = await _cliente(db, name="Dois", company_name="Acme", cnpj=CNPJ_DIGITOS)

    r1 = await cliente_http.post(
        f"/api/v1/groups/{g.id}/companies/from-suggestion", json=await _sugestao_body([u1])
    )
    r2 = await cliente_http.post(
        f"/api/v1/groups/{g.id}/companies/from-suggestion", json=await _sugestao_body([u2])
    )

    assert r1.json()["company_created"] is True
    assert r2.json()["company_created"] is False
    assert r1.json()["company"]["id"] == r2.json()["company"]["id"]

    empresas = (await db.execute(select(Company).where(Company.group_id == g.id))).scalars().all()
    assert len(empresas) == 1, "clicar duas vezes não pode criar duas empresas"


@pytest.mark.asyncio
async def test_empresa_de_mesmo_cnpj_em_outro_grupo_nao_e_reusada(db, cliente_http):
    """Reusar cruzando grupo mudaria a empresa de grupo — não é reuso."""
    g1 = await _grupo(db, "G1")
    g2 = await _grupo(db, "G2")
    await _empresa(db, g1, name="Acme", cnpj=CNPJ_DIGITOS)
    u = await _cliente(db, company_name="Acme", cnpj=CNPJ_DIGITOS)

    resp = await cliente_http.post(
        f"/api/v1/groups/{g2.id}/companies/from-suggestion", json=await _sugestao_body([u])
    )

    assert resp.status_code == 201
    assert resp.json()["company_created"] is True
    assert resp.json()["company"]["group_id"] == str(g2.id)


@pytest.mark.asyncio
async def test_recusa_vincular_cliente_que_ja_tem_empresa(db, cliente_http):
    """
    O caso TOCTOU: o admin viu a lista, outra pessoa vinculou o cliente antes
    do clique. `409` porque é conflito de estado, não corpo malformado — e
    **nada** é gravado, nem a empresa.
    """
    g = await _grupo(db)
    outra = await _empresa(db, g, name="Outra")
    u = await _cliente(db, company_name="Acme", cnpj=CNPJ_DIGITOS, company_id=outra.id)

    resp = await cliente_http.post(
        f"/api/v1/groups/{g.id}/companies/from-suggestion", json=await _sugestao_body([u])
    )

    assert resp.status_code == 409
    await db.refresh(u)
    assert u.company_id == outra.id, "o vínculo antigo fica intacto"
    nomes = (await db.execute(select(Company.name).where(Company.group_id == g.id))).scalars().all()
    assert nomes == ["Outra"], "a empresa nova não pode ter sido criada"


@pytest.mark.asyncio
async def test_recusa_vincular_quem_nao_e_cliente(db, cliente_http):
    g = await _grupo(db)
    tecnico = User(
        name="Tec", email=f"tec-{uuid.uuid4()}@x.com", password="x", role=UserRole.technician
    )
    db.add(tecnico)
    await db.commit()
    await db.refresh(tecnico)

    resp = await cliente_http.post(
        f"/api/v1/groups/{g.id}/companies/from-suggestion", json=await _sugestao_body([tecnico])
    )
    assert resp.status_code == 409


@pytest.mark.asyncio
async def test_recusa_lista_vazia(db, cliente_http):
    """O endpoint serve para vincular; sem ninguém, o caminho é o create normal."""
    g = await _grupo(db)
    resp = await cliente_http.post(
        f"/api/v1/groups/{g.id}/companies/from-suggestion",
        json={"name": "Acme", "cnpj": CNPJ_DIGITOS, "client_ids": []},
    )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_grupo_inexistente_da_404(db, cliente_http):
    u = await _cliente(db, company_name="Acme", cnpj=CNPJ_DIGITOS)
    resp = await cliente_http.post(
        f"/api/v1/groups/{uuid.uuid4()}/companies/from-suggestion",
        json=await _sugestao_body([u]),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_sugestao_traz_os_clientes_para_o_admin_conferir(db, cliente_http):
    """
    A prévia. Vincular em massa sem ver quem é a ação que ninguém desfaz, e o
    `client_count` sozinho é um número sem nomes.
    """
    await _cliente(db, name="Um", company_name="Acme", cnpj=CNPJ_DIGITOS)
    await _cliente(db, name="Dois", company_name="Acme", cnpj=CNPJ_DIGITOS)

    resp = await cliente_http.get("/api/v1/companies/suggestions")

    sugestao = resp.json()[0]
    assert sugestao["client_count"] == 2
    assert sorted(c["name"] for c in sugestao["clients"]) == ["Dois", "Um"]


# ═══════════════════════════════════════════════════════════════
# Solicitações de vínculo: empresa já cadastrada, contagem, um clique
# ═══════════════════════════════════════════════════════════════
#
# O cliente declara o CNPJ no onboarding e vira uma solicitação; quem decide o
# vínculo é a equipe (o CNPJ é digitado pelo cliente e é público). O que
# mudou foi o caminho: a sugestão diz se a empresa JÁ EXISTE, e em qual grupo,
# e o "Vincular" liga os clientes a ELA, pelo id — sem a equipe precisar
# adivinhar o grupo e sem criar duplicata no grupo errado.


@pytest.mark.asyncio
async def test_sugestao_aponta_a_empresa_ja_cadastrada_com_o_mesmo_cnpj(db, cliente_http):
    g = await _grupo(db, "ACME")
    existente = await _empresa(db, g, name="Acme Logística", cnpj=CNPJ_DIGITOS)
    await _empresa(db, g, name="Outra", cnpj="11444777000161")
    await _cliente(db, company_name="ACME LOGISTICA NORTE", cnpj=CNPJ_DIGITOS)

    sugestao = (await cliente_http.get("/api/v1/companies/suggestions")).json()[0]

    assert sugestao["existing_companies"] == [
        {
            "id": str(existente.id),
            "name": "Acme Logística",
            "group_id": str(g.id),
            "group_name": "ACME",
        }
    ]


@pytest.mark.asyncio
async def test_sugestao_sem_empresa_cadastrada_traz_lista_vazia(db, cliente_http):
    await _cliente(db, company_name="Acme", cnpj=CNPJ_DIGITOS)
    await _cliente(db, name="Sem CNPJ", company_name="Beta")

    sugestoes = (await cliente_http.get("/api/v1/companies/suggestions")).json()

    assert [s["existing_companies"] for s in sugestoes] == [[], []]


@pytest.mark.asyncio
async def test_contagem_de_solicitacoes_usa_o_criterio_das_sugestoes(db, cliente_http):
    g = await _grupo(db)
    empresa = await _empresa(db, g)
    await _cliente(db, company_name="Acme", cnpj=CNPJ_DIGITOS)
    await _cliente(db, company_name="Acme", cnpj=CNPJ_DIGITOS)
    await _cliente(db, company_name="Beta")
    # Não contam: já vinculado, inativo, sem empresa declarada.
    await _cliente(db, company_name="Acme", cnpj=CNPJ_DIGITOS, company_id=empresa.id)
    await _cliente(db, company_name="Acme", status=UserStatus.inactive)
    await _cliente(db)

    resp = await cliente_http.get("/api/v1/companies/suggestions/count")

    assert resp.status_code == 200
    assert resp.json() == {"pending_clients": 3}
    sugestoes = (await cliente_http.get("/api/v1/companies/suggestions")).json()
    assert sum(s["client_count"] for s in sugestoes) == 3, "o número do menu e a lista concordam"


@pytest.mark.asyncio
async def test_vincular_sugeridos_aceita_empresa_antiga_com_mascara(db, cliente_http):
    g = await _grupo(db)
    antiga = await _empresa(db, g, name="Acme Logística", cnpj="11.222.333/0001-81")
    u = await _cliente(db, company_name="Acme", cnpj=CNPJ_DIGITOS)
    resp = await cliente_http.post(
        f"/api/v1/groups/{g.id}/companies/{antiga.id}/link-suggested",
        json={"client_ids": [str(u.id)]},
    )
    assert resp.status_code == 201
    await db.refresh(u)
    assert u.company_id == antiga.id


@pytest.mark.asyncio
async def test_criar_da_sugestao_reaproveita_empresa_antiga_com_mascara(db, cliente_http):
    g = await _grupo(db)
    antiga = await _empresa(db, g, name="Acme", cnpj="11.222.333/0001-81")
    u = await _cliente(db, company_name="Acme", cnpj=CNPJ_DIGITOS)
    resp = await cliente_http.post(
        f"/api/v1/groups/{g.id}/companies/from-suggestion", json=await _sugestao_body([u])
    )
    assert resp.status_code == 201
    corpo = resp.json()
    assert corpo["company_created"] is False
    assert corpo["company"]["id"] == str(antiga.id)
    total = (await db.execute(select(func.count()).select_from(Company))).scalar_one()
    assert total == 1


@pytest.mark.asyncio
async def test_vincular_sugeridos_liga_os_clientes_a_empresa_existente(db, cliente_http):
    g = await _grupo(db)
    existente = await _empresa(db, g, name="Acme Logística", cnpj=CNPJ_DIGITOS)
    u1 = await _cliente(db, name="Um", company_name="ACME LOGISTICA NORTE", cnpj=CNPJ_DIGITOS)
    u2 = await _cliente(db, name="Dois", company_name="Acme", cnpj=CNPJ_DIGITOS)

    resp = await cliente_http.post(
        f"/api/v1/groups/{g.id}/companies/{existente.id}/link-suggested",
        json={"client_ids": [str(u1.id), str(u2.id)]},
    )

    # Este arquivo cai raramente (uma vez em ~230 rodadas), cada vez num teste
    # diferente, e o motivo nunca ficou registrado: o corpo da resposta diz.
    assert resp.status_code == 201, resp.text
    corpo = resp.json()
    assert corpo["company_created"] is False
    assert corpo["company"]["id"] == str(existente.id)
    for u in (u1, u2):
        await db.refresh(u)
        assert u.company_id == existente.id
    registros = await _auditorias(db)
    assert {(r.action, r.entity_id) for r in registros} == {
        (AuditAction.assign, u1.id),
        (AuditAction.assign, u2.id),
    }
    assert (await cliente_http.get("/api/v1/companies/suggestions/count")).json() == {
        "pending_clients": 0
    }
    empresas = (await db.execute(select(Company))).scalars().all()
    assert len(empresas) == 1, "vincular não cria empresa"


@pytest.mark.asyncio
async def test_vincular_sugeridos_recusa_quem_declarou_outro_cnpj(db, cliente_http):
    """O botão promete "empresa já cadastrada com este CNPJ" — e só isso."""
    g = await _grupo(db)
    existente = await _empresa(db, g, name="Acme", cnpj=CNPJ_DIGITOS)
    certo = await _cliente(db, company_name="Acme", cnpj=CNPJ_DIGITOS)
    errado = await _cliente(db, company_name="Outra", cnpj="11444777000161")

    resp = await cliente_http.post(
        f"/api/v1/groups/{g.id}/companies/{existente.id}/link-suggested",
        json={"client_ids": [str(certo.id), str(errado.id)]},
    )

    assert resp.status_code == 409
    for u in (certo, errado):
        await db.refresh(u)
        assert u.company_id is None, "recusa é de tudo"
    assert await _auditorias(db) == []


@pytest.mark.asyncio
async def test_vincular_sugeridos_recusa_cliente_que_ja_tem_empresa(db, cliente_http):
    g = await _grupo(db)
    existente = await _empresa(db, g, name="Acme", cnpj=CNPJ_DIGITOS)
    outra = await _empresa(db, g, name="Outra")
    u = await _cliente(db, company_name="Acme", cnpj=CNPJ_DIGITOS, company_id=outra.id)

    resp = await cliente_http.post(
        f"/api/v1/groups/{g.id}/companies/{existente.id}/link-suggested",
        json={"client_ids": [str(u.id)]},
    )

    assert resp.status_code == 409
    await db.refresh(u)
    assert u.company_id == outra.id


@pytest.mark.asyncio
async def test_vincular_sugeridos_com_empresa_de_outro_grupo_da_404(db, cliente_http):
    g1 = await _grupo(db, "G1")
    g2 = await _grupo(db, "G2")
    existente = await _empresa(db, g1, name="Acme", cnpj=CNPJ_DIGITOS)
    u = await _cliente(db, company_name="Acme", cnpj=CNPJ_DIGITOS)

    resp = await cliente_http.post(
        f"/api/v1/groups/{g2.id}/companies/{existente.id}/link-suggested",
        json={"client_ids": [str(u.id)]},
    )

    assert resp.status_code == 404
    await db.refresh(u)
    assert u.company_id is None


@pytest.mark.asyncio
async def test_tecnico_tambem_ve_e_vincula_as_solicitacoes(db):
    """Quem mais usa a tela de Grupos é o técnico: as solicitações são dele também."""
    tecnico = User(
        name="Tec",
        email=f"tec-{uuid.uuid4()}@x.com",
        password="x",
        role=UserRole.technician,
        status=UserStatus.active,
    )
    db.add(tecnico)
    await db.commit()
    await db.refresh(tecnico)
    g = await _grupo(db)
    existente = await _empresa(db, g, name="Acme", cnpj=CNPJ_DIGITOS)
    u = await _cliente(db, company_name="Acme", cnpj=CNPJ_DIGITOS)

    async def _get_db():
        yield db

    async def _eu():
        return tecnico

    app.dependency_overrides[get_db] = _get_db
    app.dependency_overrides[get_current_user] = _eu
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            assert (await c.get("/api/v1/companies/suggestions/count")).json() == {
                "pending_clients": 1
            }
            assert (await c.get("/api/v1/companies/suggestions")).status_code == 200
            resp = await c.post(
                f"/api/v1/groups/{g.id}/companies/{existente.id}/link-suggested",
                json={"client_ids": [str(u.id)]},
            )
    finally:
        app.dependency_overrides.clear()

    assert resp.status_code == 201
    await db.refresh(u)
    assert u.company_id == existente.id


# ── Limpar campo opcional do grupo ────────────────────────────
#
# Mesmo defeito que a agenda tinha (`f8e9554`): `is not None` não distingue
# "campo ausente" de "campo enviado como nulo", então o nulo que o front manda
# ao limpar o campo era ignorado e o texto antigo reaparecia.


@pytest.mark.asyncio
async def test_descricao_nula_apaga_a_descricao_do_grupo(db, cliente_http):
    g = await _grupo(db)
    g.description = "texto antigo"
    await db.commit()

    resposta = await cliente_http.put(f"/api/v1/groups/{g.id}", json={"description": None})

    assert resposta.status_code == 200
    await db.refresh(g)
    assert g.description is None


@pytest.mark.asyncio
async def test_notas_nulas_apagam_as_notas_do_grupo(db, cliente_http):
    g = await _grupo(db)
    g.notes = "nota antiga"
    await db.commit()

    resposta = await cliente_http.put(f"/api/v1/groups/{g.id}", json={"notes": None})

    assert resposta.status_code == 200
    await db.refresh(g)
    assert g.notes is None


@pytest.mark.asyncio
async def test_campo_ausente_nao_e_apagado(db, cliente_http):
    """O que separa PATCH de PUT: não enviar não é o mesmo que enviar nulo.

    Sem esta distinção, atualizar só o nome limparia descrição e notas junto.
    """
    g = await _grupo(db)
    g.description = "fica"
    g.notes = "fica também"
    await db.commit()

    resposta = await cliente_http.put(f"/api/v1/groups/{g.id}", json={"name": "Nome Novo"})

    assert resposta.status_code == 200
    await db.refresh(g)
    assert g.name == "Nome Novo"
    assert g.description == "fica"
    assert g.notes == "fica também"


@pytest.mark.asyncio
async def test_nulo_no_nome_continua_ignorado(db, cliente_http):
    """`name` é NOT NULL: aceitar nulo trocaria o bug por erro de integridade.

    Este teste reprova quem "uniformizar" os três campos com `model_fields_set`.
    """
    g = await _grupo(db, nome="Nome Original")

    resposta = await cliente_http.put(f"/api/v1/groups/{g.id}", json={"name": None})

    assert resposta.status_code == 200
    await db.refresh(g)
    assert g.name == "Nome Original"


# ═══════════════════════════════════════════════════════════════
# POST /groups/from-suggestion — grupo, empresa e vínculo de uma vez
# ═══════════════════════════════════════════════════════════════
#
# Quando a empresa do cliente ainda não tem grupo, a equipe cria o grupo na
# própria solicitação. Uma rota só, numa transação: duas chamadas (criar o
# grupo e depois o from-suggestion) deixariam um grupo vazio num 409.


async def _post_como(db, papel: UserRole, url: str, corpo: dict):
    pessoa = User(
        name=f"Pessoa {papel.value}",
        email=f"{papel.value}-{uuid.uuid4()}@x.com",
        password="x",
        role=papel,
        status=UserStatus.active,
    )
    db.add(pessoa)
    await db.commit()
    await db.refresh(pessoa)

    async def _get_db():
        yield db

    async def _eu():
        return pessoa

    app.dependency_overrides[get_db] = _get_db
    app.dependency_overrides[get_current_user] = _eu
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            return await c.post(url, json=corpo)
    finally:
        app.dependency_overrides.clear()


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
    assert sorted(c["name"] for c in corpo["linked_clients"]) == ["Dois", "Um"]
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


@pytest.mark.asyncio
async def test_grupo_da_sugestao_e_do_tecnico_e_nao_do_cliente(db):
    u = await _cliente(db, company_name="Acme", cnpj=CNPJ_DIGITOS)
    url = "/api/v1/groups/from-suggestion"
    negado = await _post_como(
        db, UserRole.client, url, await _sugestao_body([u], group_name="Acme")
    )
    assert negado.status_code == 403
    aceito = await _post_como(
        db, UserRole.technician, url, await _sugestao_body([u], group_name="Acme")
    )
    assert aceito.status_code == 201


# ── Nome de grupo repetido também no "Novo grupo" (+) e no renomear ──
# Decidido em 24/12/2026. Os repetidos que já existem ficam como estão.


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
    assert resp.json()["detail"] == 'Já existe um grupo chamado "Padarias".'
    await db.refresh(g)
    assert g.name == "Mercados"


@pytest.mark.asyncio
async def test_renomear_o_proprio_grupo_so_na_caixa_passa(db, cliente_http):
    g = await _grupo(db, "padarias")
    resp = await cliente_http.put(f"/api/v1/groups/{g.id}", json={"name": "Padarias"})
    assert resp.status_code == 200
    assert resp.json()["name"] == "Padarias"


@pytest.mark.asyncio
async def test_grupo_antigo_com_nome_repetido_ainda_muda_a_descricao(db, cliente_http):
    # Os repetidos que já existem ficam como estão: o formulário de editar
    # manda o nome junto, e o nome de sempre não pode travar a descrição.
    await _grupo(db, "Padarias")
    g = await _grupo(db, "Padarias")
    resp = await cliente_http.put(
        f"/api/v1/groups/{g.id}", json={"name": "Padarias", "description": "Rede do Recife"}
    )
    assert resp.status_code == 200
    await db.refresh(g)
    assert g.description == "Rede do Recife"
