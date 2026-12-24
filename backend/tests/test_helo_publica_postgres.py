"""
O motor da conversa da Helô pública, contra PostgreSQL de verdade.

O banco é de verdade porque o que se garante aqui é gravação: a mensagem da
pessoa fica guardada antes de a IA ser chamada, a conversa largada vira "sem
fim", o teto diário conta as falas do dia em São Paulo. A rede não: o
embedding, a busca e o modelo são dublês, e o modelo nasce contando as vezes
em que foi chamado — "não chamou o modelo" é afirmação dos testes, não
suposição.
"""

import asyncio
import shutil
import uuid
from contextlib import suppress
from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, MagicMock

import pytest
import pytest_asyncio
from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.models.models import Base, HeloPublicaConversa, HeloPublicaMensagem, Product
from app.services import helo_publica
from app.services.helo_base import NADA_ENCONTRADO, TrechoRecuperado
from app.services.helo_publica import abertura, conversa, reserva, resolve_produto
from app.services.helo_publica_regras import (
    DESFECHO_CHAMADO,
    DESFECHO_RESOLVIDA,
    DESFECHO_SEM_FIM,
    MOTIVO_CERTIFICADO,
    MOTIVO_CONTATO_NA_RESPOSTA,
    MOTIVO_FORA_DA_BASE,
    MOTIVO_IA_FORA,
    MOTIVO_IA_OCUPADA,
    MOTIVO_RESOLVIDA,
    MOTIVO_SEM_FIM,
    MOTIVO_SEM_MOTIVO,
    MOTIVO_TETO_DE_TROCAS,
    MOTIVO_TETO_DIARIO,
    MOTIVO_TROCOU_DE_APARELHO,
)
from app.services.helo_publica_textos import (
    ABERTURA,
    BOTOES_DE_APARELHO,
    BOTOES_INICIAIS,
    CERTIFICADO,
    DEPOIS_DOS_BOTOES_DA_ABERTURA,
    NAO_CONSIGO,
    QUAL_APARELHO,
    RESOLVIDA_PADRAO,
    TROCAR_DE_APARELHO,
    Parte,
    qual_duvida,
)
from tests.test_dashboard_postgres import _sobe_postgres

# 15h em São Paulo, numa quinta-feira.
_T0 = datetime(2026, 12, 24, 18, 0, tzinfo=UTC)
_RESPOSTA_DO_MODELO = "1. Segure o botão por três segundos.\n\nFonte: Manual do Titan, seção 6."
_TRECHO = TrechoRecuperado(
    secao="6. Ligar", conteudo="Segure o botão.", documento="Manual do Titan", distancia=0.1
)


@pytest.fixture(scope="module")
def url_do_banco():
    url, recurso = _sobe_postgres()
    if url is None:
        pytest.skip("sem PostgreSQL: defina TEST_POSTGRES_URL ou instale pgserver")

    async def _monta() -> None:
        motor = create_async_engine(url)
        async with motor.begin() as conn:
            await conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
            await conn.run_sync(Base.metadata.create_all)
        await motor.dispose()

    asyncio.run(_monta())
    yield url

    if recurso is not None:
        servidor, pasta = recurso
        with suppress(Exception):
            servidor.cleanup()
        shutil.rmtree(pasta, ignore_errors=True)


@pytest_asyncio.fixture
async def db(url_do_banco):
    """Sessão numa transação revertida no fim — isolamento por teste."""
    motor = create_async_engine(url_do_banco)
    async with motor.connect() as conn:
        transacao = await conn.begin()
        async with async_sessionmaker(bind=conn, expire_on_commit=False)() as sessao:
            yield sessao
        await transacao.rollback()
    await motor.dispose()


@pytest.fixture(autouse=True)
def rede(monkeypatch):
    """
    A rede cortada no arquivo inteiro: embedding, busca e modelo são dublês.

    O modelo responde um procedimento comum; cada teste troca o que precisa.
    """
    dubles = MagicMock()
    dubles.embute_um = AsyncMock(return_value=[0.1] * 8)
    dubles.busca = AsyncMock(return_value=[_TRECHO])
    dubles.modelo = AsyncMock(return_value=_RESPOSTA_DO_MODELO)
    monkeypatch.setattr(helo_publica, "embute_um", dubles.embute_um)
    monkeypatch.setattr(helo_publica, "busca_trechos_do_aparelho", dubles.busca)
    monkeypatch.setattr(helo_publica, "responde_como_helo", dubles.modelo)
    monkeypatch.setattr(
        helo_publica, "get_settings", lambda: MagicMock(helo_publica_teto_diario_ia=500)
    )
    return dubles


