"""
O motor da conversa da Helô pública: grava, decide e chama a IA.

O backend é o dono da conversa (desenho de 23/12/2026). Cada toque num botão e
cada mensagem escrita chegam aqui; o front só desenha o que recebe.

A ordem de `conversa` é a garantia que importa:

1. a mensagem da pessoa é gravada e COMMITADA antes de qualquer chamada de IA
   — o que ela escreveu fica guardado mesmo se o embedding, a busca ou o
   modelo caírem depois;
2. `decide` (função pura, em `helo_publica_regras.py`) escolhe o passo;
3. a fala da Helô e o desfecho entram no segundo commit.

A pessoa nunca vê que a IA caiu: toda falha termina na mensagem fixa de quando
ela não resolve, com o motivo guardado para a equipe.
"""

import asyncio
import re
import time
import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from loguru import logger
from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.models.models import HeloPublicaConversa, HeloPublicaMensagem, Product
from app.services.helo_base import (
    AparelhoEscolhido,
    TrechoRecuperado,
    busca_trechos_do_aparelho,
    monta_base_tecnica,
)
from app.services.helo_embedding import embute_um
from app.services.helo_prompt import monta_prompt
from app.services.helo_publica_prompt import (
    SISTEMA_PUBLICA,
    le_resposta_publica,
    monta_aparelho,
    monta_conversa_publica,
)
from app.services.helo_publica_regras import (
    DESFECHO_CHAMADO,
    DESFECHO_RESOLVIDA,
    DESFECHO_SEM_FIM,
    DESFECHO_SERVICOS,
    MINUTOS_SEM_FIM,
    MOTIVO_CERTIFICADO,
    MOTIVO_CONTATO_NA_RESPOSTA,
    MOTIVO_FORA_DA_BASE,
    MOTIVO_IA_FORA,
    MOTIVO_IA_OCUPADA,
    MOTIVO_RESOLVIDA,
    MOTIVO_SEM_FIM,
    MOTIVO_SEM_MOTIVO,
    MOTIVO_SERVICOS,
    MOTIVO_TETO_DIARIO,
    Estado,
    Passo,
    decide,
    tem_contato,
)
from app.services.helo_publica_textos import (
    ABERTURA,
    ACOES_VALIDAS,
    APARELHOS,
    BOTOES_DE_APARELHO,
    BOTOES_INICIAIS,
    CERTIFICADO,
    COMO_ABRIR_CHAMADO,
    DEPOIS_DOS_BOTOES_DA_ABERTURA,
    NAO_CONSIGO,
    QUAL_APARELHO,
    RESOLVIDA_PADRAO,
    SERVICOS,
    TROCAR_DE_APARELHO,
    Botao,
    Parte,
    qual_duvida,
)
from app.services.llm import responde_como_helo
from app.utils.sla import SP_TZ

_NOME_DO_APARELHO = {a.chave: a.nome for a in APARELHOS}
_ROTULO_DA_ACAO = {
    b.acao: b.rotulo for b in (*BOTOES_INICIAIS, *BOTOES_DE_APARELHO, TROCAR_DE_APARELHO)
}
_PRONTAS: dict[str, tuple[Parte, ...]] = {
    "certificado": CERTIFICADO,
    "como_abrir_chamado": COMO_ABRIR_CHAMADO,
    "servicos": SERVICOS,
    "nao_consigo": NAO_CONSIGO,
}
# Cabe na coluna `motivo`, String(200).
_MOTIVO_MAXIMO = 200
# O tamanho do assunto que a busca do seguimento leva.
_ASSUNTO_MAXIMO = 1500

# Quantas conversas chamam a IA ao mesmo tempo, por processo da API. Sem teto,
# um pico na página inicial abre uma chamada ao modelo por pessoa, todas juntas.
VAGAS_DA_IA = 4
_VAGAS_DA_IA = asyncio.Semaphore(VAGAS_DA_IA)


@dataclass(frozen=True)
class Fala:
    mensagens: tuple[tuple[Parte, ...], ...]
    botoes: tuple[Botao, ...]
    depois_dos_botoes: str | None = None


@dataclass(frozen=True)
class RespostaDaHelo:
    # None quando a conversa terminou: o próximo toque começa outra.
    conversa_id: uuid.UUID | None
    fala: Fala


def abertura() -> Fala:
    return Fala((ABERTURA,), BOTOES_INICIAIS, DEPOIS_DOS_BOTOES_DA_ABERTURA)


def reserva() -> Fala:
    """O que a janelinha mostra quando a rede falha: a mensagem fixa e os três botões."""
    return Fala((NAO_CONSIGO,), BOTOES_INICIAIS)


