"""Dados sintéticos do laboratório do chat com Redis real (CHAT-01, TaskHS #2746).

Roda DENTRO do contêiner da API do laboratório (`docker exec -i <api> python -`)
e só fala com http://127.0.0.1:8000: não há outro destino possível. Tudo o que
cria passa pela própria API, como a equipe faria; nada muda no backend.

Entrada só por variável de ambiente (as senhas nascem no job e são mascaradas):
  ADMIN_EMAIL, ADMIN_SENHA                 admin do seed de boot (`app.seeds`)
  SENHA_CLI_A, SENHA_CLI_B                 clientes de empresas diferentes
  SENHA_TEC_A, SENHA_TEC_B                 técnica responsável e colega
  RODADA                                   identificador da execução (texto)

Saída: um JSON em stdout só com ids e e-mails sintéticos (@example.com), sem
senha e sem token. Os códigos HTTP vão para stderr.
"""

import json
import os
import struct
import sys
import urllib.error
import urllib.request
import zlib

API = "http://127.0.0.1:8000/api/v1"
RODADA = os.environ["RODADA"]

# chave -> (nome, papel, variável da senha). Nomes e e-mails sintéticos.
PESSOAS = {
    "cli_a": ("Cliente Carla Sintetica", "client", "SENHA_CLI_A"),
    "cli_b": ("Cliente Diego Sintetico", "client", "SENHA_CLI_B"),
    "tec_a": ("Tecnica Ana Sintetica", "technician", "SENHA_TEC_A"),
    "tec_b": ("Tecnico Bruno Sintetico", "technician", "SENHA_TEC_B"),
}

# CNPJs sintéticos com dígitos verificadores válidos, fixos (reprodutíveis).
CNPJ = {"cli_a": "11222333000181", "cli_b": "44555666000181"}


def chama(metodo, caminho, token=None, corpo=None, arquivo=None):
    cab = {}
    dados = None
    if token:
        cab["Authorization"] = "Bearer " + token
    if corpo is not None:
        dados = json.dumps(corpo).encode()
        cab["Content-Type"] = "application/json"
    if arquivo is not None:
        campo, nome, conteudo, tipo = arquivo
        lim = "----homologacao-chat-" + RODADA
        dados = (
            f'--{lim}\r\nContent-Disposition: form-data; name="{campo}"; filename="{nome}"\r\n'
            f"Content-Type: {tipo}\r\n\r\n"
        ).encode() + conteudo + f"\r\n--{lim}--\r\n".encode()
        cab["Content-Type"] = f"multipart/form-data; boundary={lim}"
    req = urllib.request.Request(API + caminho, data=dados, method=metodo, headers=cab)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            txt = r.read().decode()
            return r.status, (json.loads(txt) if txt else None)
    except urllib.error.HTTPError as e:
        return e.code, None


def exige(res, oque, esperado=(200, 201, 204)):
    st, corpo = res
    print(f"{oque}: {st}", file=sys.stderr)
    if st not in esperado:
        sys.exit(f"falhou: {oque} ({st})")
    return corpo


def entra(email, senha):
    r = exige(chama("POST", "/auth/login", corpo={"email": email, "password": senha}), f"login {email.split('@')[0]}")
    return r["access_token"]