@pytest_asyncio.fixture
async def titan(db):
    produto = Product(id=uuid.uuid4(), name="Titan", is_active=True)
    db.add(produto)
    await db.flush()
    return produto


async def _conversas(db):
    return list((await db.execute(select(HeloPublicaConversa))).scalars().all())


async def _mensagens(db, conversa_id):
    return [
        (m.autor, m.via, m.conteudo)
        for m in (
            await db.execute(
                select(HeloPublicaMensagem)
                .where(HeloPublicaMensagem.conversa_id == conversa_id)
                .order_by(HeloPublicaMensagem.criada_em)
            )
        ).scalars()
    ]


def _texto(fala_ou_partes) -> str:
    return "".join(p.texto for p in fala_ou_partes)


async def _com_titan_escolhido(db, antes_de=_T0):
    """
    Uma conversa com o Titan escolhido um minuto ANTES de `antes_de`, pronta
    para a dúvida escrita nessa hora.
    """
    r = await conversa(
        db,
        conversa_id=None,
        acao="aparelho",
        texto=None,
        agora=antes_de - timedelta(seconds=60),
    )
    r = await conversa(
        db,
        conversa_id=r.conversa_id,
        acao="aparelho:titan",
        texto=None,
        agora=antes_de - timedelta(seconds=55),
    )
    assert r.fala.mensagens == (qual_duvida("Titan"),)
    assert r.fala.botoes == (TROCAR_DE_APARELHO,)
    return r.conversa_id


# ── Abertura e reserva ─────────────────────────────────────────


def test_abertura_e_reserva():
    assert abertura().mensagens == (ABERTURA,)
    assert abertura().botoes == BOTOES_INICIAIS
    assert abertura().depois_dos_botoes == DEPOIS_DOS_BOTOES_DA_ABERTURA
    assert reserva().mensagens == (NAO_CONSIGO,)
    assert reserva().botoes == BOTOES_INICIAIS


# ── Respostas prontas ──────────────────────────────────────────


@pytest.mark.asyncio
async def test_botao_do_certificado_grava_as_duas_mensagens_e_termina_resolvida(db, rede):
    r = await conversa(db, conversa_id=None, acao="certificado", texto=None, agora=_T0)

    assert r.conversa_id is None
    assert r.fala.mensagens == (CERTIFICADO,)
    assert r.fala.botoes == BOTOES_INICIAIS

    [c] = await _conversas(db)
    assert c.desfecho == DESFECHO_RESOLVIDA
    assert c.motivo == MOTIVO_CERTIFICADO
    assert c.encerrada_em is not None
    assert await _mensagens(db, c.id) == [
        ("pessoa", "botao", "Quero meu certificado"),
        ("helo", "pronta", _texto(CERTIFICADO)),
    ]
    rede.modelo.assert_not_awaited()
    rede.embute_um.assert_not_awaited()


@pytest.mark.asyncio
async def test_texto_sem_aparelho_mostra_a_lista_e_a_duvida_segue_depois_da_escolha(
    db, rede, titan
):
    r1 = await conversa(db, conversa_id=None, acao=None, texto="o visor não acende", agora=_T0)

    assert r1.conversa_id is not None
    assert r1.fala.mensagens == (QUAL_APARELHO,)
    assert r1.fala.botoes == BOTOES_DE_APARELHO
    c = await db.get(HeloPublicaConversa, r1.conversa_id)
    assert c.pergunta_pendente == "o visor não acende"
    rede.modelo.assert_not_awaited()

    r2 = await conversa(
        db,
        conversa_id=r1.conversa_id,
        acao="aparelho:titan",
        texto=None,
        agora=_T0 + timedelta(minutes=1),
    )

    assert r2.conversa_id == r1.conversa_id
    assert r2.fala.mensagens == ((Parte(_RESPOSTA_DO_MODELO),),)
    assert r2.fala.botoes == (TROCAR_DE_APARELHO,)
    rede.embute_um.assert_awaited_once_with("o visor não acende")
    [aparelho_buscado, _vetor] = rede.busca.await_args.args[1:]
    assert (aparelho_buscado.chave, aparelho_buscado.produto_id) == ("titan", titan.id)
    sistema, contexto = rede.modelo.await_args.args
    assert "[APARELHO]\nAparelho escolhido na janelinha: Titan" in contexto
    assert "filtrados pelo aparelho escolhido" in contexto
    assert "Pessoa: o visor não acende\nHelô: Qual é o seu aparelho?\nPessoa: Titan" in contexto
    assert "CADASTRO" not in sistema

    await db.refresh(c)
    assert c.pergunta_pendente is None
    assert (c.aparelho, c.produto_id, c.trocas, c.desfecho) == ("titan", titan.id, 1, None)
    assert (await _mensagens(db, c.id))[-1] == ("helo", "ia", _RESPOSTA_DO_MODELO)


