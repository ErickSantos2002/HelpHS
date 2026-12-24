"""
Os números da Helô pública, num período.

**Somente leitura.** Responde se a Helô pública está resolvendo ou só
empurrando para o chamado:

- conversas por desfecho e por motivo;
- conversas por aparelho;
- respostas da IA por dia (o dia de São Paulo, o mesmo do teto diário).

Na contagem por motivo, cada frase que o modelo escreveu ao escalar ("ESCALAR:
<motivo>") entra numa linha só, "o modelo escalou" — senão cada conversa viraria
uma linha.

Com `--fora-da-base`, lista também as perguntas que terminaram com o motivo
"fora da base" ou que o modelo escalou, com o aparelho, a data e o motivo. É a
lista do que falta nos manuais da Base de Conhecimento, para a equipe completar
com o tempo. Pergunta com mais de 12 meses já teve o texto apagado pela limpeza
e aparece sem ele.

Uso::

    cd backend
    export DATABASE_URL='postgresql+asyncpg://usuario:senha@host:porta/banco'

    python -m scripts.numeros_da_helo_publica
    python -m scripts.numeros_da_helo_publica --dias 90 --fora-da-base

A janela das conversas é sobre `iniciada_em`; a das respostas da IA, sobre a
hora da resposta. O padrão são 30 dias.
"""

import argparse
import asyncio
import os
import sys
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.models.models import HeloPublicaConversa, HeloPublicaMensagem  # noqa: E402
from app.services.helo_publica_regras import (  # noqa: E402
    MOTIVO_FORA_DA_BASE,
    MOTIVO_MODELO_ESCALOU,
    MOTIVO_SEM_MOTIVO,
    MOTIVOS_FIXOS,
)
from app.services.helo_publica_textos import APARELHOS  # noqa: E402

# O console do Windows abre em cp1252 e estoura em qualquer acento — e este
# script roda na máquina de quem administra, não no container.
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

_FUSO = "America/Sao_Paulo"
_EM_ANDAMENTO = "em andamento"
_NENHUM = "nenhum"
_NOMES = {a.chave: a.nome for a in APARELHOS}


def _limpo(texto: str) -> str:
    """
    O texto sem caractere de controle, para ir ao terminal.

    As perguntas vêm de qualquer visitante da landing. ESC, BEL ou quebra de
    linha chegariam crus ao terminal de quem administra e poderiam pintar,
    apagar ou reescrever linhas da saída. Cada um vira um espaço.
    """
    return "".join(c if c.isprintable() else " " for c in texto)


def _motivo_agrupado(motivo: str) -> str:
    """O motivo como entra na contagem: frase livre do modelo vira uma linha só."""
    return motivo if motivo in MOTIVOS_FIXOS else MOTIVO_MODELO_ESCALOU


def _dia_em_sp(coluna: Any) -> Any:
    return func.to_char(func.timezone(_FUSO, coluna), "YYYY-MM-DD")


async def _conta_por(db: AsyncSession, coluna: Any, desde: datetime, vazio: str) -> dict[str, int]:
    linhas = await db.execute(
        select(coluna, func.count())
        .where(HeloPublicaConversa.iniciada_em >= desde)
        .group_by(coluna)
    )
    return {(chave if chave is not None else vazio): n for chave, n in linhas.all()}


