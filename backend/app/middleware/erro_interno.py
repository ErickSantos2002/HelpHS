"""Middleware que devolve o 500 de exceção não tratada POR DENTRO do CORS (#2741).

Sem ele, uma exceção que nenhum handler trata sobe até o `ServerErrorMiddleware`
do Starlette, que é o mais externo de todos — fica por fora do `CORSMiddleware`
e do `CorrelacaoMiddleware`. O 500 sai sem `Access-Control-Allow-Origin` e sem
`X-Request-ID`. O navegador, em outra origem, não entrega essa resposta ao
axios, e o front cai no ramo "sem resposta": a pessoa lê "Não foi possível falar
com o servidor. Verifique sua conexão", que manda olhar a rede quando o defeito
é da API. Foi o que se viu no HS-2026-0004 (TICKET-CLOSE-01).

`app.add_exception_handler(Exception, ...)` NÃO resolve: o Starlette entrega o
handler de `Exception` ao próprio `ServerErrorMiddleware`, do mesmo lado de fora.
Por isso este middleware é registrado ANTES do CORS no `main.py` — o
`add_middleware` empilha por fora, então registrar antes é ficar por dentro.

O que ele faz, e só isso:

- Exceção antes de a resposta começar: manda um 500 JSON com `detail` genérico
  (o mesmo texto que o front já mostra para 500) e **relança**. O relançamento
  mantém o registro de hoje: o `ServerErrorMiddleware` vê que a resposta já saiu,
  não manda outra, e o uvicorn escreve o traceback no log como sempre.
- Exceção depois de a resposta começar: relança sem tocar em nada. Não há como
  trocar o status de uma resposta que já foi.
- O texto da exceção nunca vai para o corpo: ele pode ter SQL, nome de coluna ou
  dado de outra pessoa.

ASGI puro, pelo mesmo motivo do `CorrelacaoMiddleware`: o `BaseHTTPMiddleware`
interfere na propagação de exceções, justamente o que este aqui observa.
"""

from collections.abc import Awaitable, Callable
from typing import Any

from starlette.responses import JSONResponse

# O mesmo texto de `STATUS_FALLBACKS[500]` em `frontend/src/lib/apiError.ts`.
MENSAGEM = "Erro interno no servidor. Tente novamente em instantes."


class ErroInternoMiddleware:
    def __init__(self, app: Callable[..., Awaitable[None]]) -> None:
        self.app = app

    async def __call__(self, scope: dict[str, Any], receive: Any, send: Any) -> None:
        # WebSocket e lifespan não têm resposta HTTP para devolver.
        if scope.get("type") != "http":
            await self.app(scope, receive, send)
            return

        comecou = False

        async def _envia(mensagem: dict[str, Any]) -> None:
            nonlocal comecou
            if mensagem.get("type") == "http.response.start":
                comecou = True
            await send(mensagem)

        try:
            await self.app(scope, receive, _envia)
        except Exception:
            if not comecou:
                resposta = JSONResponse(status_code=500, content={"detail": MENSAGEM})
                await resposta(scope, receive, send)
            raise