def _so_letras_e_numeros(nome: str) -> str:
    return re.sub(r"[^a-z0-9]", "", nome.lower())


async def resolve_produto(db: AsyncSession, chave: str) -> uuid.UUID | None:
    """
    O produto ativo do aparelho escolhido, casando pelo nome.

    Os dois nomes são reduzidos a letras e números em minúsculas: o cadastro
    diz "iBlow 10 Pro", o botão diz "iBlow10 PRO". Sem casamento, ou com mais
    de um, devolve None — e a dúvida vai ao chamado como "fora da base", em vez
    de buscar no manual errado.
    """
    nome = _NOME_DO_APARELHO.get(chave)
    if nome is None:
        return None
    alvo = _so_letras_e_numeros(nome)
    ativos = (
        await db.execute(select(Product.id, Product.name).where(Product.is_active.is_(True)))
    ).all()
    casados = [
        pid for pid, nome_do_produto in ativos if _so_letras_e_numeros(nome_do_produto) == alvo
    ]
    if len(casados) > 1:
        logger.warning(
            f"Helô pública: {len(casados)} produtos ativos casam com {nome!r}; "
            "a dúvida vai ao chamado até o cadastro ter um só"
        )
        return None
    return casados[0] if casados else None


def _texto_da_fala(mensagens: Sequence[tuple[Parte, ...]]) -> str:
    return "\n\n".join("".join(p.texto for p in partes) for partes in mensagens)


async def _carrega_ou_abre(
    db: AsyncSession, conversa_id: uuid.UUID | None, agora: datetime
) -> HeloPublicaConversa:
    """
    A conversa em andamento, ou uma nova.

    Descarta a que não existe, a que já terminou e a parada há mais de
    `MINUTOS_SEM_FIM`. A parada recebe aqui mesmo a marca "sem fim", com a hora
    em que ela foi largada, e não a de agora.
    """
    if conversa_id is not None:
        atual = await db.get(HeloPublicaConversa, conversa_id)
        if atual is not None and atual.desfecho is None:
            largada_em = atual.ultima_mensagem_em + timedelta(minutes=MINUTOS_SEM_FIM)
            if agora <= largada_em:
                return atual
            atual.desfecho = DESFECHO_SEM_FIM
            atual.motivo = MOTIVO_SEM_FIM
            atual.encerrada_em = largada_em

    nova = HeloPublicaConversa(
        id=uuid.uuid4(), iniciada_em=agora, ultima_mensagem_em=agora, trocas=0
    )
    db.add(nova)
    return nova


async def _respostas_da_ia_hoje(db: AsyncSession, agora: datetime) -> int:
    """Falas do modelo desde a meia-noite em São Paulo, somando todas as conversas."""
    meia_noite = agora.astimezone(SP_TZ).replace(hour=0, minute=0, second=0, microsecond=0)
    return (
        await db.execute(
            select(func.count())
            .select_from(HeloPublicaMensagem)
            .where(
                HeloPublicaMensagem.autor == "helo",
                HeloPublicaMensagem.via == "ia",
                HeloPublicaMensagem.criada_em >= meia_noite,
            )
        )
    ).scalar_one()


async def _busca_sem_derrubar(
    db: AsyncSession, aparelho: AparelhoEscolhido, vetor: Sequence[float]
) -> list[TrechoRecuperado]:
    """
    A busca dentro de um SAVEPOINT, como a do chamado (`helo._busca_sem_derrubar`).

    Em PostgreSQL um erro aborta a transação inteira, e o resto da conversa
    morreria junto. O SAVEPOINT devolve a sessão utilizável; a busca vira
    vazia, e a dúvida vai ao chamado.
    """
    try:
        async with db.begin_nested():
            return await busca_trechos_do_aparelho(db, aparelho, vetor)
    except SQLAlchemyError as exc:
        logger.warning(f"busca da Helô pública falhou; seguindo sem base técnica: {exc}")
        return []


@dataclass(frozen=True)
class _Desfecho:
    fala: tuple[Parte, ...]
    via: str
    desfecho: str | None = None
    motivo: str | None = None
    conta_troca: bool = False


def _assunto(mensagens: Sequence[HeloPublicaMensagem]) -> str:
    """
    O que a busca do seguimento leva: tudo o que a pessoa escreveu, em ordem.

    "não funcionou" ou "sim" sozinhos não acham trecho nenhum. Juntos com a
    dúvida do começo, acham o mesmo assunto. Conversa longa fica com a primeira
    e a última fala, cortadas, para o texto não crescer sem fim.
    """
    escritas = [m.conteudo for m in mensagens if m.autor == "pessoa" and m.via == "texto"]
    junto = "\n".join(escritas)
    if len(junto) <= _ASSUNTO_MAXIMO or len(escritas) < 2:
        return junto[:_ASSUNTO_MAXIMO]
    metade = _ASSUNTO_MAXIMO // 2 - 50
    return f"{escritas[0][:metade]}\n{escritas[-1][:metade]}"


