"""
Tests for Product and Equipment CRUD endpoints.
DB and Redis fully mocked.
"""

import uuid
from datetime import UTC, datetime
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app
from app.models.models import Equipment, UserRole, UserStatus
from app.routers.products import _serie_normalizada

# ── Fake Redis ────────────────────────────────────────────────


class _FakeRedis:
    def __init__(self):
        self._store: dict = {}

    async def setex(self, k, t, v):
        self._store[k] = v

    async def get(self, k):
        return self._store.get(k)

    async def delete(self, k):
        self._store.pop(k, None)

    async def exists(self, k):
        return 1 if k in self._store else 0


_redis = _FakeRedis()


async def _get_redis():
    return _redis


# ── Mock builders ─────────────────────────────────────────────

_NOW = datetime.now(UTC)
_PRODUCT_ID = uuid.uuid4()
_EQUIP_ID = uuid.uuid4()


def _mock_user(role=UserRole.admin):
    u = MagicMock()
    u.id = uuid.uuid4()
    u.email = f"{role.value}@test.com"
    u.role = role
    u.status = UserStatus.active
    return u


def _mock_product(name="Titan", is_active=True):
    p = MagicMock()
    p.id = _PRODUCT_ID
    p.name = name
    p.description = "Bafômetro Titan"
    p.version = None
    p.is_active = is_active
    p.created_at = _NOW
    p.updated_at = _NOW
    return p


def _mock_equipment(serial=None):
    e = MagicMock()
    e.id = _EQUIP_ID
    e.product_id = _PRODUCT_ID
    e.name = "Titan #001"
    e.serial_number = serial or "SN-001"
    e.model = "TN-X"
    e.description = None
    e.location = None
    e.owner_id = None
    e.is_active = True
    e.created_at = _NOW
    e.updated_at = _NOW
    # Dados do dono, preenchidos só na listagem de admin
    e.owner_name = None
    e.owner_email = None
    e.company_name = None
    e.company_cnpj = None
    # Só a equipe recebe; no ORM não são colunas, e o MagicMock inventaria um
    # valor para qualquer atributo que não fosse fixado aqui.
    e.product_name = None
    e.linked_company_id = None
    e.linked_company_name = None
    # ECE-01: campos que o router preenche; no mock precisam existir como None,
    # senão o `from_attributes` os lê como MagicMock.
    e.equipment_company_id = None
    e.equipment_company_name = None
    e.no_company_by_decision = None
    e.is_mine = None
    e.company_id = None
    e.sem_empresa_por_decisao = False
    return e


_ADMIN = _mock_user(UserRole.admin)
_CLIENT = _mock_user(UserRole.client)


# ── DB session factory ────────────────────────────────────────


def _db(lookup=None, count=0):
    """Single-value mock: scalar_one_or_none returns `lookup`, scalar_one returns `count`."""

    async def _execute(*args, **kwargs):
        result = MagicMock()
        result.scalar_one_or_none.return_value = lookup
        result.scalar_one.return_value = count
        result.scalars.return_value.all.return_value = [lookup] if lookup else []
        return result

    session = AsyncMock()
    session.execute = _execute
    session.add = MagicMock()
    session.commit = AsyncMock()
    session.refresh = AsyncMock()
    return session


def _db_override(lookup=None, count=0):
    session = _db(lookup, count)

    async def _gen():
        yield session

    return _gen


# ── Fixture helpers ───────────────────────────────────────────


@pytest.fixture(autouse=True)
def _clear():
    yield
    app.dependency_overrides.clear()


@pytest.fixture()
def patch_redis():
    with patch("app.core.security.get_redis", new=_get_redis):
        yield


def _override_user(user):
    from app.core.security import get_current_user

    async def _u():
        return user

    app.dependency_overrides[get_current_user] = _u


# ═══════════════════════════════════════════════════════════════
# PRODUCT TESTS
# ═══════════════════════════════════════════════════════════════


@pytest.mark.asyncio
async def test_create_product_as_admin(patch_redis):
    from app.core.database import get_db

    app.dependency_overrides[get_db] = _db_override(None)  # name not found
    _override_user(_ADMIN)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post("/api/v1/products", json={"name": "Titan"})
    assert resp.status_code == 201
    assert resp.json()["name"] == "Titan"


@pytest.mark.asyncio
async def test_create_product_as_client_forbidden(patch_redis):
    from app.core.database import get_db

    app.dependency_overrides[get_db] = _db_override(None)
    _override_user(_CLIENT)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post("/api/v1/products", json={"name": "Titan"})
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_create_product_duplicate_name(patch_redis):
    from app.core.database import get_db

    app.dependency_overrides[get_db] = _db_override(_mock_product())  # name exists
    _override_user(_ADMIN)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post("/api/v1/products", json={"name": "Titan"})
    assert resp.status_code == 409


@pytest.mark.asyncio
async def test_list_products(patch_redis):
    from app.core.database import get_db

    app.dependency_overrides[get_db] = _db_override(_mock_product(), count=1)
    _override_user(_CLIENT)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get("/api/v1/products")
    assert resp.status_code == 200
    data = resp.json()
    assert "items" in data
    assert data["total"] == 1


@pytest.mark.asyncio
async def test_get_product(patch_redis):
    from app.core.database import get_db

    product = _mock_product()
    app.dependency_overrides[get_db] = _db_override(product)
    _override_user(_CLIENT)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get(f"/api/v1/products/{_PRODUCT_ID}")
    assert resp.status_code == 200
    assert resp.json()["name"] == "Titan"


@pytest.mark.asyncio
async def test_get_product_not_found(patch_redis):
    from app.core.database import get_db

    app.dependency_overrides[get_db] = _db_override(None)
    _override_user(_CLIENT)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get(f"/api/v1/products/{uuid.uuid4()}")
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_update_product_as_admin(patch_redis):
    from app.core.database import get_db

    product = _mock_product()
    app.dependency_overrides[get_db] = _db_override(product)
    _override_user(_ADMIN)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.patch(f"/api/v1/products/{_PRODUCT_ID}", json={"version": "2.0"})
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_delete_product_soft(patch_redis):
    from app.core.database import get_db

    product = _mock_product()
    app.dependency_overrides[get_db] = _db_override(product)
    _override_user(_ADMIN)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.delete(f"/api/v1/products/{_PRODUCT_ID}")
    assert resp.status_code == 204


# ═══════════════════════════════════════════════════════════════
# EQUIPMENT TESTS
# ═══════════════════════════════════════════════════════════════


@pytest.mark.asyncio
async def test_create_equipment_as_admin(patch_redis):
    from app.core.database import get_db

    product = _mock_product()

    # execute calls: 1) trava do ator (ECE-01), 2) product lookup, 3) serial number check
    call_seq = [None, product, None]
    idx = 0

    async def _execute(*args, **kwargs):
        nonlocal idx
        val = call_seq[idx] if idx < len(call_seq) else None
        idx += 1
        result = MagicMock()
        result.scalar_one_or_none.return_value = val
        result.scalar_one.return_value = 0
        result.scalars.return_value.all.return_value = []
        return result

    session = AsyncMock()
    session.execute = _execute
    session.add = MagicMock()
    session.commit = AsyncMock()
    session.refresh = AsyncMock()

    async def _gen():
        yield session

    app.dependency_overrides[get_db] = _gen
    _override_user(_ADMIN)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(
            f"/api/v1/products/{_PRODUCT_ID}/equipments",
            json={"name": "Titan #001", "serial_number": "SN-001"},
        )
    assert resp.status_code == 201
    assert resp.json()["name"] == "Titan #001"


