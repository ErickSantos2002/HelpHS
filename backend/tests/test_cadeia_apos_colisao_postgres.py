"""
A cadeia da telefonia depois da colisão de revision ID, contra PostgreSQL real.

O QUE ACONTECEU, E POR QUE ESTE ARQUIVO EXISTE
-----------------------------------------------
A migration do ramal nasceu com o id `j6e7f8a9b0c1`, escolhido seguindo o
padrão visual da cadeia ("cada caractere +1"). Outra frente fez a mesma conta
para o histórico de aceites da LGPD, e a dela foi a produção primeiro.

Duas migrations diferentes com o mesmo id **não dão conflito de merge**: os
arquivos têm nomes distintos e nunca se tocam. `git merge` passa limpo, o CI
passa limpo, e o defeito só aparece no banco — `alembic_version` dizia
`j6e7f8a9b0c1`, a LGPD estava aplicada, e a coluna do ramal não existia. Um
`upgrade head` naquele estado pularia a migration do ramal para sempre.

É a mesma família do que a Fase 2B viu com as migrations irmãs: **o Alembic não
é verificável por diff de texto, e sim contando o grafo.**

O que estes testes prendem, partindo do estado REAL de produção:

* saindo de `j6e7f8a9b0c1` (LGPD aplicada), o upgrade roda SÓ as duas da
  telefonia e não tenta recriar `lgpd_consents`;
* a tabela da LGPD sobrevive intacta, com os dados que tinha;
* o downgrade volta até a LGPD — e PARA nela.
"""

import uuid

import pytest
from sqlalchemy import text

from tests.test_constraint_telefone_postgres import (  # noqa: F401
    _alembic,
    _conecta,
    banco,
    servidor,
)

# O ponto em que produção está de verdade, medido em 24/09/2026.
_PRODUCAO = "j6e7f8a9b0c1"
_RAMAL = "d68500999f24"
_DISPATCHING = "8d08cbca1768"
_SLA_ALERT_EVENTS = "f7a8b9c0d1e2"
_EMAIL_OUTBOX = "ae3cf7068dd6"

# A PONTA da cadeia. ⚠️ Toda migration nova precisa mover esta constante — é o
# preço de prender a ponta, e o preço é de propósito: uma migration irmã nascida
# com o mesmo pai criaria DOIS heads sem conflito textual nenhum, e foi assim
# que a colisão que nomeia este arquivo passou por todos os gates.
# Mover esta linha é o momento em que alguém OLHA para o grafo.
_OUTBOX_CONTA = "c8b8d6994fae"  # outbox de conta e autenticação (Fase 3C, 30/09/2026)
_DESFECHO = "k7f8g9h0i1j2"  # desfecho da chamada em ticket_calls (02/10/2026)
_PROTOCOLO = "0a17fd87823c"  # contador durável de protocolo (07/10/2026)
_FOTO_TERCEIROS = "l8g9h0i1j2k3"  # foto para outras pessoas: autorização (Fase 3B, 21/10/2026)
_IDEMPOTENCIA_CHAT = "m9h0i1j2k3l4"  # idempotência do envio no chat (D4, F1-B-04a, 03/11/2026)
_SEQUENCIA_CHAT = "n0i1j2k3l4m5"  # sequência do chat por chamado (F1-B-04c, 04/11/2026)
_ECE = "o1j2k3l4m5n6"  # empresa do equipamento (ECE-01, 17/11/2026)
_SLA_BIGINT = "t1c2l3o4s5e6"  # pausa de SLA em BIGINT (TICKET-CLOSE-01, 07/12/2026)
# Merge vazio das duas acima: a `t1c2` nasceu sobre a `n0i1` porque é ali que a API
# de produção está, e a `o1j2` também. O merge é o ÚNICO ponto da cadeia com dois pais.
_MERGE = "u9m8e7r6g5e4"
_HELO_SEM_CREDENCIAL = "v0s1e2n3h4a5"  # helo_chunks sem a marca de credencial (18/12/2026)
_KB_MANUAL = "w1m2a3n4u5a6"  # artigo da KB aponta o manual em PDF da Biblioteca (18/12/2026)
_HELO_PUBLICA = "h1e2l3o4p5u6"  # tabelas da Helô pública e da configuração geral (24/12/2026)
_HEAD = _HELO_PUBLICA


async def _versao(conn) -> str:
    return (await conn.execute(text("SELECT version_num FROM alembic_version"))).scalar_one()