# ── Quando a IA falha ou não resolve ───────────────────────────


@pytest.mark.asyncio
async def test_mensagem_da_pessoa_fica_gravada_mesmo_se_a_ia_explodir(db, rede, titan):
    conversa_id = await _com_titan_escolhido(db)
    rede.modelo.side_effect = RuntimeError("DeepSeek fora do ar")

    r = await conversa(
        db,
        conversa_id=conversa_id,
        acao=None,
        texto="o visor não acende",
        agora=_T0 + timedelta(minutes=1),
    )

    assert r.conversa_id is None
    assert r.fala.mensagens == (NAO_CONSIGO,)
    assert r.fala.botoes == BOTOES_INICIAIS
    mensagens = await _mensagens(db, conversa_id)
    assert ("pessoa", "texto", "o visor não acende") in mensagens
    assert mensagens[-1] == ("helo", "ia", _texto(NAO_CONSIGO))
    c = await db.get(HeloPublicaConversa, conversa_id)
    assert (c.desfecho, c.motivo) == (DESFECHO_CHAMADO, MOTIVO_IA_FORA)


@pytest.mark.asyncio
async def test_embedding_fora_vai_ao_chamado_sem_chamar_o_modelo(db, rede, titan):
    conversa_id = await _com_titan_escolhido(db)
    rede.embute_um.return_value = None

    r = await conversa(db, conversa_id=conversa_id, acao=None, texto="o visor", agora=_T0)

    assert r.fala.mensagens == (NAO_CONSIGO,)
    rede.modelo.assert_not_awaited()
    c = await db.get(HeloPublicaConversa, conversa_id)
    assert c.motivo == MOTIVO_IA_FORA


@pytest.mark.asyncio
async def test_modelo_mudo_vai_ao_chamado(db, rede, titan):
    conversa_id = await _com_titan_escolhido(db)
    rede.modelo.return_value = "   "

    r = await conversa(db, conversa_id=conversa_id, acao=None, texto="o visor", agora=_T0)

    assert r.fala.mensagens == (NAO_CONSIGO,)
    c = await db.get(HeloPublicaConversa, conversa_id)
    assert c.motivo == MOTIVO_IA_FORA


@pytest.mark.asyncio
async def test_busca_vazia_nao_chama_o_modelo_e_vai_para_o_chamado(db, rede, titan):
    conversa_id = await _com_titan_escolhido(db)
    rede.busca.return_value = []

    r = await conversa(
        db, conversa_id=conversa_id, acao=None, texto="como pareio no app", agora=_T0
    )

    assert r.conversa_id is None
    assert r.fala.mensagens == (NAO_CONSIGO,)
    rede.modelo.assert_not_awaited()
    c = await db.get(HeloPublicaConversa, conversa_id)
    assert (c.desfecho, c.motivo) == (DESFECHO_CHAMADO, MOTIVO_FORA_DA_BASE)
    assert (await _mensagens(db, conversa_id))[-1] == ("helo", "pronta", _texto(NAO_CONSIGO))


@pytest.mark.asyncio
async def test_seguimento_busca_pelo_assunto_e_nao_so_pela_ultima_frase(db, rede, titan):
    """
    "não funcionou" sozinho não acha trecho nenhum: a busca do seguimento leva
    o assunto da conversa, não só a última frase.
    """
    conversa_id = await _com_titan_escolhido(db)
    await conversa(db, conversa_id=conversa_id, acao=None, texto="como ligo o Titan", agora=_T0)

    await conversa(
        db,
        conversa_id=conversa_id,
        acao=None,
        texto="não funcionou",
        agora=_T0 + timedelta(minutes=1),
    )

    primeira, seguimento = (c.args[0] for c in rede.embute_um.await_args_list)
    assert primeira == "como ligo o Titan"
    assert "como ligo o Titan" in seguimento
    assert "não funcionou" in seguimento