@pytest.mark.asyncio
async def test_tecnico_cria_equipamento_pela_tela_da_equipe(patch_redis):
    """A pergunta "técnico pode criar equipamento?" tem resposta: sim, como o admin."""
    from app.core.database import get_db

    gen = _db_tabela_equipamentos([], product=_mock_product())
    app.dependency_overrides[get_db] = gen
    _override_user(_mock_user(UserRole.technician))

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(
            f"/api/v1/products/{_PRODUCT_ID}/equipments",
            json={"name": "Titan #010", "serial_number": "SN-010"},
        )

    assert resp.status_code == 201, resp.text
    assert resp.json()["name"] == "Titan #010"
    criados = [c.args[0] for c in gen.session.add.call_args_list]
    assert any(isinstance(o, Equipment) for o in criados)
    # Entregue à sessão E confirmado: sem o commit, o 201 mentiria.
    gen.session.commit.assert_awaited()


@pytest.mark.asyncio
async def test_cliente_e_recusado_no_cadastro_da_equipe(patch_redis):
    """O cliente cadastra o PRÓPRIO aparelho por /equipment/my; o endpoint da equipe é 403.

    Recusa de papel: sai antes de olhar produto ou série, e nada é gravado.
    """
    from app.core.database import get_db

    gen = _db_tabela_equipamentos([], product=_mock_product())
    app.dependency_overrides[get_db] = gen
    _override_user(_CLIENT)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(
            f"/api/v1/products/{_PRODUCT_ID}/equipments",
            json={"name": "Titan #011", "serial_number": "SN-011", "owner_id": str(_CLIENT.id)},
        )

    assert resp.status_code == 403, resp.text
    gen.session.add.assert_not_called()
    gen.session.commit.assert_not_called()


@pytest.mark.asyncio
async def test_create_equipment_duplicate_serial(patch_redis):
    from app.core.database import get_db

    product = _mock_product()
    existing_equip = _mock_equipment("SN-001")

    # A primeira consulta é a trava do ator (ECE-01), que não devolve linha aqui.
    call_seq = [None, product, existing_equip]
    idx = 0

    async def _execute(*args, **kwargs):
        nonlocal idx
        val = call_seq[idx] if idx < len(call_seq) else None
        idx += 1
        result = MagicMock()
        result.scalar_one_or_none.return_value = val
        result.scalar_one.return_value = 0
        return result

    session = AsyncMock()
    session.execute = _execute
    session.add = MagicMock()
    session.commit = AsyncMock()

    async def _gen():
        yield session

    app.dependency_overrides[get_db] = _gen
    _override_user(_ADMIN)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(
            f"/api/v1/products/{_PRODUCT_ID}/equipments",
            json={"name": "Titan #002", "serial_number": "SN-001"},
        )
    assert resp.status_code == 409


@pytest.mark.asyncio
async def test_list_equipments(patch_redis):
    from app.core.database import get_db

    product = _mock_product()
    equip = _mock_equipment()

    call_seq = [product, equip]
    idx = 0

    async def _execute(*args, **kwargs):
        nonlocal idx
        val = call_seq[idx] if idx < len(call_seq) else None
        idx += 1
        result = MagicMock()
        result.scalar_one_or_none.return_value = val
        result.scalar_one.return_value = 1
        result.scalars.return_value.all.return_value = [equip] if val == product else []
        return result

    session = AsyncMock()
    session.execute = _execute

    async def _gen():
        yield session

    app.dependency_overrides[get_db] = _gen
    _override_user(_CLIENT)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get(f"/api/v1/products/{_PRODUCT_ID}/equipments")
    assert resp.status_code == 200
    assert "items" in resp.json()


@pytest.mark.asyncio
async def test_get_equipment(patch_redis):
    # Ator staff: equipamento sem dono não é mais visível ao cliente — ver os
    # testes de escopo por dono no fim do arquivo
    from app.core.database import get_db

    equip = _mock_equipment()
    app.dependency_overrides[get_db] = _db_override(equip)
    _override_user(_ADMIN)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get(f"/api/v1/equipments/{_EQUIP_ID}")
    assert resp.status_code == 200
    assert resp.json()["serial_number"] == "SN-001"


@pytest.mark.asyncio
async def test_delete_equipment_soft(patch_redis):
    from app.core.database import get_db

    equip = _mock_equipment()
    app.dependency_overrides[get_db] = _db_override(equip)
    _override_user(_ADMIN)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.delete(f"/api/v1/equipments/{_EQUIP_ID}")
    assert resp.status_code == 204


# ═══════════════════════════════════════════════════════════════
# ESCOPO POR DONO — o cliente só enxerga o próprio equipamento
# ═══════════════════════════════════════════════════════════════
#
# Sem esse escopo, qualquer autenticado lia equipamento (com número de série)
# de qualquer outro cliente. Staff (admin/técnico) continua vendo tudo, porque
# precisa para dar suporte.


def _db_capturando_queries(product, equipments, count=1):
    """
    Mock de sessão que registra as queries emitidas.

    O banco é mockado, então um `.where()` a mais não muda o resultado — para a
    listagem, a prova do escopo é a query emitida conter o filtro por dono.

    O resultado é o mesmo para toda chamada: cada consumidor lê só o campo que
    lhe interessa (`scalar_one_or_none` para o produto, `scalar_one` para a
    contagem, `scalars().all()` para as linhas), então não é preciso acertar a
    ordem das chamadas — e o teste não quebra se o endpoint passar a consultar
    em outra sequência.
    """
    queries: list[str] = []

    async def _execute(stmt, *args, **kwargs):
        queries.append(str(stmt))
        result = MagicMock()
        result.scalar_one_or_none.return_value = product
        result.scalar_one.return_value = count
        result.scalars.return_value.all.return_value = equipments
        return result

    session = AsyncMock()
    session.execute = _execute

    async def _gen():
        yield session

    return _gen, queries


@pytest.mark.asyncio
async def test_client_listing_is_scoped_to_own_equipment(patch_redis):
    """Cliente listando equipamentos de um produto: a query filtra pelo dono."""
    from app.core.database import get_db

    gen, queries = _db_capturando_queries(_mock_product(), [_mock_equipment()])
    app.dependency_overrides[get_db] = gen
    _override_user(_CLIENT)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get(f"/api/v1/products/{_PRODUCT_ID}/equipments")

    assert resp.status_code == 200
    # `equipments.owner_id` sozinho apareceria na lista de colunas do SELECT;
    # o que prova o escopo é a comparação no WHERE
    assert any("equipments.owner_id =" in q for q in queries), (
        "a listagem do cliente precisa filtrar por owner_id — sem isso ele vê "
        "equipamento de outros clientes"
    )


@pytest.mark.asyncio
async def test_staff_listing_is_not_scoped(patch_redis):
    """Admin e técnico continuam vendo o parque inteiro."""
    from app.core.database import get_db

    gen, queries = _db_capturando_queries(_mock_product(), [_mock_equipment()])
    app.dependency_overrides[get_db] = gen
    _override_user(_ADMIN)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get(f"/api/v1/products/{_PRODUCT_ID}/equipments")

    assert resp.status_code == 200
    assert not any("equipments.owner_id =" in q for q in queries)


