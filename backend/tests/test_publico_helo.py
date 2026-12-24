"""
Os endpoints públicos da Helô — sem login, para quem está na página inicial.

`GET /publico/helo` diz se a bolinha aparece e entrega os dois textos que o
front desenha sem perguntar (a abertura e a reserva de quando a rede falha).
`POST /publico/helo/mensagens` leva o toque ou a mensagem ao motor. A conversa
em si é testada contra Postgres em `test_helo_publica_postgres.py`; aqui fica o
contrato HTTP: o interruptor, a validação do corpo e a ausência de sessão.
"""

import uuid
from unittest.mock import AsyncMock, MagicMock

import pytest
from httpx import ASGITransport, AsyncClient

from app.routers import publico
from app.schemas.helo_publica import FalaSchema
from app.services.helo_publica import Fala, RespostaDaHelo
from app.services.helo_publica_textos import (
    BOTOES_INICIAIS,
    CERTIFICADO,
    NAO_CONSIGO,
    TROCAR_DE_APARELHO,
)

_STATUS = "/api/v1/publico/helo"
_MENSAGENS = "/api/v1/publico/helo/mensagens"


@pytest.fixture
def ligada(monkeypatch):
    estado = {"ligada": True}

    async def _ligada(_db):
        return estado["ligada"]

    monkeypatch.setattr(publico, "helo_publica_ligada", _ligada)
    return estado


@pytest.fixture
def motor(monkeypatch):
    fake = AsyncMock(
        return_value=RespostaDaHelo(conversa_id=None, fala=Fala((CERTIFICADO,), BOTOES_INICIAIS))
    )
    monkeypatch.setattr(publico, "conversa", fake)
    return fake


async def _chama(metodo, url, **kwargs):
    from app.core.database import get_db
    from app.main import app

    sessao = MagicMock()

    async def _db():
        yield sessao

    app.dependency_overrides[get_db] = _db
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            return await c.request(metodo, url, **kwargs)
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_status_desligada_nao_manda_texto_nenhum(ligada):
    ligada["ligada"] = False

    resp = await _chama("GET", _STATUS)

    assert resp.status_code == 200, resp.text
    assert resp.json() == {"ligada": False, "abertura": None, "reserva": None}


@pytest.mark.asyncio
async def test_status_ligada_traz_abertura_e_reserva(ligada):
    resp = await _chama("GET", _STATUS)

    assert resp.status_code == 200, resp.text
    corpo = resp.json()
    assert corpo["ligada"] is True
    assert corpo["abertura"]["mensagens"] == [
        [
            {
                "texto": (
                    "Oi! Eu sou a Helô, assistente virtual da Health & Safety. "
                    "Posso te ajudar com:"
                ),
                "href": None,
            }
        ]
    ]
    assert [b["rotulo"] for b in corpo["abertura"]["botoes"]] == [
        "Quero meu certificado",
        "Dúvida sobre meu aparelho",
        "Como abro um chamado?",
    ]
    assert corpo["abertura"]["depois_dos_botoes"] == (
        "Ou, se preferir, escreva sua dúvida aqui embaixo."
    )
    assert corpo["reserva"]["mensagens"][0][0]["texto"] == NAO_CONSIGO[0].texto
    assert len(corpo["reserva"]["botoes"]) == 3


@pytest.mark.asyncio
async def test_mensagem_vai_ao_motor_e_volta_a_fala(ligada, motor):
    conversa_id = uuid.uuid4()

    resp = await _chama(
        "POST", _MENSAGENS, json={"conversa_id": str(conversa_id), "acao": "certificado"}
    )

    assert resp.status_code == 200, resp.text
    corpo = resp.json()
    assert corpo["conversa_id"] is None
    links = [p for p in corpo["fala"]["mensagens"][0] if p["href"]]
    assert links[0]["href"] == "https://gestorhs.healthsafetytech.com/consulta"
    assert corpo["fala"]["depois_dos_botoes"] is None
    kwargs = motor.await_args.kwargs
    assert (kwargs["conversa_id"], kwargs["acao"], kwargs["texto"]) == (
        conversa_id,
        "certificado",
        None,
    )


