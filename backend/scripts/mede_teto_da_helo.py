"""
Medição do teto de distância da Helô pública (`TETO_DE_DISTANCIA`, em
`app/services/helo_base.py`).

**Somente leitura.** Não grava nada: embute cada pergunta, mede a distância do
trecho mais próximo do aparelho escolhido e imprime o resumo.

POR QUE MEDIR
-------------
O teto é o número que separa "o manual responde isso" de "o manual não fala
disso". Alto demais, a busca devolve trecho que não responde nada, e o modelo
o recebe como a única fonte de verdade técnica. Baixo demais, barra resposta
que existe e a pessoa vai ao chamado à toa. O número só vale medido com
perguntas de verdade, contra os manuais que a Helô lê de verdade.

Uso::

    cd backend
    export DATABASE_URL='postgresql+asyncpg://usuario:senha@host:porta/banco'
    export HELO_EMBEDDING_URL='http://...'

    python -m scripts.mede_teto_da_helo < perguntas.json

O arquivo de perguntas fica FORA do repositório (ele é público). O formato::

    [
      {"aparelho": "titan", "pergunta": "como troco o bocal?", "tem_resposta": true},
      {"aparelho": "titan", "pergunta": "o titan imprime?", "tem_resposta": false}
    ]

`aparelho` é a chave da janelinha (phoebus, iblow10-pro, mark-x, mercury,
ebs-010, titan, deimos, alcotorch-v11). `tem_resposta` diz se o manual
responde a pergunta — quem decide é quem conhece o manual, não o script.

COMO LER O RESUMO
-----------------
- **com resposta**: o corte deve deixar passar todas (distância ≤ corte).
- **sem resposta**: o corte deve barrar todas (distância > corte).
- **maior corte seguro**: a menor distância das perguntas sem resposta. O corte
  tem que ficar ABAIXO dela: a busca usa ≤, e no número exato ela passa.
- **sem trecho**: o aparelho não tem trecho nenhum que a Helô possa ler. A
  medição não diz nada dele — indexe o manual antes de medir.
"""

import argparse
import asyncio
import json
import os
import sys
import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from statistics import median
from typing import Any

from sqlalchemy import exists, func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.models.models import (  # noqa: E402
    HeloChunk,
    KBArticle,
    KBArticleStatus,
    kb_article_products,
)
from app.services.helo_base import (  # noqa: E402
    TETO_DE_DISTANCIA,
    AparelhoEscolhido,
    distancia_do_mais_proximo,
)
from app.services.helo_embedding import embute_um  # noqa: E402
from app.services.helo_publica import resolve_produto  # noqa: E402
from app.services.helo_publica_textos import APARELHOS  # noqa: E402

# O console do Windows abre em cp1252 e estoura em qualquer acento — e este
# script roda na máquina de quem administra, não no container.
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

_CHAVES = {a.chave for a in APARELHOS}
_NOMES = {a.chave: a.nome for a in APARELHOS}


@dataclass(frozen=True)
class Medida:
    aparelho: str
    tem_resposta: bool
    # None quando o aparelho não tem trecho nenhum: não há o que medir.
    distancia: float | None


@dataclass(frozen=True)
class Pergunta:
    aparelho: str
    pergunta: str
    tem_resposta: bool


def _grupo(distancias: list[float]) -> dict[str, Any]:
    if not distancias:
        return {"n": 0, "minimo": None, "mediana": None, "maximo": None}
    return {
        "n": len(distancias),
        "minimo": min(distancias),
        "mediana": median(distancias),
        "maximo": max(distancias),
    }


def resume(medidas: Sequence[Medida], corte: float) -> dict[str, Any]:
    """O resumo de um conjunto de medidas, no corte dado."""
    com = [m.distancia for m in medidas if m.tem_resposta and m.distancia is not None]
    sem = [m.distancia for m in medidas if not m.tem_resposta and m.distancia is not None]
    return {
        "com_resposta": _grupo(com),
        "sem_resposta": _grupo(sem),
        # Sem nenhuma pergunta sem resposta medida, nada prova que o corte barra.
        "barra_todas_sem_resposta": bool(sem) and all(d > corte for d in sem),
        "com_resposta_preservadas": sum(1 for d in com if d <= corte),
        "maior_corte_seguro": min(sem) if sem else None,
        "sem_trecho": sum(1 for m in medidas if m.distancia is None),
    }