@pytest.mark.asyncio
async def test_upgrade_a_partir_do_estado_real_de_producao(banco):  # noqa: F811
    """O teste que a colisão exige: sair de onde produção está e chegar inteiro."""
    # 1. Coloca o banco exatamente onde produção está.
    r = _alembic(banco, "upgrade", _PRODUCAO)
    assert r.returncode == 0, r.stderr[-2000:]

    engine = await _conecta(banco)
    async with engine.connect() as conn:
        assert await _versao(conn) == _PRODUCAO
        # A LGPD está aplicada, e é dela que este id é.
        assert (
            await conn.execute(text("SELECT to_regclass('public.lgpd_consents')"))
        ).scalar_one() == "lgpd_consents"
        # E o ramal ainda não existe.
        assert (
            await conn.execute(
                text(
                    "SELECT count(*) FROM information_schema.columns"
                    " WHERE table_name='users' AND column_name='api4com_extension'"
                )
            )
        ).scalar_one() == 0
        # Uma linha na tabela da LGPD, para provar depois que nada a recriou.
        marca = str(uuid.uuid4())
        await conn.execute(
            text(
                "INSERT INTO users (id, name, email, password, role, status, phone,"
                " lgpd_consent, created_at, updated_at)"
                " VALUES (gen_random_uuid(), 'Quem Aceitou', :e, 'hash', 'client',"
                " 'active', '+5581999999999', true, now(), now())"
            ),
            {"e": f"{marca}@x.com"},
        )
    await engine.dispose()

    # 2. O upgrade que produção receberia.
    r = _alembic(banco, "upgrade", "head")
    assert r.returncode == 0, r.stderr[-2000:]

    engine = await _conecta(banco)
    async with engine.connect() as conn:
        assert await _versao(conn) == _HEAD

        # A LGPD continua de pé, e NÃO foi recriada — a linha de antes está lá.
        assert (
            await conn.execute(text("SELECT to_regclass('public.lgpd_consents')"))
        ).scalar_one() == "lgpd_consents"
        assert (
            await conn.execute(
                text("SELECT count(*) FROM users WHERE email = :e"), {"e": f"{marca}@x.com"}
            )
        ).scalar_one() == 1, "o usuário sumiu: alguma coisa recriou a tabela"

        # E as duas da telefonia entraram.
        assert (
            await conn.execute(
                text(
                    "SELECT count(*) FROM information_schema.columns"
                    " WHERE table_name='users' AND column_name='api4com_extension'"
                )
            )
        ).scalar_one() == 1
        assert (
            await conn.execute(
                text("SELECT count(*) FROM pg_indexes WHERE indexname='uq_users_api4com_extension'")
            )
        ).scalar_one() == 1
        check = (
            await conn.execute(
                text(
                    "SELECT pg_get_constraintdef(oid) FROM pg_constraint"
                    " WHERE conname='ck_ticket_calls_status_conhecido'"
                )
            )
        ).scalar_one()
        assert "dispatching" in check
    await engine.dispose()


@pytest.mark.asyncio
async def test_downgrade_volta_ate_a_lgpd_e_para_nela(banco):  # noqa: F811
    """Desfaz a telefonia sem encostar no que já está em produção."""
    assert _alembic(banco, "upgrade", "head").returncode == 0

    r = _alembic(banco, "downgrade", _PRODUCAO)
    assert r.returncode == 0, r.stderr[-2000:]

    engine = await _conecta(banco)
    async with engine.connect() as conn:
        assert await _versao(conn) == _PRODUCAO
        # A telefonia saiu...
        assert (
            await conn.execute(
                text(
                    "SELECT count(*) FROM information_schema.columns"
                    " WHERE table_name='users' AND column_name='api4com_extension'"
                )
            )
        ).scalar_one() == 0
        # ...e a LGPD, que é de outra frente e está em produção, ficou.
        assert (
            await conn.execute(text("SELECT to_regclass('public.lgpd_consents')"))
        ).scalar_one() == "lgpd_consents"
    await engine.dispose()