@pytest.mark.asyncio
async def test_client_cannot_get_other_owners_equipment(patch_redis):
    """
    Equipamento de outro cliente devolve 404, mesmo sabendo o UUID.

    404 e não 403: o 403 confirmava que aquele id existe. Como o objetivo da
    correção era justamente fechar oráculos de existência, distinguir "não é
    seu" de "não existe" entregava de graça o que o resto da mudança tirou.
    """
    from app.core.database import get_db

    equip = _mock_equipment()
    equip.owner_id = uuid.uuid4()  # de outra pessoa
    app.dependency_overrides[get_db] = _db_override(equip)
    _override_user(_CLIENT)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get(f"/api/v1/equipments/{_EQUIP_ID}")

    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_client_cannot_get_ownerless_equipment(patch_redis):
    """
    Equipamento sem dono também é negado ao cliente (fail closed).

    Mesmo critério do /equipment/my, que só devolve o que é dele.
    """
    from app.core.database import get_db

    equip = _mock_equipment()
    equip.owner_id = None
    app.dependency_overrides[get_db] = _db_override(equip)
    _override_user(_CLIENT)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get(f"/api/v1/equipments/{_EQUIP_ID}")

    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_client_can_get_own_equipment(patch_redis):
    """O próprio equipamento continua acessível — a correção não pode atrapalhar."""
    from app.core.database import get_db

    equip = _mock_equipment()
    equip.owner_id = _CLIENT.id
    app.dependency_overrides[get_db] = _db_override(equip)
    _override_user(_CLIENT)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get(f"/api/v1/equipments/{_EQUIP_ID}")

    assert resp.status_code == 200
    assert resp.json()["serial_number"] == "SN-001"


@pytest.mark.asyncio
async def test_ownership_refusal_message_is_the_same_everywhere(patch_redis):
    """
    Os três pontos que recusam equipamento alheio falam a mesma língua.

    O check de dono estava copiado inline em três lugares do arquivo, e a cópia
    mais nova respondia com uma mensagem diferente das outras duas — o mesmo
    "não é seu" chegava ao usuário de dois jeitos.
    """
    from app.core.database import get_db

    equip = _mock_equipment()
    equip.owner_id = uuid.uuid4()  # de outra pessoa

    async def _detalhe(metodo: str, url: str, **kwargs) -> str:
        app.dependency_overrides[get_db] = _db_override(equip)
        _override_user(_CLIENT)
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            resp = await getattr(c, metodo)(url, **kwargs)
        assert resp.status_code == 404, resp.text
        return resp.json()["detail"]

    mensagens = {
        await _detalhe("get", f"/api/v1/equipments/{_EQUIP_ID}"),
        await _detalhe("patch", f"/api/v1/equipment/my/{_EQUIP_ID}", json={"name": "Outro nome"}),
        await _detalhe("delete", f"/api/v1/equipment/my/{_EQUIP_ID}"),
    }

    assert len(mensagens) == 1, f"mensagens divergentes para a mesma recusa: {mensagens}"


@pytest.mark.asyncio
async def test_staff_can_get_any_equipment(patch_redis):
    """Técnico abre equipamento de qualquer cliente — é o trabalho dele."""
    from app.core.database import get_db

    equip = _mock_equipment()
    equip.owner_id = uuid.uuid4()
    app.dependency_overrides[get_db] = _db_override(equip)
    _override_user(_mock_user(UserRole.technician))

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get(f"/api/v1/equipments/{_EQUIP_ID}")

    assert resp.status_code == 200


# ═══════════════════════════════════════════════════════════════
# ATRIBUIÇÃO DE DONO PELO STAFF
# ═══════════════════════════════════════════════════════════════
#
# Sem isto o equipamento cadastrado pela tela de Produtos nascia órfão e assim
# ficava: nenhum endpoint atribuía dono depois, então o cliente real não via o
# aparelho na listagem, era barrado no GET, não conseguia abrir chamado para
# ele e nem recadastrar (o número de série já estava tomado).
#
# O dono só pode ser atribuído pelos endpoints de STAFF. O schema é separado de
# propósito: se `owner_id` entrasse no `EquipmentCreate`/`EquipmentUpdate`
# compartilhado, o cliente passaria a mexer no dono pelos `/equipment/my`.


def _e_trava(texto: str) -> bool:
    """A consulta é uma das travas de linha da ECE-01, não uma busca.

    O compilador genérico escreve `FOR UPDATE` para qualquer modo; o que chega
    ao PostgreSQL é `FOR KEY SHARE` (conferido em
    `test_empresa_do_equipamento_postgres.py`).
    """
    return texto.rstrip().endswith("for update")


def _db_por_entidade(**por_tabela):
    """
    Sessão que responde de acordo com a tabela consultada.

    Um mesmo endpoint faz várias consultas (produto, série duplicada, dono), e
    o mock de valor único devolvia a mesma linha para todas. Despachar pelo
    nome da tabela no SQL é independente da ordem das chamadas — mock por
    índice quebra a cada consulta nova.
    """

    def _para(stmt):
        texto = str(stmt).lower()
        # As travas da ECE-01 (`FOR KEY SHARE` na conta, lendo `company_id`)
        # devolvem o vínculo oficial, não a linha: aqui, ninguém tem empresa.
        if _e_trava(texto):
            return None
        for tabela, valor in por_tabela.items():
            if f"from {tabela}" in texto:
                return valor
        return None

    async def _execute(stmt, *args, **kwargs):
        encontrado = _para(stmt)
        result = MagicMock()
        result.scalar_one_or_none.return_value = encontrado
        result.scalar_one.return_value = 0
        result.scalars.return_value.all.return_value = [encontrado] if encontrado else []
        return result

    session = AsyncMock()
    session.execute = _execute
    session.add = MagicMock()
    session.commit = AsyncMock()
    session.refresh = AsyncMock()

    async def _gen():
        yield session

    return _gen


@pytest.mark.asyncio
async def test_staff_can_assign_owner_on_create(patch_redis):
    """Admin cadastra o equipamento já vinculado ao cliente dono."""
    from app.core.database import get_db

    dono = _mock_user(UserRole.client)
    app.dependency_overrides[get_db] = _db_por_entidade(
        products=_mock_product(), equipments=None, users=dono
    )
    _override_user(_ADMIN)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(
            f"/api/v1/products/{_PRODUCT_ID}/equipments",
            json={"name": "Titan #002", "owner_id": str(dono.id)},
        )

    assert resp.status_code == 201, resp.text
    # Sem gravar o owner_id o equipamento nasce órfão e fica invisível ao cliente.
    assert resp.json()["owner_id"] == str(dono.id), "o dono informado não foi gravado"


@pytest.mark.asyncio
async def test_staff_create_without_owner_still_works(patch_redis):
    """`owner_id` é opcional: o cadastro sem dono continua valendo."""
    from app.core.database import get_db

    app.dependency_overrides[get_db] = _db_por_entidade(products=_mock_product(), equipments=None)
    _override_user(_ADMIN)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(
            f"/api/v1/products/{_PRODUCT_ID}/equipments", json={"name": "Titan #003"}
        )

    assert resp.status_code == 201, resp.text
    assert resp.json()["owner_id"] is None