def test_assunto_de_conversa_longa_fica_com_a_primeira_e_a_ultima_fala():
    from types import SimpleNamespace

    falas = [SimpleNamespace(autor="pessoa", via="texto", conteudo=letra * 900) for letra in "abc"]
    falas.insert(1, SimpleNamespace(autor="helo", via="ia", conteudo="z" * 900))

    assunto = helo_publica._assunto(falas)

    assert len(assunto) <= 1500
    assert assunto.startswith("a" * 600)
    assert assunto.endswith("c" * 600)
    assert "b" not in assunto
    assert "z" not in assunto


@pytest.mark.asyncio
async def test_seguimento_com_busca_vazia_ainda_chama_o_modelo_e_fecha_resolvida(db, rede, titan):
    """
    "Funcionou, obrigada!" não é dúvida fora da base: o modelo é chamado, com a
    base marcada NADA ENCONTRADO, e pode fechar como resolvida.
    """
    conversa_id = await _com_titan_escolhido(db)
    await conversa(db, conversa_id=conversa_id, acao=None, texto="como ligo o Titan", agora=_T0)
    rede.busca.return_value = []
    rede.modelo.return_value = "Que bom que deu certo!\nRESOLVIDA:"

    r = await conversa(
        db,
        conversa_id=conversa_id,
        acao=None,
        texto="Funcionou, obrigada!",
        agora=_T0 + timedelta(minutes=1),
    )

    assert rede.modelo.await_count == 2
    assert NADA_ENCONTRADO in rede.modelo.await_args.args[1]
    assert r.fala.mensagens == ((Parte("Que bom que deu certo!"),),)
    c = await db.get(HeloPublicaConversa, conversa_id)
    assert (c.desfecho, c.motivo) == (DESFECHO_RESOLVIDA, MOTIVO_RESOLVIDA)


@pytest.mark.asyncio
async def test_embedding_e_modelo_rodam_sem_transacao_aberta(db, rede, titan):
    """
    O modelo leva segundos para responder. Nesse tempo a conexão do banco
    volta para o pool, em vez de ficar presa esperando a IA.
    """
    conversa_id = await _com_titan_escolhido(db)
    aberta = {}

    async def embute(_texto):
        aberta["embedding"] = db.in_transaction()
        return [0.1] * 8

    async def modelo(_sistema, _contexto):
        aberta["modelo"] = db.in_transaction()
        return _RESPOSTA_DO_MODELO

    rede.embute_um.side_effect = embute
    rede.modelo.side_effect = modelo

    r = await conversa(db, conversa_id=conversa_id, acao=None, texto="como ligo o Titan", agora=_T0)

    assert aberta == {"embedding": False, "modelo": False}
    assert r.fala.mensagens == ((Parte(_RESPOSTA_DO_MODELO),),)


@pytest.mark.asyncio
async def test_com_as_vagas_da_ia_cheias_responde_na_hora_sem_esperar(db, rede, titan, monkeypatch):
    monkeypatch.setattr(helo_publica, "_VAGAS_DA_IA", asyncio.Semaphore(0))
    conversa_id = await _com_titan_escolhido(db)

    r = await conversa(db, conversa_id=conversa_id, acao=None, texto="como ligo o Titan", agora=_T0)

    assert r.conversa_id is None
    assert r.fala.mensagens == (NAO_CONSIGO,)
    rede.embute_um.assert_not_awaited()
    rede.modelo.assert_not_awaited()
    c = await db.get(HeloPublicaConversa, conversa_id)
    assert (c.desfecho, c.motivo) == (DESFECHO_CHAMADO, MOTIVO_IA_OCUPADA)
    assert (await _mensagens(db, conversa_id))[-1] == ("helo", "pronta", _texto(NAO_CONSIGO))


@pytest.mark.asyncio
async def test_a_vaga_da_ia_volta_depois_da_resposta(db, rede, titan, monkeypatch):
    monkeypatch.setattr(helo_publica, "_VAGAS_DA_IA", asyncio.Semaphore(1))
    rede.modelo.side_effect = [RuntimeError("caiu"), _RESPOSTA_DO_MODELO]

    for n in range(2):
        conversa_id = await _com_titan_escolhido(db, antes_de=_T0 + timedelta(minutes=n))
        await conversa(
            db,
            conversa_id=conversa_id,
            acao=None,
            texto="como ligo o Titan",
            agora=_T0 + timedelta(minutes=n),
        )

    assert rede.modelo.await_count == 2


