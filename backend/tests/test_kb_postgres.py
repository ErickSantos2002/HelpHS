"""
Criação de artigo da Base de Conhecimento contra PostgreSQL de verdade.

Por que contra banco: em 18/12/2026, criar artigo COM produto dava 500 em todo
ambiente real (`MissingGreenlet`), e os testes de `test_kb.py` passavam, porque
com sessão de mock não existe autoflush nem carga preguiçosa de coleção. O
defeito só aparece com a sessão assíncrona de verdade.

Como o banco aparece: `TEST_POSTGRES_URL` (o CI), senão `pgserver`. Sem nenhum
dos dois, pula.
"""

import uuid

import pytest

from app.models.models import (
    LibraryFile,
    LibraryVisibility,
    Product,
    User,
    UserRole,
    UserStatus,
)
from app.routers.kb import create_article, update_article
from app.schemas.kb import KBArticleCreate, KBArticleUpdate
from tests.test_helo_indexacao_postgres import db, url_do_banco  # noqa: F401


async def _admin_e_produto(db) -> tuple[User, Product]:  # noqa: F811
    admin = User(
        id=uuid.uuid4(),
        name="Admin",
        email=f"admin-{uuid.uuid4().hex[:8]}@teste.local",
        password="x",
        role=UserRole.admin,
        status=UserStatus.active,
    )
    produto = Product(id=uuid.uuid4(), name=f"Produto {uuid.uuid4().hex[:6]}")
    db.add_all([admin, produto])
    await db.flush()
    return admin, produto


@pytest.mark.asyncio
async def test_criar_artigo_com_produto_grava_o_vinculo(db):  # noqa: F811
    admin, produto = await _admin_e_produto(db)

    resposta = await create_article(
        KBArticleCreate(title="Com produto", content="## A\nCorpo.\n", product_ids=[produto.id]),
        db,
        admin,
    )

    assert [p.id for p in resposta.products] == [produto.id]


@pytest.mark.asyncio
async def test_criar_artigo_com_produto_e_manual_devolve_os_dois(db):  # noqa: F811
    admin, produto = await _admin_e_produto(db)
    manual = LibraryFile(
        id=uuid.uuid4(),
        title="Manual do Teste",
        product_id=produto.id,
        visibility=LibraryVisibility.client,
        original_name="manual.pdf",
        stored_name="x.pdf",
        mime_type="application/pdf",
        size_bytes=10,
        s3_key="biblioteca/x.pdf",
        s3_bucket="local",
        uploaded_by=admin.id,
    )
    db.add(manual)
    await db.flush()

    resposta = await create_article(
        KBArticleCreate(
            title="Com manual",
            content="## A\nCorpo.\n",
            product_ids=[produto.id],
            library_file_id=manual.id,
        ),
        db,
        admin,
    )

    assert [p.id for p in resposta.products] == [produto.id]
    assert resposta.manual is not None and resposta.manual.id == manual.id


@pytest.mark.asyncio
async def test_editar_os_produtos_de_um_artigo(db):  # noqa: F811
    admin, produto = await _admin_e_produto(db)
    outro = Product(id=uuid.uuid4(), name=f"Outro {uuid.uuid4().hex[:6]}")
    db.add(outro)
    await db.flush()
    criado = await create_article(
        KBArticleCreate(title="Editável", content="## A\nCorpo.\n", product_ids=[produto.id]),
        db,
        admin,
    )

    resposta = await update_article(criado.id, KBArticleUpdate(product_ids=[outro.id]), db, admin)

    assert [p.id for p in resposta.products] == [outro.id]