def le_perguntas(texto: str) -> list[Pergunta]:
    """O JSON da entrada, conferido item a item. ValueError diz qual item está errado."""
    try:
        dados = json.loads(texto)
    except json.JSONDecodeError as exc:
        raise ValueError(f"a entrada não é JSON: {exc}") from exc
    if not isinstance(dados, list) or not dados:
        raise ValueError("a entrada tem que ser uma lista com pelo menos uma pergunta")

    perguntas = []
    for i, item in enumerate(dados, start=1):
        if not isinstance(item, dict):
            raise ValueError(f"item {i}: não é um objeto")
        aparelho = item.get("aparelho")
        pergunta = item.get("pergunta")
        tem_resposta = item.get("tem_resposta")
        if aparelho not in _CHAVES:
            raise ValueError(f"item {i}: aparelho {aparelho!r} não é uma chave da janelinha")
        if not isinstance(pergunta, str) or not pergunta.strip():
            raise ValueError(f"item {i}: pergunta vazia")
        if not isinstance(tem_resposta, bool):
            raise ValueError(f"item {i}: tem_resposta tem que ser true ou false")
        perguntas.append(Pergunta(aparelho, pergunta.strip(), tem_resposta))
    return perguntas


@dataclass(frozen=True)
class Trechos:
    """Os trechos que a busca de um aparelho pode devolver, pela origem."""

    # De artigo vinculado a este aparelho.
    do_aparelho: int
    # De artigo sem vínculo nenhum: entram na busca de TODOS os aparelhos.
    sem_vinculo: int


def _filtros_da_busca() -> tuple[Any, ...]:
    """Os filtros de `helo_base._consulta`, sem a distância. Se um mudar lá, muda aqui."""
    return (
        KBArticle.status == KBArticleStatus.published,
        KBArticle.helo_pode_ler.is_(True),
        HeloChunk.embedding.is_not(None),
    )


def _tem_vinculo() -> Any:
    return exists().where(kb_article_products.c.article_id == KBArticle.id)


async def conta_trechos(db: AsyncSession, produto_id: uuid.UUID) -> Trechos:
    """Quantos trechos a busca do aparelho pode devolver, separados pela origem."""
    deste_produto = exists().where(
        kb_article_products.c.article_id == KBArticle.id,
        kb_article_products.c.product_id == produto_id,
    )

    async def _conta(origem: Any) -> int:
        consulta = (
            select(func.count())
            .select_from(HeloChunk)
            .join(KBArticle, KBArticle.id == HeloChunk.article_id)
            .where(*_filtros_da_busca(), origem)
        )
        return (await db.execute(consulta)).scalar_one()

    return Trechos(
        do_aparelho=await _conta(deste_produto), sem_vinculo=await _conta(~_tem_vinculo())
    )


async def artigos_sem_vinculo(db: AsyncSession) -> list[str]:
    """Os títulos dos artigos sem vínculo que a busca lê, em ordem alfabética."""
    consulta = (
        select(KBArticle.title)
        .join(HeloChunk, HeloChunk.article_id == KBArticle.id)
        .where(*_filtros_da_busca(), ~_tem_vinculo())
        .distinct()
        .order_by(KBArticle.title)
    )
    return list((await db.execute(consulta)).scalars().all())


def _num(valor: float | None) -> str:
    return "—" if valor is None else f"{valor:.3f}"