@pytest.mark.asyncio
async def test_staff_cannot_assign_owner_that_does_not_exist(patch_redis):
    """UUID que não é de ninguém não pode virar dono."""
    from app.core.database import get_db

    app.dependency_overrides[get_db] = _db_por_entidade(
        products=_mock_product(), equipments=None, users=None
    )
    _override_user(_ADMIN)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(
            f"/api/v1/products/{_PRODUCT_ID}/equipments",
            json={"name": "Titan #004", "owner_id": str(uuid.uuid4())},
        )

    assert resp.status_code == 400, resp.text


@pytest.mark.asyncio
async def test_staff_cannot_assign_owner_that_is_not_a_client(patch_redis):
    """
    Só cliente é dono de equipamento.

    Apontar o dono para um técnico faria o equipamento sumir do parque de todo
    mundo: o filtro por dono da listagem só devolve o que é do cliente.
    """
    from app.core.database import get_db

    tecnico = _mock_user(UserRole.technician)
    app.dependency_overrides[get_db] = _db_por_entidade(
        products=_mock_product(), equipments=None, users=tecnico
    )
    _override_user(_ADMIN)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(
            f"/api/v1/products/{_PRODUCT_ID}/equipments",
            json={"name": "Titan #005", "owner_id": str(tecnico.id)},
        )

    assert resp.status_code == 400, resp.text


@pytest.mark.asyncio
async def test_staff_can_assign_owner_on_update(patch_redis):
    """O equipamento já cadastrado sem dono pode ser corrigido pelo PATCH de staff."""
    from app.core.database import get_db

    dono = _mock_user(UserRole.client)
    equip = _mock_equipment()
    equip.owner_id = None
    # Tabela emulada, e não o mock por tabela: atribuir dono valida o par
    # (dono novo, serial) e o mock por tabela devolveria o próprio equipamento
    # a essa consulta — um 409 falso. Aqui o dono novo não tem nada.
    app.dependency_overrides[get_db] = _db_tabela_equipamentos(
        [equip], users={dono.id: dono}, por_id=equip
    )
    _override_user(_ADMIN)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.patch(f"/api/v1/equipments/{_EQUIP_ID}", json={"owner_id": str(dono.id)})

    assert resp.status_code == 200, resp.text
    assert equip.owner_id == dono.id


@pytest.mark.asyncio
async def test_staff_update_rejects_owner_that_is_not_a_client(patch_redis):
    """A mesma validação do POST vale no PATCH — senão a porta fica aberta do lado."""
    from app.core.database import get_db

    admin_alvo = _mock_user(UserRole.admin)
    equip = _mock_equipment()
    equip.owner_id = None
    app.dependency_overrides[get_db] = _db_por_entidade(equipments=equip, users=admin_alvo)
    _override_user(_ADMIN)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.patch(
            f"/api/v1/equipments/{_EQUIP_ID}", json={"owner_id": str(admin_alvo.id)}
        )

    assert resp.status_code == 400, resp.text
    assert equip.owner_id is None


# ── O cliente NÃO alcança o owner_id ───────────────────────────
#
# Estes dois são a armadilha do schema compartilhado: se `owner_id` for parar
# no `EquipmentCreate`/`EquipmentUpdate` que os `/equipment/my` também usam, o
# cliente passa a escolher o dono do próprio equipamento — e o segundo teste
# fica vermelho na hora, porque o PATCH aplica o corpo inteiro com `setattr`.


@pytest.mark.asyncio
async def test_client_cannot_set_owner_on_self_service_create(patch_redis):
    """`owner_id` enviado pelo cliente no cadastro próprio é ignorado."""
    from app.core.database import get_db

    outro = uuid.uuid4()
    app.dependency_overrides[get_db] = _db_por_entidade(products=_mock_product(), equipments=None)
    _override_user(_CLIENT)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(
            f"/api/v1/equipment/my?product_id={_PRODUCT_ID}",
            json={"name": "Meu Titan", "serial_number": "SN-DONO", "owner_id": str(outro)},
        )

    assert resp.status_code == 201, resp.text
    # O dono do equipamento criado em /equipment/my é sempre quem fez a chamada.
    assert resp.json()["owner_id"] == str(_CLIENT.id), "o cliente escolheu o dono"


@pytest.mark.asyncio
async def test_client_cannot_set_owner_on_self_service_update(patch_redis):
    """`owner_id` enviado pelo cliente na edição própria não chega ao banco."""
    from app.core.database import get_db

    equip = _mock_equipment()
    equip.owner_id = _CLIENT.id
    app.dependency_overrides[get_db] = _db_por_entidade(equipments=equip)
    _override_user(_CLIENT)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.patch(
            f"/api/v1/equipment/my/{_EQUIP_ID}",
            json={"name": "Outro nome", "owner_id": str(uuid.uuid4())},
        )

    assert resp.status_code == 200, resp.text
    # Transferir o dono pelo /equipment/my daria ao cliente o controle do vínculo.
    assert equip.owner_id == _CLIENT.id, "o owner_id do corpo chegou ao banco"


# ── A recusa não pode denunciar o que existe ──────────────────
#
# Decisão revista: o par 403/"não é seu" + 404/"não existe" dizia ao cliente
# quais ids estão em uso. A consistência com o 403 dos chamados era o argumento
# a favor de manter, e perde — fechar o oráculo aqui não custa nada.


@pytest.mark.asyncio
async def test_refusal_is_indistinguishable_from_not_found(patch_redis):
    """
    A resposta para equipamento alheio é igual, byte a byte, à de inexistente.

    Não basta o status bater: se o texto do detalhe diferisse, a mensagem
    viraria o oráculo que o status deixou de ser.
    """
    from app.core.database import get_db

    alheio = _mock_equipment()
    alheio.owner_id = uuid.uuid4()

    async def _resposta(equipamento):
        app.dependency_overrides[get_db] = _db_override(equipamento)
        _override_user(_CLIENT)
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            return await c.get(f"/api/v1/equipments/{_EQUIP_ID}")

    de_outro = await _resposta(alheio)
    inexistente = await _resposta(None)

    assert de_outro.status_code == inexistente.status_code == 404
    assert de_outro.json() == inexistente.json()


# ═══════════════════════════════════════════════════════════════
# /equipment/my É DO CLIENTE (nos verbos que escrevem)
# ═══════════════════════════════════════════════════════════════
#
# `POST /equipment/my` fazia `owner_id = actor.id` com qualquer perfil
# autenticado, então técnico e admin criavam equipamento pertencente a staff —
# exatamente o estado que o `_valida_dono` recusa com 400 nos endpoints de
# staff. Equipamento assim some da listagem escopada (nenhum cliente o possui)
# e nunca pode ser vinculado a chamado: a mesma regra valia num endpoint e não
# no outro.
#
# A leitura continua aberta de propósito: se algum usuário virou staff depois
# de ter sido cliente, o equipamento antigo dele continua existindo, e negar o
# GET esconderia o que ele já podia ver. Staff sem equipamento recebe lista
# vazia, que é o comportamento de hoje.

_VERBOS_DE_ESCRITA = [
    (
        "post",
        f"/api/v1/equipment/my?product_id={_PRODUCT_ID}",
        {"name": "Titan", "serial_number": "SN-1"},
    ),
    ("patch", f"/api/v1/equipment/my/{_EQUIP_ID}", {"name": "Outro nome"}),
    ("delete", f"/api/v1/equipment/my/{_EQUIP_ID}", None),
]