@pytest.mark.asyncio
async def test_texto_chega_ao_motor_sem_os_espacos_das_pontas(ligada, motor):
    resp = await _chama("POST", _MENSAGENS, json={"texto": "  o visor não acende  "})

    assert resp.status_code == 200, resp.text
    assert motor.await_args.kwargs["texto"] == "o visor não acende"
    assert motor.await_args.kwargs["conversa_id"] is None


@pytest.mark.asyncio
async def test_mensagem_com_a_helo_desligada_da_404(ligada, motor):
    ligada["ligada"] = False

    resp = await _chama("POST", _MENSAGENS, json={"acao": "certificado"})

    assert resp.status_code == 404
    assert resp.json()["detail"] == "A Helô não está disponível agora."
    motor.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "corpo",
    [
        {},
        {"conversa_id": None},
        {"acao": "certificado", "texto": "oi"},
        {"acao": None, "texto": None},
    ],
)
async def test_pedido_sem_acao_nem_texto_ou_com_os_dois_da_422(ligada, motor, corpo):
    resp = await _chama("POST", _MENSAGENS, json=corpo)

    assert resp.status_code == 422, resp.text
    motor.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize("acao", ["apagar_tudo", "aparelho:xyz", ""])
async def test_acao_desconhecida_da_422(ligada, motor, acao):
    resp = await _chama("POST", _MENSAGENS, json={"acao": acao})

    assert resp.status_code == 422, resp.text
    motor.assert_not_awaited()


@pytest.mark.asyncio
async def test_texto_de_1001_caracteres_da_422(ligada, motor):
    assert (await _chama("POST", _MENSAGENS, json={"texto": "a" * 1000})).status_code == 200

    resp = await _chama("POST", _MENSAGENS, json={"texto": "a" * 1001})

    assert resp.status_code == 422, resp.text
    assert motor.await_count == 1


@pytest.mark.asyncio
async def test_texto_so_com_espacos_da_422(ligada, motor):
    resp = await _chama("POST", _MENSAGENS, json={"texto": "    "})

    assert resp.status_code == 422, resp.text
    motor.assert_not_awaited()


@pytest.mark.asyncio
async def test_caractere_de_controle_sai_do_texto_antes_do_motor(ligada, motor):
    """O PostgreSQL recusa NUL num texto: antes, a mensagem dava 500."""
    resp = await _chama("POST", _MENSAGENS, json={"texto": "o visor\u0000 não\u0007 acende\n"})

    assert resp.status_code == 200, resp.text
    assert motor.await_args.kwargs["texto"] == "o visor não acende"


@pytest.mark.asyncio
async def test_texto_so_com_caractere_de_controle_da_422(ligada, motor):
    resp = await _chama("POST", _MENSAGENS, json={"texto": "\u0000 \u0000"})

    assert resp.status_code == 422, resp.text
    motor.assert_not_awaited()


@pytest.mark.asyncio
async def test_conversa_id_que_nao_e_uuid_da_422(ligada, motor):
    resp = await _chama("POST", _MENSAGENS, json={"conversa_id": "abc", "acao": "certificado"})

    assert resp.status_code == 422, resp.text


@pytest.mark.asyncio
async def test_endpoint_nao_exige_sessao_e_ignora_token_invalido(ligada, motor):
    cabecalho = {"Authorization": "Bearer lixo"}

    status = await _chama("GET", _STATUS, headers=cabecalho)
    mensagem = await _chama("POST", _MENSAGENS, json={"acao": "aparelho"}, headers=cabecalho)

    assert status.status_code == 200, status.text
    assert mensagem.status_code == 200, mensagem.text


def test_botao_secundario_viaja_marcado_para_o_front_desenhar_discreto():
    corpo = FalaSchema.da_fala(Fala((CERTIFICADO,), (*BOTOES_INICIAIS, TROCAR_DE_APARELHO)))

    assert [(b.acao, b.secundario) for b in corpo.botoes] == [
        ("certificado", False),
        ("aparelho", False),
        ("como_abrir_chamado", False),
        ("trocar_aparelho", True),
    ]