def _imprime_resumo(titulo: str, r: dict[str, Any], corte: float) -> None:
    com, sem = r["com_resposta"], r["sem_resposta"]
    print(f"\n{titulo}")
    print(f"  {'grupo':<14} {'n':>3} {'mínimo':>8} {'mediana':>8} {'máximo':>8}")
    for nome, g in (("com resposta", com), ("sem resposta", sem)):
        print(
            f"  {nome:<14} {g['n']:>3} {_num(g['minimo']):>8} "
            f"{_num(g['mediana']):>8} {_num(g['maximo']):>8}"
        )
    print(f"  com resposta que passam no corte {corte:.3f} ... {r['com_resposta_preservadas']}")
    barra = "sim" if r["barra_todas_sem_resposta"] else "NÃO"
    print(f"  o corte barra todas as sem resposta? ........ {barra}")
    print(f"  maior corte seguro (ficar abaixo de) ........ {_num(r['maior_corte_seguro'])}")
    if r["sem_trecho"]:
        print(f"  perguntas de aparelho sem trecho (fora) ..... {r['sem_trecho']}")


async def principal() -> int:
    parser = argparse.ArgumentParser(
        description="Mede o teto de distância da Helô pública. Lê as perguntas do stdin."
    )
    parser.parse_args()

    url = os.environ.get("DATABASE_URL")
    if not url:
        print("DATABASE_URL não definida. Exporte-a antes de rodar.")
        return 1

    try:
        perguntas = le_perguntas(sys.stdin.read())
    except ValueError as exc:
        print(f"Entrada inválida: {exc}")
        return 1

    engine = create_async_engine(url)
    medidas: list[Medida] = []
    try:
        async with async_sessionmaker(engine, expire_on_commit=False)() as db:
            produtos: dict[str, uuid.UUID | None] = {}
            print("Trechos que a Helô pode ler, por aparelho\n")
            for aparelho in APARELHOS:
                produto_id = await resolve_produto(db, aparelho.chave)
                produtos[aparelho.chave] = produto_id
                if produto_id is None:
                    quantos = "sem produto ativo com esse nome"
                else:
                    t = await conta_trechos(db, produto_id)
                    quantos = f"{t.do_aparelho} do aparelho + {t.sem_vinculo} sem aparelho"
                print(f"  {aparelho.nome:<16} {quantos}")

            # Artigo sem vínculo entra na busca de todos os aparelhos. Se um
            # destes for manual de um aparelho só, ele precisa do vínculo antes
            # da medição, ou responde dúvida de outro aparelho.
            sem_vinculo = await artigos_sem_vinculo(db)
            print("\nArtigos sem aparelho (entram na busca de TODOS):")
            for titulo in sem_vinculo or ["nenhum"]:
                print(f"  {titulo}")

            print(f"\nPergunta a pergunta (corte atual {TETO_DE_DISTANCIA:.3f})\n")
            for p in perguntas:
                produto_id = produtos[p.aparelho]
                distancia: float | None = None
                if produto_id is not None:
                    vetor = await embute_um(p.pergunta)
                    if vetor is None:
                        # Sem o vetor não há medida, e contar como "sem trecho"
                        # esconderia a falha dentro do resumo.
                        print("O serviço de embedding não respondeu. Nada foi medido.")
                        return 1
                    distancia = await distancia_do_mais_proximo(
                        db, AparelhoEscolhido(p.aparelho, produto_id), vetor
                    )
                medidas.append(Medida(p.aparelho, p.tem_resposta, distancia))
                tipo = "com resposta" if p.tem_resposta else "sem resposta"
                passa = (
                    ""
                    if distancia is None
                    else (" passa" if distancia <= TETO_DE_DISTANCIA else " barra")
                )
                print(
                    f"  {_NOMES[p.aparelho]:<16} {tipo:<13} {_num(distancia):>6}{passa:<6}  {p.pergunta}"
                )
    finally:
        await engine.dispose()

    for aparelho in APARELHOS:
        do_aparelho = [m for m in medidas if m.aparelho == aparelho.chave]
        if do_aparelho:
            _imprime_resumo(
                aparelho.nome, resume(do_aparelho, TETO_DE_DISTANCIA), TETO_DE_DISTANCIA
            )
    _imprime_resumo("TOTAL", resume(medidas, TETO_DE_DISTANCIA), TETO_DE_DISTANCIA)
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(principal()))