def _nao_consigo(motivo: str, via: str = "pronta") -> _Desfecho:
    return _Desfecho(NAO_CONSIGO, via, DESFECHO_CHAMADO, motivo)


async def _pergunta_ao_modelo(
    db: AsyncSession, atual: HeloPublicaConversa, pergunta: str, agora: datetime
) -> _Desfecho:
    teto = get_settings().helo_publica_teto_diario_ia
    if await _respostas_da_ia_hoje(db, agora) >= teto:
        return _nao_consigo(MOTIVO_TETO_DIARIO)
    if atual.aparelho is None or atual.produto_id is None:
        return _nao_consigo(MOTIVO_FORA_DA_BASE)
    if _VAGAS_DA_IA.locked():
        # Ninguém fica na fila olhando "A Helô está escrevendo…": com as vagas
        # cheias, a resposta é a fixa, na hora, e não conta no teto diário.
        return _nao_consigo(MOTIVO_IA_OCUPADA)
    aparelho = AparelhoEscolhido(atual.aparelho, atual.produto_id)
    async with _VAGAS_DA_IA:
        return await _com_a_vaga(db, atual, aparelho, pergunta)


async def _com_a_vaga(
    db: AsyncSession, atual: HeloPublicaConversa, aparelho: AparelhoEscolhido, pergunta: str
) -> _Desfecho:
    """
    Embedding, busca e modelo, com uma vaga da IA já tomada.

    Os dois commits soltam a conexão do banco antes de cada espera de rede: o
    modelo leva segundos, e uma conexão presa nesse tempo é uma a menos no
    pool para o resto do HelpHS.
    """
    mensagens = (
        (
            await db.execute(
                select(HeloPublicaMensagem)
                .where(HeloPublicaMensagem.conversa_id == atual.id)
                .order_by(HeloPublicaMensagem.criada_em)
            )
        )
        .scalars()
        .all()
    )
    seguimento = atual.trocas > 0
    nome_do_aparelho = _NOME_DO_APARELHO[aparelho.chave]
    await db.commit()

    vetor = await embute_um(_assunto(mensagens) if seguimento else pergunta)
    if not vetor:
        return _nao_consigo(MOTIVO_IA_FORA)
    trechos = await _busca_sem_derrubar(db, aparelho, vetor)
    if not trechos and not seguimento:
        # Na primeira dúvida, sem trecho não há o que o modelo possa dizer com
        # segurança: ele nem é chamado, e a pergunta fica na lista do que falta
        # nos manuais. No seguimento ele é chamado mesmo assim, com a base
        # marcada NADA ENCONTRADO: "funcionou, obrigada!" não é dúvida fora da
        # base, e só o modelo distingue isso de um "não funcionou".
        return _nao_consigo(MOTIVO_FORA_DA_BASE)

    contexto = monta_prompt(
        monta_aparelho(nome_do_aparelho),
        monta_base_tecnica(trechos, filtrados_por="pelo aparelho escolhido"),
        monta_conversa_publica(mensagens),
    )
    await db.commit()

    # Daqui em diante o modelo foi chamado: a fala grava `via="ia"` e conta no
    # teto diário, mesmo quando o texto final é o fixo.
    try:
        bruto = await responde_como_helo(SISTEMA_PUBLICA, contexto)
    except Exception:  # noqa: BLE001 — a pessoa não pode ficar sem resposta
        logger.exception("modelo da Helô pública falhou")
        bruto = None
    if not bruto or not bruto.strip():
        return _nao_consigo(MOTIVO_IA_FORA, via="ia")

    resposta = le_resposta_publica(bruto)
    if resposta.fim == "escalar":
        motivo = resposta.motivo[:_MOTIVO_MAXIMO] or MOTIVO_SEM_MOTIVO
        return _nao_consigo(motivo, via="ia")
    if resposta.fim == "servicos":
        return _Desfecho(SERVICOS, "ia", DESFECHO_SERVICOS, MOTIVO_SERVICOS)
    if resposta.fim == "certificado":
        return _Desfecho(CERTIFICADO, "ia", DESFECHO_RESOLVIDA, MOTIVO_CERTIFICADO)
    contato = tem_contato(resposta.texto)
    if contato:
        # Só o fato vai ao log: o texto com o contato não é guardado em lugar nenhum.
        logger.warning("modelo da Helô pública escreveu contato; trocado pelo texto fixo")
    if resposta.fim == "resolvida":
        fala = (Parte(resposta.texto),) if resposta.texto and not contato else RESOLVIDA_PADRAO
        return _Desfecho(fala, "ia", DESFECHO_RESOLVIDA, MOTIVO_RESOLVIDA)
    if contato:
        return _nao_consigo(MOTIVO_CONTATO_NA_RESPOSTA, via="ia")
    return _Desfecho((Parte(resposta.texto),), "ia", conta_troca=True)