def png(w, h, rgb):
    bruto = b"".join(b"\x00" + bytes(rgb) * w for _ in range(h))

    def bloco(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)

    return (
        b"\x89PNG\r\n\x1a\n"
        + bloco(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
        + bloco(b"IDAT", zlib.compress(bruto))
        + bloco(b"IEND", b"")
    )


def main():
    adm = entra(os.environ["ADMIN_EMAIL"], os.environ["ADMIN_SENHA"])
    saida = {"rodada": RODADA, "usuarios": {}, "chamados": {}}

    for chave, (nome, papel, var) in PESSOAS.items():
        email = f"{chave.replace('_', '.')}.lab{RODADA}@example.com"
        corpo = {"name": nome, "email": email, "password": os.environ[var], "role": papel}
        if papel == "client":
            corpo["phone"] = "11990000001"
        u = exige(chama("POST", "/users", adm, corpo), f"POST /users ({chave})", (201,))
        saida["usuarios"][chave] = {"id": u["id"], "email": email, "papel": papel}

    tokens = {k: entra(v["email"], os.environ[PESSOAS[k][2]]) for k, v in saida["usuarios"].items()}
    tokens["admin"] = adm
    saida["usuarios"]["admin"] = {"id": exige(chama("GET", "/users/me", adm), "GET /users/me (admin)")["id"], "papel": "admin"}

    for chave, tok in tokens.items():
        exige(chama("PATCH", "/users/me/lgpd-consent", tok, {"lgpd_consent": True}), f"lgpd-consent ({chave})")
    for chave in ("cli_a", "cli_b"):
        exige(
            chama(
                "PATCH",
                "/users/me/onboarding",
                tokens[chave],
                {"company_name": f"Empresa Sintetica {chave} {RODADA}", "cnpj": CNPJ[chave], "company_cep": "01001-000"},
            ),
            f"onboarding ({chave})",
        )

    # Empresa de cada cliente: `users.company_id` só nasce do vínculo feito pelo
    # admin (routers/groups.py); o onboarding grava os dados, não o vínculo. Sem
    # isto as duas clientes ficam sem empresa e o isolamento entre empresas
    # (semeia, em lib.sh) não tem o que conferir.
    grupo = exige(chama("POST", "/groups", adm, {"name": f"Grupo Sintetico {RODADA}"}), "POST /groups", (201,))
    for chave in ("cli_a", "cli_b"):
        empresa = exige(
            chama("POST", f"/groups/{grupo['id']}/companies", adm, {"name": f"Empresa Sintetica {chave} {RODADA}", "cnpj": CNPJ[chave]}),
            f"POST /groups/:id/companies ({chave})",
            (201,),
        )
        exige(
            chama("POST", f"/groups/{grupo['id']}/companies/{empresa['id']}/clients", adm, {"user_id": saida["usuarios"][chave]["id"]}),
            f"vinculo empresa ({chave})",
            (201,),
        )

    # Foto da técnica, para o critério 7 aparecer no laboratório (só o código vai ao log).
    exige(chama("POST", "/users/me/avatar", tokens["tec_a"], arquivo=("file", "a.png", png(96, 96, (30, 120, 200)), "image/png")), "avatar (tec_a)")
    st, _ = chama("PUT", "/users/me/avatar/exibicao", tokens["tec_a"], {"autorizada": True, "versao_aviso": "MINUTA-2026-10-21"})
    print(f"avatar/exibicao (tec_a): {st}", file=sys.stderr)

    for chave, titulo in (("cli_a", "Chamado A sintetico do laboratorio do chat"), ("cli_b", "Chamado B sintetico do laboratorio do chat")):
        t = exige(
            chama("POST", "/tickets", tokens[chave], {"title": f"{titulo} {RODADA}", "description": "Chamado ficticio para homologar o chat com Redis real."}),
            f"POST /tickets ({chave})",
            (201,),
        )
        saida["chamados"][chave] = t["id"]
    exige(
        chama("PATCH", f"/tickets/{saida['chamados']['cli_a']}/assign", adm, {"assignee_id": saida["usuarios"]["tec_a"]["id"]}),
        "assign (chamado A)",
    )

    # Histórico do chamado A: uma fala de cada grupo, já gravada antes dos cenários.
    historico = [
        ("cli_a", "HISTORICO cliente: o equipamento ficticio nao liga."),
        ("tec_a", "HISTORICO tecnica: vou verificar o equipamento ficticio."),
        ("admin", "HISTORICO admin: acompanhando o chamado ficticio."),
        ("tec_b", "HISTORICO colega: apoio no chamado ficticio."),
    ]
    for quem, texto in historico:
        exige(chama("POST", f"/tickets/{saida['chamados']['cli_a']}/messages", tokens[quem], {"content": texto}), f"mensagem ({quem})", (200, 201))
    saida["historico"] = [{"autor": q, "texto": t} for q, t in historico]

    print(json.dumps(saida, ensure_ascii=False))


if __name__ == "__main__":
    main()