@pytest.mark.asyncio
async def test_busca_que_estoura_no_banco_vira_fora_da_base_sem_perder_a_conversa(db, rede, titan):
    conversa_id = await _com_titan_escolhido(db)

    async def _busca_que_estoura(sessao, *_args, **_kwargs):
        # Erro DE VERDADE no banco: aborta a transação se não houver SAVEPOINT.
        await sessao.execute(text("SELECT * FROM tabela_que_nao_existe"))

    rede.busca.side_effect = _busca_que_estoura

    r = await conversa(db, conversa_id=conversa_id, acao=None, texto="o visor", agora=_T0)

    assert r.fala.mensagens == (NAO_CONSIGO,)
    rede.modelo.assert_not_awaited()
    c = await db.get(HeloPublicaConversa, conversa_id)
    assert c.motivo == MOTIVO_FORA_DA_BASE
    assert ("pessoa", "texto", "o visor") in await _mensagens(db, conversa_id)


@pytest.mark.asyncio
async def test_modelo_escalou_a_pessoa_recebe_o_texto_fixo_e_nao_o_do_modelo(db, rede, titan):
    conversa_id = await _com_titan_escolhido(db)
    rede.modelo.return_value = "Leve na assistência da rua tal.\nESCALAR: garantia"

    r = await conversa(db, conversa_id=conversa_id, acao=None, texto="está na garantia?", agora=_T0)

    assert r.conversa_id is None
    assert r.fala.mensagens == (NAO_CONSIGO,)
    assert "rua tal" not in _texto(r.fala.mensagens[0])
    c = await db.get(HeloPublicaConversa, conversa_id)
    assert (c.desfecho, c.motivo) == (DESFECHO_CHAMADO, "garantia")
    assert (await _mensagens(db, conversa_id))[-1] == ("helo", "ia", _texto(NAO_CONSIGO))


@pytest.mark.asyncio
async def test_escalar_sem_motivo_fica_registrado_como_tal(db, rede, titan):
    conversa_id = await _com_titan_escolhido(db)
    rede.modelo.return_value = "ESCALAR:"

    await conversa(db, conversa_id=conversa_id, acao=None, texto="e agora?", agora=_T0)

    c = await db.get(HeloPublicaConversa, conversa_id)
    assert c.motivo == MOTIVO_SEM_MOTIVO


@pytest.mark.asyncio
async def test_motivo_longo_do_modelo_cabe_na_coluna(db, rede, titan):
    conversa_id = await _com_titan_escolhido(db)
    rede.modelo.return_value = "ESCALAR: " + "x" * 500

    await conversa(db, conversa_id=conversa_id, acao=None, texto="e agora?", agora=_T0)

    c = await db.get(HeloPublicaConversa, conversa_id)
    assert c.motivo == "x" * 200


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("linha", "fala"),
    [("SERVICOS:", "servicos"), ("CERTIFICADO:", "certificado")],
)
async def test_servicos_e_certificado_pelo_modelo_viram_a_resposta_pronta(
    db, rede, titan, linha, fala
):
    from app.services.helo_publica_textos import SERVICOS

    conversa_id = await _com_titan_escolhido(db)
    rede.modelo.return_value = f"Isso é com outra equipe.\n{linha}"

    r = await conversa(db, conversa_id=conversa_id, acao=None, texto="e o laudo?", agora=_T0)

    esperada = {"servicos": SERVICOS, "certificado": CERTIFICADO}[fala]
    assert r.fala.mensagens == (esperada,)
    assert r.conversa_id is None


@pytest.mark.asyncio
async def test_trocar_de_aparelho_encerra_e_a_proxima_escolha_abre_outra_conversa(db, rede, titan):
    """Histórico e contagem do aparelho anterior não vão para o novo (5.5)."""
    antiga = await _com_titan_escolhido(db)
    r = await conversa(db, conversa_id=antiga, acao=None, texto="o visor não acende", agora=_T0)
    assert r.conversa_id == antiga

    r = await conversa(
        db,
        conversa_id=antiga,
        acao="trocar_aparelho",
        texto=None,
        agora=_T0 + timedelta(minutes=1),
    )

    assert r.conversa_id is None
    assert r.fala.mensagens == (QUAL_APARELHO,)
    assert r.fala.botoes == BOTOES_DE_APARELHO
    c = await db.get(HeloPublicaConversa, antiga)
    assert (c.desfecho, c.motivo, c.aparelho) == (
        DESFECHO_SEM_FIM,
        MOTIVO_TROCOU_DE_APARELHO,
        "titan",
    )
    assert c.encerrada_em is not None
    assert (await _mensagens(db, antiga))[-2:] == [
        ("pessoa", "botao", "Trocar de aparelho"),
        ("helo", "pronta", "Qual é o seu aparelho?"),
    ]

    r = await conversa(
        db,
        conversa_id=None,
        acao="aparelho:mercury",
        texto=None,
        agora=_T0 + timedelta(minutes=2),
    )

    assert r.conversa_id not in (None, antiga)
    assert r.fala.mensagens == (qual_duvida("Mercury"),)
    assert r.fala.botoes == (TROCAR_DE_APARELHO,)
    nova = await db.get(HeloPublicaConversa, r.conversa_id)
    assert (nova.aparelho, nova.trocas, nova.desfecho) == ("mercury", 0, None)
    assert await _mensagens(db, nova.id) == [
        ("pessoa", "botao", "Mercury"),
        ("helo", "pronta", _texto(qual_duvida("Mercury"))),
    ]


