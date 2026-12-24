"""
A contagem de trechos do script de medição do teto, contra PostgreSQL.

Artigo sem vínculo com produto entra na busca de TODOS os aparelhos. Antes, o
script somava esses trechos aos do aparelho, e a medição não mostrava quanto
de cada busca vinha de um texto que não é daquele aparelho.
"""

import uuid

import pytest

from app.models.models import KBArticleStatus, Product
from scripts.mede_teto_da_helo import Trechos, artigos_sem_vinculo, conta_trechos
from tests import test_helo_base_postgres as _base
from tests.test_helo_base_postgres import _trecho

url_do_banco = _base.url_do_banco
db = _base.db


async def _produto(db, nome):
    produto = Product(id=uuid.uuid4(), name=nome, is_active=True)
    db.add(produto)
    await db.flush()
    return produto


@pytest.mark.asyncio
async def test_conta_trechos_separa_os_do_aparelho_dos_sem_vinculo(db):
    titan = await _produto(db, "Titan")
    mercury = await _produto(db, "Mercury")
    antes = await conta_trechos(db, titan.id)

    for secao in ("1", "2"):
        await _trecho(
            db,
            titulo="Manual do Titan (medição)",
            secao=secao,
            conteudo="a",
            marca=0.1,
            produtos=(titan.id,),
        )
    await _trecho(db, titulo="Guia geral (medição)", secao="1", conteudo="b", marca=0.2)
    await _trecho(
        db,
        titulo="Manual do Mercury (medição)",
        secao="1",
        conteudo="c",
        marca=0.3,
        produtos=(mercury.id,),
    )
    await _trecho(
        db,
        titulo="Rascunho sem vínculo (medição)",
        secao="1",
        conteudo="d",
        marca=0.4,
        status=KBArticleStatus.draft,
    )

    assert antes.do_aparelho == 0
    assert await conta_trechos(db, titan.id) == Trechos(
        do_aparelho=2, sem_vinculo=antes.sem_vinculo + 1
    )


@pytest.mark.asyncio
async def test_artigos_sem_vinculo_lista_so_os_que_entram_na_busca_de_todos(db):
    titan = await _produto(db, "Titan")
    await _trecho(db, titulo="Guia geral para todos (medição)", secao="1", conteudo="a", marca=0.1)
    await _trecho(
        db,
        titulo="Rascunho para todos (medição)",
        secao="1",
        conteudo="b",
        marca=0.2,
        status=KBArticleStatus.draft,
    )
    await _trecho(
        db, titulo="Fechado para a Helô (medição)", secao="1", conteudo="c", marca=0.3, pode=False
    )
    await _trecho(
        db,
        titulo="Só do Titan (medição)",
        secao="1",
        conteudo="d",
        marca=0.4,
        produtos=(titan.id,),
    )

    titulos = await artigos_sem_vinculo(db)

    assert "Guia geral para todos (medição)" in titulos
    assert "Rascunho para todos (medição)" not in titulos
    assert "Fechado para a Helô (medição)" not in titulos
    assert "Só do Titan (medição)" not in titulos
