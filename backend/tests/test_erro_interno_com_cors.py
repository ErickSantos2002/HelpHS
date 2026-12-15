"""O 500 de exceção não tratada sai pelo CORS e com o id de correlação (#2741).

Antes, a exceção subia até o `ServerErrorMiddleware` do Starlette, que fica por
fora do CORS: o 500 saía sem `Access-Control-Allow-Origin`, o navegador não o
entregava ao axios, e o front dizia "Não foi possível falar com o servidor.
Verifique sua conexão" — mandando a pessoa olhar a rede quando o defeito era da
API (HS-2026-0004, TICKET-CLOSE-01).

A falha é forçada com uma sessão de banco que explode na primeira consulta. É o
mesmo caminho de um `DBAPIError` real, como o estouro de int32 do SLA, sem
depender de que aquele defeito continue existindo.
"""

import pytest
from httpx import ASGITransport, AsyncClient

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import get_current_user
from app.main import app
from app.middleware.erro_interno import MENSAGEM, ErroInternoMiddleware
from app.models.models import UserRole

_ROTA = "/api/v1/tickets"
# Texto que só a exceção conhece: não pode aparecer na resposta.
_SEGREDO = "value out of int32 range em tickets.sla_total_paused_ms"


@pytest.fixture
def origem() -> str:
    return get_settings().get_cors_origins()[0]


class _Explode:
    async def execute(self, *args, **kwargs):
        raise RuntimeError(_SEGREDO)


@pytest.fixture
def api_que_falha():
    from unittest.mock import MagicMock

    ator = MagicMock()
    ator.role = UserRole.admin

    async def _db():
        yield _Explode()

    async def _eu():
        return ator

    app.dependency_overrides[get_db] = _db
    app.dependency_overrides[get_current_user] = _eu
    yield
    app.dependency_overrides.clear()


def _cliente(*, relanca: bool = False) -> AsyncClient:
    # `raise_app_exceptions=False` faz o papel do uvicorn: registra a exceção
    # relançada e entrega ao cliente a resposta que já saiu.
    transporte = ASGITransport(app=app, raise_app_exceptions=relanca)
    return AsyncClient(transport=transporte, base_url="http://t")


# ── O 500 ─────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_500_sai_com_cors_para_a_origem_permitida(api_que_falha, origem):
    async with _cliente() as c:
        resp = await c.get(_ROTA, headers={"Origin": origem})

    assert resp.status_code == 500
    assert resp.headers.get("access-control-allow-origin") == origem
    assert resp.headers.get("access-control-allow-credentials") == "true"
    assert resp.json() == {"detail": MENSAGEM}


@pytest.mark.asyncio
async def test_500_carrega_o_id_de_correlacao_legivel_pelo_front(api_que_falha, origem):
    async with _cliente() as c:
        resp = await c.get(_ROTA, headers={"Origin": origem, "X-Request-ID": "suporte-2741"})

    assert resp.headers.get("x-request-id") == "suporte-2741"
    assert "x-request-id" in resp.headers.get("access-control-expose-headers", "").lower()


@pytest.mark.asyncio
async def test_500_nao_vaza_o_texto_da_excecao(api_que_falha, origem):
    async with _cliente() as c:
        resp = await c.get(_ROTA, headers={"Origin": origem})

    assert _SEGREDO not in resp.text
    assert "Traceback" not in resp.text
    assert "int32" not in resp.text


@pytest.mark.asyncio
async def test_origem_nao_permitida_continua_sem_cors(api_que_falha):
    """O middleware não afrouxa o CORS: só deixa o CORS decidir sobre o 500."""
    async with _cliente() as c:
        resp = await c.get(_ROTA, headers={"Origin": "https://outra-origem.invalid"})

    assert resp.status_code == 500
    assert "access-control-allow-origin" not in resp.headers


@pytest.mark.asyncio
async def test_a_excecao_continua_sendo_relancada_para_o_log(api_que_falha, origem):
    """Sem o relançamento, o uvicorn deixaria de escrever o traceback."""
    async with _cliente(relanca=True) as c:
        with pytest.raises(RuntimeError, match="int32"):
            await c.get(_ROTA, headers={"Origin": origem})


# ── O que não pode mudar ──────────────────────────────────────


@pytest.mark.asyncio
async def test_erro_tratado_continua_com_o_proprio_status_e_corpo(origem):
    async with _cliente() as c:
        sem_sessao = await c.get(_ROTA, headers={"Origin": origem})
        invalido = await c.get("/health/inexistente", headers={"Origin": origem})

    assert sem_sessao.status_code == 401
    assert sem_sessao.json()["detail"] != MENSAGEM
    assert invalido.status_code == 404
    assert invalido.headers.get("access-control-allow-origin") == origem


def test_fica_por_dentro_do_cors_e_da_correlacao():
    """`add_middleware` empilha por fora: o primeiro da lista é o mais externo.

    Por fora do CORS, o 500 voltaria a sair sem cabeçalho — que é exatamente o
    que um `add_exception_handler(Exception, ...)` faria, porque o Starlette
    entrega esse handler ao `ServerErrorMiddleware`, o mais externo de todos.
    """
    nomes = [m.cls.__name__ for m in app.user_middleware]
    assert nomes.index("CorrelacaoMiddleware") < nomes.index("CORSMiddleware")
    assert nomes.index("CORSMiddleware") < nomes.index("ErroInternoMiddleware")


# ── O middleware sozinho ──────────────────────────────────────


async def _roda(app_interno, tipo: str = "http") -> list[dict]:
    enviadas: list[dict] = []

    async def _recebe():
        return {"type": "http.request", "body": b"", "more_body": False}

    async def _envia(mensagem):
        enviadas.append(mensagem)

    escopo = {"type": tipo, "method": "GET", "path": "/", "headers": []}
    await ErroInternoMiddleware(app_interno)(escopo, _recebe, _envia)
    return enviadas


@pytest.mark.asyncio
async def test_falha_depois_de_comecar_a_resposta_nao_manda_outra():
    """Não há como trocar o status de uma resposta que já saiu: só relança."""

    async def _app(scope, receive, send):
        await send({"type": "http.response.start", "status": 200, "headers": []})
        raise RuntimeError("no meio do corpo")

    enviadas: list[dict] = []

    async def _envia(mensagem):
        enviadas.append(mensagem)

    async def _recebe():
        return {"type": "http.request", "body": b"", "more_body": False}

    with pytest.raises(RuntimeError, match="no meio do corpo"):
        await ErroInternoMiddleware(_app)({"type": "http", "headers": []}, _recebe, _envia)

    assert [m["type"] for m in enviadas] == ["http.response.start"]
    assert enviadas[0]["status"] == 200


@pytest.mark.asyncio
async def test_websocket_passa_direto():
    async def _app(scope, receive, send):
        raise RuntimeError("no websocket")

    with pytest.raises(RuntimeError, match="no websocket"):
        await _roda(_app, tipo="websocket")


@pytest.mark.asyncio
async def test_sem_excecao_nao_interfere():
    async def _app(scope, receive, send):
        await send({"type": "http.response.start", "status": 204, "headers": []})
        await send({"type": "http.response.body", "body": b""})

    enviadas = await _roda(_app)

    assert [m.get("status") for m in enviadas] == [204, None]