@pytest.mark.asyncio
async def test_resolvida_pelo_modelo_fecha_e_devolve_os_tres_botoes(db, rede, titan):
    conversa_id = await _com_titan_escolhido(db)
    rede.modelo.return_value = "Que ótimo que funcionou!\nRESOLVIDA:"

    r = await conversa(db, conversa_id=conversa_id, acao=None, texto="deu certo!", agora=_T0)

    assert r.conversa_id is None
    assert r.fala.mensagens == ((Parte("Que ótimo que funcionou!"),),)
    assert r.fala.botoes == BOTOES_INICIAIS
    c = await db.get(HeloPublicaConversa, conversa_id)
    assert (c.desfecho, c.motivo) == (DESFECHO_RESOLVIDA, MOTIVO_RESOLVIDA)


@pytest.mark.asyncio
async def test_resposta_do_modelo_com_telefone_vira_a_mensagem_fixa(db, rede, titan):
    """O modelo não passa contato: telefone na fala vira a mensagem de abrir chamado."""
    conversa_id = await _com_titan_escolhido(db)
    rede.modelo.return_value = "Liga no (11) 91234-5678 que a gente resolve."

    r = await conversa(db, conversa_id=conversa_id, acao=None, texto="como ligo", agora=_T0)

    assert r.conversa_id is None
    assert r.fala.mensagens == (NAO_CONSIGO,)
    c = await db.get(HeloPublicaConversa, conversa_id)
    assert (c.desfecho, c.motivo) == (DESFECHO_CHAMADO, MOTIVO_CONTATO_NA_RESPOSTA)
    assert (await _mensagens(db, conversa_id))[-1] == ("helo", "ia", _texto(NAO_CONSIGO))


@pytest.mark.asyncio
async def test_resolvida_com_whatsapp_fecha_com_a_frase_padrao(db, rede, titan):
    conversa_id = await _com_titan_escolhido(db)
    rede.modelo.return_value = "Que bom! Qualquer coisa chama no WhatsApp.\nRESOLVIDA:"

    r = await conversa(db, conversa_id=conversa_id, acao=None, texto="deu certo!", agora=_T0)

    assert r.fala.mensagens == (RESOLVIDA_PADRAO,)
    c = await db.get(HeloPublicaConversa, conversa_id)
    assert (c.desfecho, c.motivo) == (DESFECHO_RESOLVIDA, MOTIVO_RESOLVIDA)


@pytest.mark.asyncio
async def test_resolvida_sem_texto_usa_a_frase_padrao(db, rede, titan):
    conversa_id = await _com_titan_escolhido(db)
    rede.modelo.return_value = "RESOLVIDA:"

    r = await conversa(db, conversa_id=conversa_id, acao=None, texto="deu certo!", agora=_T0)

    assert r.fala.mensagens == (RESOLVIDA_PADRAO,)


# ── Os tetos ───────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_teto_de_trocas_leva_ao_chamado_na_setima_pergunta(db, rede, titan):
    conversa_id = await _com_titan_escolhido(db)

    for n in range(6):
        r = await conversa(
            db,
            conversa_id=conversa_id,
            acao=None,
            texto=f"ainda não funcionou ({n})",
            agora=_T0 + timedelta(minutes=n + 1),
        )
        assert r.conversa_id == conversa_id
        assert r.fala.mensagens == ((Parte(_RESPOSTA_DO_MODELO),),)

    r = await conversa(
        db,
        conversa_id=conversa_id,
        acao=None,
        texto="ainda não funcionou (7)",
        agora=_T0 + timedelta(minutes=8),
    )

    assert r.conversa_id is None
    assert r.fala.mensagens == (NAO_CONSIGO,)
    assert rede.modelo.await_count == 6
    c = await db.get(HeloPublicaConversa, conversa_id)
    assert (c.trocas, c.desfecho, c.motivo) == (6, DESFECHO_CHAMADO, MOTIVO_TETO_DE_TROCAS)


