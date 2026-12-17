"""
A série repetida é reconhecida mesmo digitada de outro jeito.

Achado na homologação em 17/12/2026: com comparação exata, "homo-teste-0001"
passava ao lado de "HOMO-TESTE-0001" — mudar a caixa (ou trocar o hífen por
espaço) bastava para cadastrar de novo um aparelho que já existia. A checagem
agora compara sem caixa e sem separadores, e a série gravada continua como a
pessoa digitou.

Roda em SQLite de verdade (e não com o banco de mentira do `test_products`),
porque o que se testa é a expressão SQL da comparação.
"""

import uuid

import pytest
import pytest_asyncio
from fastapi import HTTPException
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from app.models.models import Base, Equipment, Product
from app.routers.products import (
    _exige_serie_do_cliente,
    _recusa_serie_do_produto,
    _serie_normalizada,
)

_TABELAS = ("groups", "companies", "users", "products", "equipments")


@pytest_asyncio.fixture
async def db():
    engine = create_async_engine(
        "sqlite+aiosqlite:///:memory:",
        poolclass=StaticPool,
        connect_args={"check_same_thread": False},
    )
    tabelas = [Base.metadata.tables[t] for t in _TABELAS]
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all, tables=tabelas)
    sessionmaker = async_sessionmaker(engine, expire_on_commit=False)
    async with sessionmaker() as sessao:
        yield sessao
    await engine.dispose()


@pytest_asyncio.fixture
async def aparelho(db):
    produto = Product(id=uuid.uuid4(), name="Deimos")
    db.add(produto)
    await db.flush()
    eq = Equipment(
        id=uuid.uuid4(),
        product_id=produto.id,
        name="Do cliente 1",
        serial_number="HOMO-TESTE-0001",
        is_active=True,
    )
    db.add(eq)
    await db.commit()
    return eq


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "digitada",
    ["HOMO-TESTE-0001", "homo-teste-0001", "HOMO TESTE 0001", "homoteste0001", " Homo.Teste/0001 "],
)
async def test_mesma_serie_de_outro_jeito_e_recusada(db, aparelho, digitada):
    with pytest.raises(HTTPException) as erro:
        await _recusa_serie_do_produto(db, aparelho.product_id, digitada)
    assert erro.value.status_code == 409


@pytest.mark.asyncio
async def test_serie_diferente_passa(db, aparelho):
    await _recusa_serie_do_produto(db, aparelho.product_id, "HOMO-TESTE-0002")


@pytest.mark.asyncio
async def test_mesma_serie_em_outro_produto_passa(db, aparelho):
    outro = Product(id=uuid.uuid4(), name="Phoebus")
    db.add(outro)
    await db.commit()
    await _recusa_serie_do_produto(db, outro.id, "homo-teste-0001")


@pytest.mark.asyncio
async def test_editar_o_proprio_mudando_so_a_caixa_passa(db, aparelho):
    await _recusa_serie_do_produto(
        db, aparelho.product_id, "homo-teste-0001", ignorando=aparelho.id
    )


@pytest.mark.asyncio
async def test_duas_grafias_antigas_nao_viram_erro_500(db, aparelho):
    """Cadastro legado pode ter o mesmo aparelho em duas grafias: recusa, não quebra."""
    db.add(
        Equipment(
            id=uuid.uuid4(),
            product_id=aparelho.product_id,
            name="Legado",
            serial_number="homo teste 0001",
            is_active=False,
        )
    )
    await db.commit()
    with pytest.raises(HTTPException) as erro:
        await _recusa_serie_do_produto(db, aparelho.product_id, "HOMO-TESTE-0001")
    assert erro.value.status_code == 409


def test_normalizacao():
    assert _serie_normalizada(" wat-fr01 12.453/x_y ") == "WATFR0112453XY"


@pytest.mark.parametrize("serie", ["---", "   ", " - / ", "", None])
def test_serie_so_de_separadores_nao_conta_como_informada(serie):
    with pytest.raises(HTTPException) as erro:
        _exige_serie_do_cliente(serie)
    assert erro.value.status_code == 422