async def numeros(
    db: AsyncSession, *, agora: datetime, dias: int, fora_da_base: bool = False
) -> dict[str, Any]:
    """Os números dos últimos `dias` até `agora`. Só lê."""
    desde = agora - timedelta(days=dias)

    total = (
        await db.execute(
            select(func.count())
            .select_from(HeloPublicaConversa)
            .where(HeloPublicaConversa.iniciada_em >= desde)
        )
    ).scalar_one()

    dia = _dia_em_sp(HeloPublicaMensagem.criada_em)
    ia_por_dia = await db.execute(
        select(dia, func.count())
        .where(
            HeloPublicaMensagem.autor == "helo",
            HeloPublicaMensagem.via == "ia",
            HeloPublicaMensagem.criada_em >= desde,
        )
        .group_by(dia)
        .order_by(dia)
    )

    # Conversa ainda aberta não tem motivo: conta como "em andamento".
    por_motivo: dict[str, int] = {}
    for motivo, n in (
        await _conta_por(db, HeloPublicaConversa.motivo, desde, _EM_ANDAMENTO)
    ).items():
        chave = motivo if motivo == _EM_ANDAMENTO else _motivo_agrupado(motivo)
        por_motivo[chave] = por_motivo.get(chave, 0) + n

    resultado: dict[str, Any] = {
        "conversas": total,
        "por_desfecho": await _conta_por(db, HeloPublicaConversa.desfecho, desde, _EM_ANDAMENTO),
        "por_motivo": por_motivo,
        "por_aparelho": await _conta_por(db, HeloPublicaConversa.aparelho, desde, _NENHUM),
        "ia_por_dia": {d: n for d, n in ia_por_dia.all()},
    }

    if fora_da_base:
        # A pergunta é a última coisa que a pessoa ESCREVEU. O toque no botão
        # do aparelho, que vem depois quando a pergunta chegou antes, não é ela.
        pergunta = (
            select(HeloPublicaMensagem.conteudo)
            .where(
                HeloPublicaMensagem.conversa_id == HeloPublicaConversa.id,
                HeloPublicaMensagem.autor == "pessoa",
                HeloPublicaMensagem.via == "texto",
            )
            .order_by(HeloPublicaMensagem.criada_em.desc())
            .limit(1)
            .correlate(HeloPublicaConversa)
            .scalar_subquery()
        )
        quando = func.coalesce(HeloPublicaConversa.encerrada_em, HeloPublicaConversa.iniciada_em)
        linhas = await db.execute(
            select(
                HeloPublicaConversa.aparelho,
                _dia_em_sp(quando),
                pergunta,
                HeloPublicaConversa.motivo,
            )
            .where(
                HeloPublicaConversa.iniciada_em >= desde,
                # O que o modelo escalou também aponta o que falta na base:
                # a frase dele costuma dizer o quê.
                or_(
                    HeloPublicaConversa.motivo.in_(
                        (MOTIVO_FORA_DA_BASE, MOTIVO_SEM_MOTIVO, MOTIVO_MODELO_ESCALOU)
                    ),
                    HeloPublicaConversa.motivo.not_in(MOTIVOS_FIXOS),
                ),
            )
            .order_by(quando)
        )
        resultado["fora_da_base"] = [
            {"aparelho": aparelho, "data": data, "pergunta": texto, "motivo": motivo}
            for aparelho, data, texto, motivo in linhas.all()
        ]

    return resultado


def _imprime_contagem(titulo: str, contagem: dict[str, int], total: int) -> None:
    print(f"\n{titulo}")
    for chave, n in sorted(contagem.items(), key=lambda par: (-par[1], par[0])):
        pct = f"{n / total * 100:5.1f}%" if total else "     —"
        print(f"  {_limpo(chave):<40} {n:>6}  {pct}")


async def principal() -> int:
    parser = argparse.ArgumentParser(description="Os números da Helô pública.")
    parser.add_argument("--dias", type=int, default=30, help="janela em dias (padrão 30)")
    parser.add_argument(
        "--fora-da-base",
        action="store_true",
        help="lista as perguntas fora da base ou que o modelo escalou",
    )
    args = parser.parse_args()
    if args.dias <= 0:
        print("--dias tem que ser maior que zero.")
        return 1

    url = os.environ.get("DATABASE_URL")
    if not url:
        print("DATABASE_URL não definida. Exporte-a antes de rodar.")
        return 1

    engine = create_async_engine(url)
    try:
        async with async_sessionmaker(engine)() as db:
            n = await numeros(
                db, agora=datetime.now(UTC), dias=args.dias, fora_da_base=args.fora_da_base
            )
    finally:
        await engine.dispose()

    total = n["conversas"]
    print(f"Helô pública — últimos {args.dias} dias: {total} conversa(s)")
    if not total and not n["ia_por_dia"]:
        return 0

    _imprime_contagem("Por desfecho", n["por_desfecho"], total)
    _imprime_contagem("Por motivo", n["por_motivo"], total)
    por_aparelho = {_NOMES.get(k, k): v for k, v in n["por_aparelho"].items()}
    _imprime_contagem("Por aparelho", por_aparelho, total)

    print("\nRespostas da IA por dia (horário de São Paulo)")
    if not n["ia_por_dia"]:
        print("  nenhuma")
    for dia, quantas in n["ia_por_dia"].items():
        print(f"  {dia}  {quantas:>5}")

    if args.fora_da_base:
        lista = n["fora_da_base"]
        print(
            f"\nPerguntas fora da base ou escaladas pelo modelo ({len(lista)})"
            " — o que falta nos manuais"
        )
        for item in lista:
            nome = _NOMES.get(item["aparelho"], item["aparelho"] or _NENHUM)
            texto = item["pergunta"] if item["pergunta"] is not None else "(texto já apagado)"
            print(f"  {item['data']}  {_limpo(nome):<16} {_limpo(texto)}")
            if item["motivo"] != MOTIVO_FORA_DA_BASE:
                print(f"  {'':<10}  {'':<16} motivo: {_limpo(item['motivo'])}")

    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(principal()))