@pytest.mark.asyncio
async def test_teto_diario_nao_chama_o_modelo(db, rede, titan, monkeypatch):
    monkeypatch.setattr(
        helo_publica, "get_settings", lambda: MagicMock(helo_publica_teto_diario_ia=1)
    )
    primeira = await _com_titan_escolhido(db)
    r = await conversa(db, conversa_id=primeira, acao=None, texto="o visor", agora=_T0)
    assert r.fala.mensagens == ((Parte(_RESPOSTA_DO_MODELO),),)

    # Outra conversa, outra pessoa: o teto é a soma do dia, não por conversa.
    segunda = await _com_titan_escolhido(db, antes_de=_T0 + timedelta(hours=2))
    r = await conversa(
        db, conversa_id=segunda, acao=None, texto="o visor", agora=_T0 + timedelta(hours=2)
    )

    assert r.fala.mensagens == (NAO_CONSIGO,)
    assert rede.modelo.await_count == 1
    rede.embute_um.assert_awaited_once()
    c = await db.get(HeloPublicaConversa, segunda)
    assert c.motivo == MOTIVO_TETO_DIARIO
    assert (await _mensagens(db, segunda))[-1][1] == "pronta"

    # Os botões continuam funcionando com o teto batido.
    r = await conversa(db, conversa_id=None, acao="certificado", texto=None, agora=_T0)
    assert r.fala.mensagens == (CERTIFICADO,)


@pytest.mark.asyncio
async def test_teto_diario_volta_a_zero_na_meia_noite_de_sao_paulo(db, rede, titan, monkeypatch):
    monkeypatch.setattr(
        helo_publica, "get_settings", lambda: MagicMock(helo_publica_teto_diario_ia=1)
    )
    # 23h50 do dia 24 em São Paulo (02h50 do dia 25 em UTC).
    noite = datetime(2026, 12, 25, 2, 50, tzinfo=UTC)
    primeira = await _com_titan_escolhido(db, antes_de=noite)
    await conversa(db, conversa_id=primeira, acao=None, texto="o visor", agora=noite)

    # 00h20 do dia 25 em São Paulo: dia novo, teto zerado.
    madrugada = noite + timedelta(minutes=30)
    segunda = await _com_titan_escolhido(db, antes_de=madrugada)
    r = await conversa(db, conversa_id=segunda, acao=None, texto="o visor", agora=madrugada)

    assert r.fala.mensagens == ((Parte(_RESPOSTA_DO_MODELO),),)
    assert rede.modelo.await_count == 2


# ── Aparelho sem produto e conversa velha ──────────────────────


@pytest.mark.asyncio
async def test_aparelho_sem_produto_no_banco_termina_fora_da_base(db, rede):
    # Nenhum produto "Deimos" no banco (nome diferente ou produto inativo).
    db.add(Product(id=uuid.uuid4(), name="Deimos", is_active=False))
    await db.flush()
    r = await conversa(db, conversa_id=None, acao="aparelho:deimos", texto=None, agora=_T0)
    assert r.fala.mensagens == (qual_duvida("Deimos"),)

    r = await conversa(
        db, conversa_id=r.conversa_id, acao=None, texto="o visor não acende", agora=_T0
    )

    assert r.conversa_id is None
    assert r.fala.mensagens == (NAO_CONSIGO,)
    rede.embute_um.assert_not_awaited()
    rede.busca.assert_not_awaited()
    rede.modelo.assert_not_awaited()
    [c] = await _conversas(db)
    assert (c.aparelho, c.produto_id) == ("deimos", None)
    assert (c.desfecho, c.motivo) == (DESFECHO_CHAMADO, MOTIVO_FORA_DA_BASE)