@pytest.mark.asyncio
@pytest.mark.parametrize(("metodo", "url", "corpo"), _VERBOS_DE_ESCRITA)
@pytest.mark.parametrize("perfil", [UserRole.admin, UserRole.technician])
async def test_staff_cannot_write_through_self_service(patch_redis, metodo, url, corpo, perfil):
    """Admin e técnico são recusados nos três verbos que escrevem."""
    from app.core.database import get_db

    equip = _mock_equipment()
    equip.owner_id = None
    app.dependency_overrides[get_db] = _db_por_entidade(products=_mock_product(), equipments=equip)
    _override_user(_mock_user(perfil))

    kwargs = {"json": corpo} if corpo is not None else {}
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await getattr(c, metodo)(url, **kwargs)

    assert resp.status_code == 403, resp.text


@pytest.mark.asyncio
@pytest.mark.parametrize(("metodo", "url", "corpo"), _VERBOS_DE_ESCRITA)
async def test_client_still_writes_through_self_service(patch_redis, metodo, url, corpo):
    """O cliente continua cadastrando, editando e removendo o próprio parque."""
    from app.core.database import get_db

    equip = _mock_equipment()
    equip.owner_id = _CLIENT.id
    # O cadastro manda série (obrigatória para o cliente), e o mock devolveria
    # este mesmo aparelho na checagem de série repetida — o 409 seria do mock.
    equipamentos = None if metodo == "post" else equip
    app.dependency_overrides[get_db] = _db_por_entidade(
        products=_mock_product(), equipments=equipamentos
    )
    _override_user(_CLIENT)

    kwargs = {"json": corpo} if corpo is not None else {}
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await getattr(c, metodo)(url, **kwargs)

    assert resp.status_code in (200, 201, 204), resp.text


@pytest.mark.asyncio
@pytest.mark.parametrize("perfil", [UserRole.admin, UserRole.technician, UserRole.client])
async def test_self_service_listing_stays_open_to_every_role(patch_redis, perfil):
    """
    A leitura segue aberta a todos os perfis.

    É o que preserva o acesso de quem virou staff depois de ter sido cliente —
    o equipamento antigo continua existindo, e negar o GET esconderia dele o
    que já era seu.
    """
    from app.core.database import get_db

    app.dependency_overrides[get_db] = _db_por_entidade(equipments=None)
    _override_user(_mock_user(perfil))

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get("/api/v1/equipment/my")

    assert resp.status_code == 200, resp.text


# ═══════════════════════════════════════════════════════════════
# FILTRO "SEM DONO" — achar os órfãos para atribuir
# ═══════════════════════════════════════════════════════════════
#
# A atribuição de dono existe desde 3efb0cf, mas para usá-la o staff precisa
# primeiro ACHAR o equipamento órfão — e a listagem é paginada no servidor.
# Filtrar no navegador só varreria a página aberta: com 200 equipamentos e 20
# por página, o órfão da página 7 fica invisível para sempre.


@pytest.mark.asyncio
async def test_staff_listing_without_owner_filters_by_null_owner(patch_redis):
    """`without_owner=true` filtra no banco, não na página."""
    from app.core.database import get_db

    gen, queries = _db_capturando_queries(_mock_product(), [])
    app.dependency_overrides[get_db] = gen
    _override_user(_ADMIN)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get(
            f"/api/v1/products/{_PRODUCT_ID}/equipments", params={"without_owner": "true"}
        )

    assert resp.status_code == 200
    assert any("equipments.owner_id IS NULL" in q for q in queries), (
        "o filtro precisa virar WHERE owner_id IS NULL — filtrar depois de "
        "paginar esconderia o órfão que está fora da página aberta"
    )


@pytest.mark.asyncio
async def test_staff_listing_without_the_flag_lists_everyone(patch_redis):
    """Sem o parâmetro, a listagem continua a mesma — o filtro é opcional."""
    from app.core.database import get_db

    gen, queries = _db_capturando_queries(_mock_product(), [_mock_equipment()])
    app.dependency_overrides[get_db] = gen
    _override_user(_ADMIN)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get(f"/api/v1/products/{_PRODUCT_ID}/equipments")

    assert resp.status_code == 200
    assert not any("equipments.owner_id IS NULL" in q for q in queries)


@pytest.mark.asyncio
async def test_staff_listing_without_owner_false_lists_everyone(patch_redis):
    """`without_owner=false` é o mesmo que não mandar — e não vira IS NOT NULL."""
    from app.core.database import get_db

    gen, queries = _db_capturando_queries(_mock_product(), [_mock_equipment()])
    app.dependency_overrides[get_db] = gen
    _override_user(_ADMIN)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get(
            f"/api/v1/products/{_PRODUCT_ID}/equipments", params={"without_owner": "false"}
        )

    assert resp.status_code == 200
    assert not any("equipments.owner_id IS" in q for q in queries)


@pytest.mark.asyncio
async def test_client_asking_for_ownerless_stays_scoped(patch_redis):
    """
    Cliente pedindo `without_owner=true` não fura o escopo dele.

    O filtro é somado ao escopo por dono, nunca o substitui: a query pede
    owner_id = <cliente> E owner_id IS NULL, que não casa com nada. Se o filtro
    trocasse o escopo, o cliente passaria a enumerar o parque órfão inteiro.
    """
    from app.core.database import get_db

    gen, queries = _db_capturando_queries(_mock_product(), [])
    app.dependency_overrides[get_db] = gen
    _override_user(_CLIENT)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get(
            f"/api/v1/products/{_PRODUCT_ID}/equipments", params={"without_owner": "true"}
        )

    assert resp.status_code == 200
    assert any(
        "equipments.owner_id =" in q for q in queries
    ), "o escopo por dono do cliente não pode sumir quando ele manda o filtro"


@pytest.mark.asyncio
async def test_listing_without_owner_combines_with_the_other_filters(patch_redis):
    """O filtro novo soma com busca e situação — não os substitui."""
    from app.core.database import get_db

    gen, queries = _db_capturando_queries(_mock_product(), [])
    app.dependency_overrides[get_db] = gen
    _override_user(_ADMIN)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.get(
            f"/api/v1/products/{_PRODUCT_ID}/equipments",
            params={"without_owner": "true", "search": "titan", "is_active": "true"},
        )

    assert resp.status_code == 200
    consulta = next(q for q in queries if "equipments.owner_id IS NULL" in q)
    assert "lower(equipments.name) LIKE" in consulta
    assert "equipments.is_active =" in consulta


# ═══════════════════════════════════════════════════════════════
# NÚMERO DE SÉRIE ÚNICO POR DONO
# ═══════════════════════════════════════════════════════════════
#
# A unicidade era global: um serial só podia existir uma vez no sistema
# inteiro. Duas coisas erradas nisso. Empresas diferentes podem ter aparelhos
# com o mesmo número — fabricantes repetem séries entre lotes e linhas — e o
# 409 global era um oráculo: o cliente descobria que OUTRA empresa tinha
# cadastrado determinado serial.
#
# Agora o escopo é o dono (`owner_id`). Equipamento sem dono tem escopo
# próprio: dois órfãos com o mesmo serial continuam conflitando, porque órfão é
# estado transitório que alguém vai consertar — e consertar dois iguais seria
# descobrir o conflito tarde demais.
#
# O banco é mockado, então a sessão abaixo EMULA a tabela: lê os parâmetros
# compilados da consulta (serial, dono, id ignorado) e só devolve a linha se o
# par inteiro bater. É o que permite provar "dois donos com o mesmo serial
# passa" sem Postgres — a prova no banco de verdade é a migration, testada à
# parte contra um Postgres efêmero.


