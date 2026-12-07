"""Omite tokens e credenciais de um log ANTES de ele virar evidência.

Uso: python3 filtra_logs.py <entrada> <saida>

- Valores exatos a omitir chegam pela variável SEGREDOS_LAB (um por linha), que
  o job monta com as senhas efêmeras; nenhum valor é impresso.
- Omite também, por padrão: JWT, `token=` em URL (o WebSocket leva o token na
  query), `Authorization: Bearer`, cookie, URL de banco com senha e chave PEM.
- Primeiro omite, depois trunca linhas longas (controle da CENTRAL-CUSTODIA-R02).
- Não sobrescreve: falha se <saida> existir. Falha fechada se SEGREDOS_LAB vier vazio.
- Imprime só contagens por regra.
"""

import os
import re
import sys

REGRAS = [
    ("pem", re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----.*?-----END [A-Z ]*PRIVATE KEY-----", re.S), "<CHAVE>"),
    ("jwt", re.compile(r"eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}(?:\.[A-Za-z0-9_-]+)?"), "<TOKEN>"),
    ("token_query", re.compile(r"(?im)((?:^|[?&\s\"'])(?:token|access_token|refresh_token)=)(?!<)[^\s&\"'#]+"), r"\1<TOKEN>"),
    ("authorization", re.compile(r"(?i)(authorization\s*[:=]\s*[\"']?(?:bearer|basic)\s+)(?!<)[^\s\"']+"), r"\1<TOKEN>"),
    ("cookie", re.compile(r"(?i)((?:set-)?cookie\s*[:=]\s*)[^\r\n]+"), r"\1<COOKIE>"),
    ("db_url_senha", re.compile(r"(?i)(postgres(?:ql)?(?:\+\w+)?://[^:\s/]+:)(?!<)[^@\s]+(@)"), r"\1<SEGREDO>\2"),
]
MAX_LINHA = 2000


def filtra(texto, segredos):
    contagem = {}
    for i, valor in enumerate(sorted(segredos, key=len, reverse=True)):
        n = texto.count(valor)
        if n:
            texto = texto.replace(valor, "<SEGREDO>")
            contagem[f"segredo_{i}"] = n
    for nome, rx, troca in REGRAS:
        texto, n = rx.subn(troca, texto)
        if n:
            contagem[nome] = n
    linhas = [l if len(l) <= MAX_LINHA else l[:MAX_LINHA] + " <truncado>" for l in texto.split("\n")]
    return "\n".join(linhas), contagem


def main():
    if len(sys.argv) != 3:
        sys.exit("uso: filtra_logs.py <entrada> <saida>")
    entrada, saida = sys.argv[1], sys.argv[2]
    if os.path.exists(saida):
        sys.exit(f"saída já existe, nada feito: {saida}")
    segredos = [s for s in os.environ.get("SEGREDOS_LAB", "").split("\n") if s.strip()]
    if not segredos:
        sys.exit("SEGREDOS_LAB vazio: nada feito (falha fechada)")
    with open(entrada, encoding="utf-8", errors="replace") as f:
        texto = f.read()
    limpo, contagem = filtra(texto, segredos)
    with open(saida, "x", encoding="utf-8") as f:
        f.write(limpo)
    print(f"{os.path.basename(saida)}: " + (", ".join(f"{k}={v}" for k, v in sorted(contagem.items())) or "nada a omitir"))


if __name__ == "__main__":
    main()