def test_nenhum_revision_id_se_repete():
    """Guard de fonte: dois arquivos com o mesmo id não dão conflito de merge.

    Por isso a checagem é por CONTAGEM, não por diff — foi exatamente assim que
    a colisão passou por todos os gates e só apareceu no banco.
    """
    import re
    from collections import defaultdict
    from pathlib import Path

    versoes = Path(__file__).resolve().parents[1] / "alembic" / "versions"
    por_id = defaultdict(list)
    for arquivo in sorted(versoes.glob("*.py")):
        fonte = arquivo.read_text(encoding="utf-8")
        achado = re.search(r"^revision(?::\s*str)?\s*=\s*[\"']([^\"']+)", fonte, re.M)
        if achado:
            por_id[achado.group(1)].append(arquivo.name)

    repetidos = {k: v for k, v in por_id.items() if len(v) > 1}
    assert not repetidos, f"revision id repetido: {repetidos}"


def test_a_cadeia_tem_um_head_so_e_um_merge_so():
    import re
    from pathlib import Path

    versoes = Path(__file__).resolve().parents[1] / "alembic" / "versions"
    pai = {}
    for arquivo in versoes.glob("*.py"):
        fonte = arquivo.read_text(encoding="utf-8")
        rev = re.search(r"^revision(?::\s*str)?\s*=\s*[\"']([^\"']+)", fonte, re.M)
        down = re.search(r"^down_revision(?::[^=]*)?\s*=\s*(.+)$", fonte, re.M)
        if not rev:
            continue
        bruto = down.group(1).strip() if down else "None"
        # Tupla de pais: vazia na raiz, um na cadeia, dois no merge.
        pai[rev.group(1)] = tuple(re.findall(r"[\"']([^\"']+)[\"']", bruto))

    filhos = {p for pais in pai.values() for p in pais}
    heads = [r for r in pai if r not in filhos]
    assert heads == [_HEAD], f"heads: {heads}"
    merges = [r for r, pais in pai.items() if len(pais) > 1]
    assert merges == [_MERGE], f"merges: {merges}"

    # E a ordem que importa: LGPD antes do ramal, ramal antes do dispatching, o
    # aviso de SLA depois dele, a outbox de e-mail (Fase 3A) depois do aviso de
    # SLA, a outbox de conta/autenticação (Fase 3C, generaliza a mesma tabela)
    # depois dela, o desfecho da chamada depois dela, o contador de
    # protocolo depois dele, a autorização da foto (Fase 3B) depois dele, a
    # idempotência do chat (D4) depois dela, a sequência do chat por chamado
    # (F1-B-04c) depois dela; sobre ela, lado a lado, a empresa do equipamento
    # (ECE-01) e a pausa de SLA em BIGINT (TICKET-CLOSE-01), e o merge das duas
    # depois delas; a retirada da marca de credencial da Helô sobre o merge, o
    # manual em PDF do artigo da KB sobre ela, e as tabelas da Helô pública
    # sobre ele.
    # Cada elo é uma afirmação separada de propósito:
    # "tem um head só" não diz NADA sobre a ordem, e foi a ordem que a colisão
    # embaralhou.
    assert pai[_HELO_PUBLICA] == (_KB_MANUAL,)
    assert pai[_KB_MANUAL] == (_HELO_SEM_CREDENCIAL,)
    assert pai[_HELO_SEM_CREDENCIAL] == (_MERGE,)
    assert pai[_MERGE] == (_ECE, _SLA_BIGINT)
    assert pai[_ECE] == (_SEQUENCIA_CHAT,)
    assert pai[_SLA_BIGINT] == (_SEQUENCIA_CHAT,)
    assert pai[_SEQUENCIA_CHAT] == (_IDEMPOTENCIA_CHAT,)
    assert pai[_IDEMPOTENCIA_CHAT] == (_FOTO_TERCEIROS,)
    assert pai[_FOTO_TERCEIROS] == (_PROTOCOLO,)
    assert pai[_PROTOCOLO] == (_DESFECHO,)
    assert pai[_DESFECHO] == (_OUTBOX_CONTA,)
    assert pai[_OUTBOX_CONTA] == (_EMAIL_OUTBOX,)
    assert pai[_EMAIL_OUTBOX] == (_SLA_ALERT_EVENTS,)
    assert pai[_SLA_ALERT_EVENTS] == (_DISPATCHING,)
    assert pai[_DISPATCHING] == (_RAMAL,)
    assert pai[_RAMAL] == (_PRODUCAO,)

    alcancadas, pendentes = set(), [heads[0]]
    while pendentes:
        atual = pendentes.pop()
        if atual not in alcancadas:
            alcancadas.add(atual)
            pendentes.extend(pai[atual])
    assert alcancadas == set(pai), "a cadeia não alcança todas as revisões"