def _db_tabela_equipamentos(linhas, *, product=None, users=None, por_id=None):
    """
    Sessão que responde à consulta de série como a tabela responderia.

    `linhas` são os equipamentos existentes. Para consultas em `equipments`
    com serial, filtra por serial, por dono (ou por `IS NULL` quando a consulta
    pede órfão) e exclui o id que a consulta mandou ignorar. A consulta por id
    do `get_or_404` devolve `por_id`. Outras tabelas respondem pelo dicionário.
    """
    users = users or {}

    def _param(params, prefixo):
        return next((v for k, v in params.items() if k.startswith(prefixo)), None)

    def _responde(stmt):
        texto = str(stmt).lower()
        if _e_trava(texto):
            return None
        if "from products" in texto:
            return product
        if "from users" in texto:
            chave = _param(stmt.compile().params, "id")
            # `users.id IN (...)`: a resposta do salvar junta o responsável ao
            # equipamento, como a listagem — e essa consulta vem com uma lista.
            if isinstance(chave, list):
                return [users[i] for i in chave if i in users]
            return users.get(chave)
        if "from equipments" not in texto:
            return None
        # O SELECT lista todas as colunas, então "serial_number" aparece até na
        # consulta por id do get_or_404; o que distingue é a COMPARAÇÃO — que
        # é normalizada (sem caixa e sem separadores), ver
        # `test_serie_normalizada.py` para a prova em SQLite.
        if "upper(trim(equipments.serial_number))" not in texto:
            return por_id

        params = stmt.compile().params
        serial = _param(params, "serie_normalizada")
        dono = _param(params, "owner_id")
        produto = _param(params, "product_id")
        ignorar = _param(params, "id")
        quer_orfao = "owner_id is null" in texto

        for linha in linhas:
            if _serie_normalizada(linha.serial_number or "") != serial:
                continue
            # A consulta da chave nova é por (produto, série) e não menciona
            # dono; sem este filtro o mock devolveria aparelho de outro produto
            # e o teste da chave composta passaria por engano.
            if produto is not None and linha.product_id != produto:
                continue
            if ignorar is not None and linha.id == ignorar:
                continue
            if quer_orfao:
                if linha.owner_id is not None:
                    continue
            elif dono is not None and linha.owner_id != dono:
                continue
            return linha
        return None

    async def _execute(stmt, *args, **kwargs):
        encontrado = _responde(stmt)
        result = MagicMock()
        result.scalar_one_or_none.return_value = encontrado
        result.scalar_one.return_value = 0
        if isinstance(encontrado, list):
            result.scalars.return_value.all.return_value = encontrado
        else:
            result.scalars.return_value.all.return_value = [encontrado] if encontrado else []
        return result

    session = AsyncMock()
    session.execute = _execute
    session.add = MagicMock()
    session.commit = AsyncMock()
    session.refresh = AsyncMock()

    async def _gen():
        yield session

    # A sessão fica pendurada no gerador para os testes que precisam afirmar o
    # que NÃO aconteceu — esbarrar num aparelho existente não pode chamar
    # `add`, senão a linha nova nasceu do mesmo jeito.
    _gen.session = session
    return _gen


def _equipamento_de(dono_id, serial="SN-001", equip_id=None):
    e = _mock_equipment(serial)
    e.id = equip_id or uuid.uuid4()
    e.owner_id = dono_id
    return e


@pytest.mark.asyncio
async def test_staff_nao_cadastra_de_novo_um_aparelho_que_ja_existe(patch_redis):
    """Mesmo produto e mesma série é o MESMO aparelho: 409 pela tela de staff.

    Substitui `test_dois_donos_podem_ter_o_mesmo_serial`, que guardava a regra
    de 21/08 — dois donos, duas linhas. Em 26/08 a chave passou a ser
    `(produto, série)` e as duas linhas viraram uma.

    Aqui o 409 é a resposta certa: quem cadastra pela tela de Produtos é
    staff, que já lista o parque inteiro, e o status não conta nada de novo.
    Desde 09/10 o `/equipment/my` recusa do mesmo jeito.
    """
    from app.core.database import get_db

    outra_empresa = _mock_user(UserRole.client)
    dono_novo = _mock_user(UserRole.client)
    app.dependency_overrides[get_db] = _db_tabela_equipamentos(
        [_equipamento_de(outra_empresa.id, "SN-001")],
        product=_mock_product(),
        users={dono_novo.id: dono_novo},
    )
    _override_user(_ADMIN)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(
            f"/api/v1/products/{_PRODUCT_ID}/equipments",
            json={"name": "Titan #002", "serial_number": "SN-001", "owner_id": str(dono_novo.id)},
        )

    assert resp.status_code == 409, resp.text


@pytest.mark.asyncio
async def test_mesmo_dono_nao_repete_serial(patch_redis):
    """O mesmo dono com o mesmo serial é o mesmo aparelho duas vezes: 409."""
    from app.core.database import get_db

    dono = _mock_user(UserRole.client)
    app.dependency_overrides[get_db] = _db_tabela_equipamentos(
        [_equipamento_de(dono.id, "SN-001")],
        product=_mock_product(),
        users={dono.id: dono},
    )
    _override_user(_ADMIN)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(
            f"/api/v1/products/{_PRODUCT_ID}/equipments",
            json={"name": "Titan #002", "serial_number": "SN-001", "owner_id": str(dono.id)},
        )

    assert resp.status_code == 409


@pytest.mark.asyncio
async def test_dois_orfaos_nao_repetem_serial(patch_redis):
    """
    Sem dono, o escopo é "os sem dono".

    Em SQL puro, NULL não conflita com NULL — dois órfãos iguais passariam em
    silêncio e só apareceriam no dia em que alguém fosse atribuir o dono.
    """
    from app.core.database import get_db

    app.dependency_overrides[get_db] = _db_tabela_equipamentos(
        [_equipamento_de(None, "SN-001")], product=_mock_product()
    )
    _override_user(_ADMIN)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(
            f"/api/v1/products/{_PRODUCT_ID}/equipments",
            json={"name": "Titan #002", "serial_number": "SN-001"},
        )

    assert resp.status_code == 409


@pytest.mark.asyncio
async def test_orfao_com_a_serie_de_um_aparelho_que_tem_dono_e_recusado(patch_redis):
    """Sem dono ou com dono, é o mesmo aparelho: 409.

    Substitui `test_orfao_nao_conflita_com_serial_de_quem_tem_dono`. Enquanto a
    chave era o dono, "sem dono" era um escopo à parte e o cadastro passava —
    criando a segunda linha do mesmo aparelho, que era exatamente o defeito. A
    chave nova não olha para dono nenhum.
    """
    from app.core.database import get_db

    alguem = _mock_user(UserRole.client)
    app.dependency_overrides[get_db] = _db_tabela_equipamentos(
        [_equipamento_de(alguem.id, "SN-001")], product=_mock_product()
    )
    _override_user(_ADMIN)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(
            f"/api/v1/products/{_PRODUCT_ID}/equipments",
            json={"name": "Titan #002", "serial_number": "SN-001"},
        )

    assert resp.status_code == 409, resp.text