@pytest.mark.asyncio
async def test_conversa_desconhecida_encerrada_ou_parada_abre_outra(db, rede):
    # Desconhecida: um id que nunca existiu abre conversa nova, sem 500.
    desconhecido = uuid.uuid4()
    r = await conversa(db, conversa_id=desconhecido, acao="aparelho", texto=None, agora=_T0)
    assert r.conversa_id not in (None, desconhecido)

    # Encerrada: a do certificado terminou; o id dela não reabre nada.
    await conversa(db, conversa_id=None, acao="certificado", texto=None, agora=_T0)
    encerrada = next(c for c in await _conversas(db) if c.desfecho == DESFECHO_RESOLVIDA)
    r = await conversa(db, conversa_id=encerrada.id, acao="aparelho", texto=None, agora=_T0)
    assert r.conversa_id not in (None, encerrada.id)
    await db.refresh(encerrada)
    assert encerrada.desfecho == DESFECHO_RESOLVIDA

    # Parada há 29 minutos ainda é a mesma conversa.
    viva = r.conversa_id
    r = await conversa(
        db, conversa_id=viva, acao="aparelho", texto=None, agora=_T0 + timedelta(minutes=29)
    )
    assert r.conversa_id == viva

    # Parada há 31 minutos: vira "sem fim" na hora, e abre outra.
    r = await conversa(
        db, conversa_id=viva, acao="aparelho", texto=None, agora=_T0 + timedelta(minutes=60)
    )
    assert r.conversa_id not in (None, viva)
    parada = await db.get(HeloPublicaConversa, viva)
    await db.refresh(parada)
    assert (parada.desfecho, parada.motivo) == (DESFECHO_SEM_FIM, MOTIVO_SEM_FIM)
    assert parada.encerrada_em - parada.ultima_mensagem_em == timedelta(minutes=30)


@pytest.mark.asyncio
async def test_acao_desconhecida_nao_grava_nada(db):
    with pytest.raises(ValueError):
        await conversa(db, conversa_id=None, acao="apagar_tudo", texto=None, agora=_T0)
    assert await _conversas(db) == []


@pytest.mark.asyncio
async def test_resolve_produto_casa_nome_com_espaco_e_caixa_diferentes(db):
    iblow = Product(id=uuid.uuid4(), name="iBlow 10 Pro", is_active=True)
    mark = Product(id=uuid.uuid4(), name="MARK-X", is_active=True)
    # Inativo não conta, nem para casar nem para empatar.
    db.add_all([iblow, mark, Product(id=uuid.uuid4(), name="iblow10pro", is_active=False)])
    await db.flush()

    assert await resolve_produto(db, "iblow10-pro") == iblow.id
    assert await resolve_produto(db, "mark-x") == mark.id
    assert await resolve_produto(db, "titan") is None


@pytest.mark.asyncio
async def test_resolve_produto_com_dois_casando_conta_como_nenhum(db):
    db.add_all(
        [
            Product(id=uuid.uuid4(), name="Titan", is_active=True),
            Product(id=uuid.uuid4(), name="TITAN", is_active=True),
        ]
    )
    await db.flush()

    assert await resolve_produto(db, "titan") is None


@pytest.mark.asyncio
async def test_cada_toque_grava_a_fala_da_pessoa_e_a_da_helo(db, titan):
    await conversa(db, conversa_id=None, acao="aparelho:titan", texto=None, agora=_T0)
    total = (await db.execute(select(func.count()).select_from(HeloPublicaMensagem))).scalar()
    assert total == 2


@pytest_asyncio.fixture
async def db_que_commita(url_do_banco):
    """
    Sessão em que o commit vale de verdade (vira RELEASE SAVEPOINT) e o
    rollback desfaz só o que veio depois dele — o comportamento de produção,
    dentro de uma transação externa que o teste ainda desfaz no fim.
    """
    motor = create_async_engine(url_do_banco)
    async with motor.connect() as conn:
        transacao = await conn.begin()
        async with async_sessionmaker(
            bind=conn, expire_on_commit=False, join_transaction_mode="create_savepoint"
        )() as sessao:
            yield sessao
        await transacao.rollback()
    await motor.dispose()


@pytest.mark.asyncio
async def test_falha_depois_da_mensagem_nao_apaga_o_que_a_pessoa_escreveu(db_que_commita, rede):
    """
    O primeiro commit é a garantia: uma falha que não é do banco estoura até o
    endpoint (500, e a janelinha mostra a reserva), a sessão é desfeita — e o
    que a pessoa escreveu continua guardado.
    """
    db = db_que_commita
    db.add(Product(id=uuid.uuid4(), name="Titan", is_active=True))
    await db.commit()
    conversa_id = await _com_titan_escolhido(db)
    rede.busca.side_effect = RuntimeError("falha inesperada")

    with pytest.raises(RuntimeError):
        await conversa(db, conversa_id=conversa_id, acao=None, texto="o visor some", agora=_T0)
    await db.rollback()

    assert ("pessoa", "texto", "o visor some") in await _mensagens(db, conversa_id)
