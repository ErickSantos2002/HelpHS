#!/usr/bin/env bash
# Compõe o OBJETO B do laboratório: a futura release frontend isolada do
# CHAT-01, isto é, a v1.23.3 publicada (7ca677e) com SÓ a mudança do commit
# funcional do CHAT-01 (f2e43bc) aplicada por cima — sem commit, sem ref.
#
# Uso: compoe_release.sh <repo> <destino-da-arvore>
#
# Falha fechada se qualquer conferência não bater. Imprime só SHAs e contagens.
#
# Por que não basta "aplicar limpo": a v1.23.3 NÃO descende da base do CHAT-01
# (8b9abab). O ChatPanel.tsx da v1.23.3 trata o erro de envio de outro jeito
# (sem o F1-B-02), então o blob final dele difere do homologado na main. O que
# precisa ser igual é a MUDANÇA: o patch-id do diff aplicado tem de ser o do
# f2e43bc, os arquivos tocados os mesmos quatro, e a tree final a esperada.
set -euo pipefail

REPO="$1"
DESTINO="$2"

BASE_RELEASE="7ca677e6cdabde6df2a0adc506ae77a8960b881c"   # release/v1.23.3 (candidata R17)
TREE_BASE_RELEASE="0f7b7964b0c3618229e1d1c44e79643cd0e34eda"
CHAT01="f2e43bc6fd01d6849b66da83a2795dc2c7a93565"         # fix(chat): alinhar mensagens conforme grupo do remetente
BASE_CHAT01="8b9abab98dd8cba0e111e8219974ec109c7b3aa7"    # pai único do f2e43bc
TREE_ESPERADA="9b72f812ca0cfb3b1a66f7068432920114b10597"  # simulada na CENTRAL-R14-CHAT
ARQUIVOS="frontend/src/components/chat/ChatPanel.tsx,frontend/src/lib/ladoNaConversa.ts,frontend/src/test/components/ChatPanel.test.tsx,frontend/src/test/lib/ladoNaConversa.test.ts"
# Blobs que precisam sair IGUAIS aos homologados (os dois arquivos novos).
BLOB_LADO="c0a2e94c2c9b6891a3816074f9d5ac759eed01a9"
BLOB_LADO_TESTE="a7e5303dd03725fe2caa4c29e56ed8a2ad7788b8"

falha() { echo "ERRO: $*" >&2; exit 1; }
confere() { [ "$2" = "$3" ] || falha "$1: esperado '$3', veio '$2'"; echo "ok: $1 = $3"; }
g() { git -C "$REPO" "$@"; }

[ ! -e "$DESTINO" ] || falha "destino já existe: $DESTINO"
for c in "$BASE_RELEASE" "$CHAT01" "$BASE_CHAT01"; do
  [ "$(g cat-file -t "$c" 2>/dev/null || true)" = "commit" ] || falha "commit $c ausente do clone"
done
confere "tree da base da release" "$(g rev-parse "$BASE_RELEASE^{tree}")" "$TREE_BASE_RELEASE"
confere "pai único do CHAT-01" "$(g rev-list --parents -n 1 "$CHAT01" | cut -d' ' -f2-)" "$BASE_CHAT01"
confere "arquivos do CHAT-01" "$(g diff --no-renames --name-only "$BASE_CHAT01" "$CHAT01" | paste -sd, -)" "$ARQUIVOS"

# A composição: merge de três vias com a base do CHAT-01 como ancestral, o
# mesmo que um cherry-pick faria, mas sem tocar índice, HEAD ou ref.
rc=0
TREE=$(g merge-tree --write-tree --merge-base="$BASE_CHAT01" "$BASE_RELEASE" "$CHAT01") || rc=$?
[ "$rc" = "0" ] || falha "a composição teve conflito (merge-tree saiu com $rc)"
confere "tree composta" "$TREE" "$TREE_ESPERADA"

# O que a composição muda em relação à v1.23.3: exatamente os quatro arquivos,
# e o MESMO patch (patch-id estável) do f2e43bc.
confere "arquivos alterados sobre a v1.23.3" "$(g diff --no-renames --name-only "$BASE_RELEASE" "$TREE" | paste -sd, -)" "$ARQUIVOS"
PID_CHAT01=$(g diff "$BASE_CHAT01" "$CHAT01" | g patch-id --stable | cut -d' ' -f1)
PID_COMPOSTO=$(g diff "$BASE_RELEASE" "$TREE" | g patch-id --stable | cut -d' ' -f1)
[ -n "$PID_CHAT01" ] || falha "patch-id do CHAT-01 vazio"
confere "patch-id da mudança aplicada = do f2e43bc" "$PID_COMPOSTO" "$PID_CHAT01"
confere "blob de ladoNaConversa.ts" "$(g rev-parse "$TREE:frontend/src/lib/ladoNaConversa.ts")" "$BLOB_LADO"
confere "blob de ladoNaConversa.test.ts" "$(g rev-parse "$TREE:frontend/src/test/lib/ladoNaConversa.test.ts")" "$BLOB_LADO_TESTE"
# Nada de backend, migration, embedding, dependência ou workflow.
confere "arquivos fora de frontend/src alterados" \
  "$(g diff --no-renames --name-only "$BASE_RELEASE" "$TREE" | grep -cv '^frontend/src/' || true)" "0"

# Materializa a árvore numa worktree destacada na v1.23.3 e troca o conteúdo
# pela tree composta. HEAD continua sendo a v1.23.3; nenhum commit é criado.
g worktree add --quiet --detach "$DESTINO" "$BASE_RELEASE"
git -C "$DESTINO" read-tree -u --reset "$TREE"
confere "tree materializada" "$(git -C "$DESTINO" write-tree)" "$TREE_ESPERADA"
confere "HEAD da árvore composta (sem commit novo)" "$(git -C "$DESTINO" rev-parse HEAD)" "$BASE_RELEASE"
[ -z "$(git -C "$DESTINO" status --porcelain --untracked-files=all -- . ':!frontend/src')" ] \
  || falha "árvore composta tem alteração fora de frontend/src"
echo "composicao=ok tree=$TREE patch_id=$PID_COMPOSTO"