@pytest.mark.asyncio
async def test_trocar_so_o_dono_nao_esbarra_em_serie(patch_redis):
    """
    Com o dono fora da chave, mover o aparelho de dono não valida série nenhuma.

    Substitui `test_mover_para_dono_que_ja_tem_o_serial_da_409`, que guardava a
    regra de 21/08. O cenário dele — dois equipamentos com a mesma série no
    mesmo produto, um por dono — deixou de ser possível: é uma linha só, e o
    `uq_equipments_product_serial` recusa a segunda no banco.
    """
    from app.core.database import get_db

    dono_atual = _mock_user(UserRole.client)
    dono_novo = _mock_user(UserRole.client)
    movido = _equipamento_de(dono_atual.id, "SN-001", equip_id=_EQUIP_ID)

    app.dependency_overrides[get_db] = _db_tabela_equipamentos(
        [movido],
        product=_mock_product(),
        users={dono_novo.id: dono_novo},
        por_id=movido,
    )
    _override_user(_ADMIN)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.patch(
            f"/api/v1/equipments/{_EQUIP_ID}",
            json={"owner_id": str(dono_novo.id)},
        )

    assert resp.status_code == 200, resp.text


@pytest.mark.asyncio
async def test_trocar_serial_para_um_que_o_mesmo_dono_ja_tem_da_409(patch_redis):
    from app.core.database import get_db

    dono = _mock_user(UserRole.client)
    editado = _equipamento_de(dono.id, "SN-001", equip_id=_EQUIP_ID)
    irmao = _equipamento_de(dono.id, "SN-002")

    app.dependency_overrides[get_db] = _db_tabela_equipamentos(
        [editado, irmao], product=_mock_product(), por_id=editado
    )
    _override_user(_ADMIN)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.patch(f"/api/v1/equipments/{_EQUIP_ID}", json={"serial_number": "SN-002"})

    assert resp.status_code == 409


@pytest.mark.asyncio
async def test_editar_so_o_nome_nao_esbarra_no_proprio_serial(patch_redis):
    """Mudar só o nome não pode conflitar com o serial do próprio equipamento."""
    from app.core.database import get_db

    dono = _mock_user(UserRole.client)
    editado = _equipamento_de(dono.id, "SN-001", equip_id=_EQUIP_ID)

    app.dependency_overrides[get_db] = _db_tabela_equipamentos(
        [editado], product=_mock_product(), por_id=editado
    )
    _override_user(_ADMIN)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.patch(f"/api/v1/equipments/{_EQUIP_ID}", json={"name": "Titan renomeado"})

    assert resp.status_code == 200, resp.text


@pytest.mark.asyncio
async def test_cliente_nao_cadastra_de_novo_um_aparelho_que_ja_existe(patch_redis):
    """Série alheia e série própria: 409 nos dois casos, sem linha nova.

    Substitui `test_cliente_e_anexado_ao_aparelho_do_outro_e_nao_repete_o_proprio`,
    que exigia 201 com o aparelho alheio — o vazamento corrigido em 09/10.
    """
    from app.core.database import get_db

    outro = _mock_user(UserRole.client)
    gen = _db_tabela_equipamentos(
        [_equipamento_de(outro.id, "SN-001"), _equipamento_de(_CLIENT.id, "SN-009")],
        product=_mock_product(),
    )
    app.dependency_overrides[get_db] = gen
    _override_user(_CLIENT)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        de_outro = await c.post(
            f"/api/v1/equipment/my?product_id={_PRODUCT_ID}",
            json={"name": "Meu Titan", "serial_number": "SN-001"},
        )
        meu_repetido = await c.post(
            f"/api/v1/equipment/my?product_id={_PRODUCT_ID}",
            json={"name": "Meu Titan", "serial_number": "SN-009"},
        )

    assert de_outro.status_code == 409, de_outro.text
    assert meu_repetido.status_code == 409, meu_repetido.text
    criados = [c.args[0] for c in gen.session.add.call_args_list]
    assert not any(isinstance(o, Equipment) for o in criados)


@pytest.mark.asyncio
async def test_serie_inedita_continua_cadastrando_com_o_cliente_como_responsavel(patch_redis):
    """O cadastro legítimo não mudou: 201, o que ele enviou e ele como responsável."""
    from app.core.database import get_db

    outro = _mock_user(UserRole.client)
    # Há aparelho de outro cliente na tabela, com outra série: só a série
    # repetida recusa, a existência de outros cadastros não.
    gen = _db_tabela_equipamentos([_aparelho_alheio(outro.id)], product=_mock_product())
    app.dependency_overrides[get_db] = gen
    _override_user(_CLIENT)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(
            f"/api/v1/equipment/my?product_id={_PRODUCT_ID}",
            json={"name": "Meu Titan", "serial_number": "SN-777", "location": "Minha sala"},
        )

    assert resp.status_code == 201, resp.text
    corpo = resp.json()
    assert corpo["owner_id"] == str(_CLIENT.id)
    assert (corpo["name"], corpo["serial_number"], corpo["location"]) == (
        "Meu Titan",
        "SN-777",
        "Minha sala",
    )
    criados = [c.args[0] for c in gen.session.add.call_args_list]
    assert any(isinstance(o, Equipment) for o in criados)


@pytest.mark.asyncio
async def test_a_recusa_nao_diz_de_quem_e_o_aparelho(patch_redis):
    """Série alheia, sem responsável ou própria: a mesma resposta, byte a byte.

    O 409 conta que a série existe naquele produto — preço aceito em 09/10,
    porque o 201 anterior também contava (o aparelho não aparecia no
    `GET /equipment/my`) e ainda entregava os dados. O que ele não pode contar é
    DE QUEM é: se o texto mudasse conforme o responsável, voltaria a ser
    informação sobre o cadastro alheio.
    """
    from app.core.database import get_db

    outro = _mock_user(UserRole.client)

    async def _posta(linhas):
        app.dependency_overrides[get_db] = _db_tabela_equipamentos(linhas, product=_mock_product())
        _override_user(_CLIENT)
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            return await c.post(
                f"/api/v1/equipment/my?product_id={_PRODUCT_ID}",
                json={"name": "Meu Titan", "serial_number": "SN-001"},
            )

    alheia = await _posta([_aparelho_alheio(outro.id)])
    sem_responsavel = await _posta([_aparelho_alheio(None)])
    propria = await _posta([_equipamento_de(_CLIENT.id, "SN-001")])

    assert alheia.status_code == sem_responsavel.status_code == propria.status_code == 409
    assert alheia.content == sem_responsavel.content == propria.content
    assert (
        alheia.json()["detail"] == "Este número de série já está cadastrado em outro equipamento."
    )


@pytest.mark.asyncio
async def test_a_consulta_de_serial_procura_por_produto_e_serie(patch_redis):
    """A prova de que a chave está na QUERY, não num filtro depois.

    Substitui `test_a_consulta_de_serial_filtra_pelo_dono`, que guardava a
    regra de 21/08. O dono deixou de ser a chave em 26/08: o aparelho é
    `(produto, série)`, e a consulta precisa achar o aparelho alheio para
    poder recusar o cadastro repetido.
    """
    from app.core.database import get_db

    gen, queries = _db_capturando_queries(_mock_product(), [])
    app.dependency_overrides[get_db] = gen
    _override_user(_CLIENT)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        await c.post(
            f"/api/v1/equipment/my?product_id={_PRODUCT_ID}",
            json={"name": "Meu Titan", "serial_number": "SN-001"},
        )

    consulta = next((q for q in queries if "upper(trim(equipments.serial_number))" in q), None)
    assert consulta is not None, "a consulta de série nem foi feita"
    assert "equipments.product_id =" in consulta, (
        "a consulta precisa casar produto E série — sem o produto, a mesma série "
        "em produtos diferentes viraria o mesmo aparelho"
    )