async def conversa(
    db: AsyncSession,
    *,
    conversa_id: uuid.UUID | None,
    acao: str | None,
    texto: str | None,
    agora: datetime | None = None,
) -> RespostaDaHelo:
    """Recebe um toque ou uma mensagem e devolve a fala da Helô."""
    if (acao is None) == (texto is None):
        raise ValueError("exatamente um de acao ou texto")
    if acao is not None and acao not in ACOES_VALIDAS:
        raise ValueError(f"ação desconhecida: {acao!r}")

    agora = agora or datetime.now(UTC)
    inicio = time.monotonic()
    atual = await _carrega_ou_abre(db, conversa_id, agora)

    # 1. A mensagem da pessoa, gravada antes de qualquer IA.
    db.add(
        HeloPublicaMensagem(
            conversa_id=atual.id,
            autor="pessoa",
            via="botao" if acao is not None else "texto",
            conteudo=_ROTULO_DA_ACAO[acao] if acao is not None else texto,
            criada_em=agora,
        )
    )
    atual.ultima_mensagem_em = agora
    await db.commit()

    # 2. O passo.
    mensagens_da_pessoa = (
        await db.execute(
            select(func.count())
            .select_from(HeloPublicaMensagem)
            .where(
                HeloPublicaMensagem.conversa_id == atual.id,
                HeloPublicaMensagem.autor == "pessoa",
            )
        )
    ).scalar_one()
    passo: Passo = decide(
        Estado(
            aparelho=atual.aparelho,
            pergunta_pendente=atual.pergunta_pendente,
            trocas=atual.trocas,
            mensagens_da_pessoa=mensagens_da_pessoa,
        ),
        acao=acao,
        texto=texto,
    )

    if passo.aparelho is not None:
        atual.aparelho = passo.aparelho
        atual.produto_id = await resolve_produto(db, passo.aparelho)
    if passo.guardar_pendente is not None:
        atual.pergunta_pendente = passo.guardar_pendente
    if passo.limpar_pendente:
        atual.pergunta_pendente = None

    botoes: tuple[Botao, ...] = ()
    if passo.resposta in _PRONTAS:
        fim = _Desfecho(_PRONTAS[passo.resposta], "pronta", passo.desfecho, passo.motivo)
    elif passo.resposta == "qual_aparelho":
        fim = _Desfecho(QUAL_APARELHO, "pronta", passo.desfecho, passo.motivo)
        botoes = BOTOES_DE_APARELHO
    elif passo.resposta == "qual_duvida":
        fim = _Desfecho(qual_duvida(_NOME_DO_APARELHO[passo.aparelho or ""]), "pronta")
    else:
        fim = await _pergunta_ao_modelo(db, atual, passo.pergunta or "", agora)

    # 3. A fala da Helô e o desfecho. A hora dela é a da pessoa mais o tempo que
    # levou para responder: a ordem da conversa não depende de relógio de banco.
    respondida_em = agora + max(
        timedelta(microseconds=1), timedelta(seconds=time.monotonic() - inicio)
    )
    db.add(
        HeloPublicaMensagem(
            conversa_id=atual.id,
            autor="helo",
            via=fim.via,
            conteudo=_texto_da_fala((fim.fala,)),
            criada_em=respondida_em,
        )
    )
    atual.ultima_mensagem_em = respondida_em
    if fim.conta_troca:
        atual.trocas += 1
    if fim.desfecho is not None:
        atual.desfecho = fim.desfecho
        atual.motivo = fim.motivo
        atual.encerrada_em = respondida_em
        # O "Trocar de aparelho" encerra mostrando a lista, não os três botões.
        botoes = botoes or BOTOES_INICIAIS
    elif not botoes and atual.aparelho is not None:
        botoes = (TROCAR_DE_APARELHO,)
    await db.commit()

    return RespostaDaHelo(
        conversa_id=None if fim.desfecho is not None else atual.id,
        fala=Fala((fim.fala,), botoes),
    )