# ═══════════════════════════════════════════════════════════════
# O CADASTRO NÃO DEVOLVE O APARELHO ALHEIO
# ═══════════════════════════════════════════════════════════════
#
# O `POST /equipment/my` com a série de um aparelho que já existe respondia com
# o PRÓPRIO aparelho existente: o `owner_id` de outro cliente, o nome que ele
# deu, o modelo, a descrição e a localização. Bastava acertar `(produto, série)`
# para ler o cadastro de outra empresa. Os testes acima só comparavam o status.


def _aparelho_alheio(dono_id):
    """Um aparelho cujos dados nenhum outro cliente pode ler."""
    e = _equipamento_de(dono_id, "SN-001")
    e.name = "Titan da Diretoria"
    e.model = "TN-RESERVADO"
    e.description = "Fica na sala do diretor financeiro"
    e.location = "Filial Norte, 3º andar"
    return e


_DADOS_ALHEIOS = (
    "Titan da Diretoria",
    "TN-RESERVADO",
    "Fica na sala do diretor financeiro",
    "Filial Norte, 3º andar",
)


@pytest.mark.asyncio
@pytest.mark.parametrize("mesma_empresa", [False, True], ids=["outra-empresa", "mesma-empresa"])
async def test_cadastro_com_serie_alheia_nao_devolve_o_aparelho_alheio(patch_redis, mesma_empresa):
    """Nem o dono, nem os dados: a resposta não pode conter nada do aparelho alheio.

    Estar na mesma empresa não muda nada — o escopo do equipamento é o
    responsável, e `company_id` não concede acesso a ninguém.
    """
    from app.core.database import get_db

    outro = _mock_user(UserRole.client)
    if mesma_empresa:
        outro.company_id = _CLIENT.company_id = uuid.uuid4()
    alheio = _aparelho_alheio(outro.id)
    app.dependency_overrides[get_db] = _db_tabela_equipamentos([alheio], product=_mock_product())
    _override_user(_CLIENT)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(
            f"/api/v1/equipment/my?product_id={_PRODUCT_ID}",
            json={"name": "Meu Titan", "serial_number": "SN-001"},
        )

    assert resp.status_code == 409, resp.text
    corpo = resp.text
    assert str(outro.id) not in corpo, "a resposta entregou o responsável do aparelho alheio"
    vazados = [d for d in _DADOS_ALHEIOS if d in corpo]
    assert not vazados, f"a resposta entregou dados do aparelho alheio: {vazados}"


@pytest.mark.asyncio
async def test_cadastro_com_serie_de_aparelho_sem_responsavel_nao_devolve_os_dados_dele(
    patch_redis,
):
    """O órfão foi cadastrado pela equipe para algum cliente: também não é dele."""
    from app.core.database import get_db

    orfao = _aparelho_alheio(None)
    app.dependency_overrides[get_db] = _db_tabela_equipamentos([orfao], product=_mock_product())
    _override_user(_CLIENT)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(
            f"/api/v1/equipment/my?product_id={_PRODUCT_ID}",
            json={"name": "Meu Titan", "serial_number": "SN-001"},
        )

    assert resp.status_code == 409, resp.text
    vazados = [d for d in _DADOS_ALHEIOS if d in resp.text]
    assert not vazados, f"a resposta entregou dados do aparelho sem responsável: {vazados}"


@pytest.mark.asyncio
@pytest.mark.parametrize("dono", ["outro-cliente", "sem-responsavel"])
async def test_cadastro_com_serie_existente_nao_muda_nem_vincula_nada(patch_redis, dono):
    """A tentativa não toma o aparelho, não reescreve o cadastro e não cria vínculo.

    O vínculo é a linha em `equipment_users` que a anexação gravava: sem
    verificação nenhuma, acertar a série bastava para virar "usuário" do
    aparelho de outra empresa.
    """
    from app.core.database import get_db

    responsavel = _mock_user(UserRole.client).id if dono == "outro-cliente" else None
    alheio = _aparelho_alheio(responsavel)
    gen = _db_tabela_equipamentos([alheio], product=_mock_product())
    executados = []
    responde = gen.session.execute

    async def _registra(stmt, *args, **kwargs):
        executados.append(str(stmt).lower())
        return await responde(stmt, *args, **kwargs)

    gen.session.execute = _registra
    app.dependency_overrides[get_db] = gen
    _override_user(_CLIENT)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(
            f"/api/v1/equipment/my?product_id={_PRODUCT_ID}",
            json={"name": "Meu Titan", "serial_number": "SN-001", "location": "Minha sala"},
        )

    assert resp.status_code == 409, resp.text
    assert alheio.owner_id == responsavel
    assert (alheio.name, alheio.model, alheio.description, alheio.location) == _DADOS_ALHEIOS
    assert not [
        q for q in executados if "insert into equipment_users" in q
    ], "a tentativa vinculou o cliente ao aparelho existente"
    gen.session.add.assert_not_called()
    gen.session.commit.assert_not_called()


# ── Série obrigatória no cadastro do cliente ───────────────────────────────
#
# Sem série, a unicidade `(produto, série)` não alcança o aparelho, e o cliente
# podia cadastrar de novo um equipamento que a empresa já tinha. A equipe
# continua cadastrando sem série.


@pytest.mark.asyncio
@pytest.mark.parametrize("corpo", [{}, {"serial_number": None}, {"serial_number": "   "}])
async def test_cliente_nao_cadastra_equipamento_sem_serie(patch_redis, corpo):
    from app.core.database import get_db

    app.dependency_overrides[get_db] = _db_por_entidade(products=_mock_product(), equipments=None)
    _override_user(_CLIENT)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.post(
            f"/api/v1/equipment/my?product_id={_PRODUCT_ID}",
            json={"name": "Meu Titan", **corpo},
        )

    assert resp.status_code == 422, resp.text
    assert resp.json()["detail"] == "Informe o número de série do equipamento."


@pytest.mark.asyncio
async def test_cliente_nao_apaga_a_serie_na_edicao(patch_redis):
    from app.core.database import get_db

    equip = _mock_equipment()
    equip.owner_id = _CLIENT.id
    app.dependency_overrides[get_db] = _db_por_entidade(equipments=equip)
    _override_user(_CLIENT)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.patch(
            f"/api/v1/equipment/my/{_EQUIP_ID}", json={"name": "X", "serial_number": ""}
        )

    assert resp.status_code == 422, resp.text


@pytest.mark.asyncio
async def test_cliente_edita_aparelho_antigo_sem_mandar_serie(patch_redis):
    """O aparelho antigo, cadastrado sem série, continua editável pelo nome."""
    from app.core.database import get_db

    equip = _mock_equipment()
    equip.owner_id = _CLIENT.id
    equip.serial_number = None
    app.dependency_overrides[get_db] = _db_por_entidade(equipments=equip)
    _override_user(_CLIENT)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        resp = await c.patch(f"/api/v1/equipment/my/{_EQUIP_ID}", json={"name": "Renomeado"})

    assert resp.status_code == 200, resp.text
