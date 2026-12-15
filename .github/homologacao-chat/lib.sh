# Funções do laboratório do chat com Redis real (CHAT-01, TaskHS #2746).
# Carregado por `. .github/homologacao-chat/lib.sh` em cada passo do workflow
# homologacao-chat-redis.yml. Não roda sozinho e não tem efeito ao carregar.
#
# Regras que todas as funções seguem:
#   - log bruto (que pode ter token na URL do WebSocket ou senha num erro do
#     Playwright) vai para $BASE/bruto, que NUNCA é publicado; o que vira
#     evidência passa antes pelo filtra_logs.py;
#   - nenhuma entrada do dispatch é impressa antes de validada;
#   - nada publica porta no runner, e da rede do laboratório não se chega à
#     internet; a internet só é usada no preparo (pull, npm, pip), antes de
#     existir dado ou serviço do laboratório.
set -euo pipefail

DIR_LAB="$GITHUB_WORKSPACE/.github/homologacao-chat"

falha() { echo "::error::$*"; exit 1; }
ok() { echo "ok: $*"; }
confere() { [ "$2" = "$3" ] || falha "$1: esperado '$3', veio '$2'"; ok "$1 = $3"; }
# Manifesto sha256sum utilizável: ao menos uma linha e nenhuma para a entrada
# padrão ("-"), que é o que um sha256sum sem arquivos produz.
manifesto_valido() { [ -s "$1" ] && ! grep -qE '^[0-9a-f]{64} [ *]-$' "$1"; }

# ── Entradas e referências ───────────────────────────────────────────────
valida_entradas() {
  local sha
  for sha in "$IN_FRONT_BASE" "$IN_API"; do
    [[ "$sha" =~ ^[0-9a-f]{40}$ ]] || falha "SHA de entrada fora do formato (40 hex minúsculos)"
  done
  [ "$IN_CONFIRMACAO" = "$CONFIRMACAO_ESPERADA" ] || falha "frase de confirmação incorreta"
  case "$IN_TOPOLOGIAS" in T1+T2 | T1 | T2) ;; *) falha "topologias fora da lista (T1+T2, T1, T2)" ;; esac
  case "$IN_OBJETO" in
    B)
      confere "objeto B: base do front (release/v1.23.3)" "$IN_FRONT_BASE" "$APROVADO_RELEASE"
      confere "objeto B: API" "$IN_API" "$APROVADO_API"
      ;;
    A)
      confere "objeto A: front (main integrada)" "$IN_FRONT_BASE" "$APROVADO_MAIN"
      confere "objeto A: API (main integrada)" "$IN_API" "$APROVADO_MAIN"
      ;;
    *) falha "objeto fora da lista (A, B)" ;;
  esac
}

confere_referencias() {
  local c
  for c in "$APROVADO_RELEASE" "$APROVADO_MAIN" "$APROVADO_API" "$APROVADO_CHAT01"; do
    [ "$(git cat-file -t "$c" 2>/dev/null || true)" = "commit" ] || falha "commit $c ausente do checkout"
  done
  confere "tree da release v1.23.3" "$(git rev-parse "$APROVADO_RELEASE^{tree}")" "$TREE_RELEASE"
  confere "tree da main integrada" "$(git rev-parse "$APROVADO_MAIN^{tree}")" "$TREE_MAIN"
  confere "tree da API" "$(git rev-parse "$APROVADO_API^{tree}")" "$TREE_API"
  git merge-base --is-ancestor "$APROVADO_RELEASE" origin/release/v1.23.3 || falha "v1.23.3 aprovada fora de release/v1.23.3"
  git merge-base --is-ancestor "$APROVADO_API" origin/main || falha "API aprovada fora da main"
  git merge-base --is-ancestor "$APROVADO_MAIN" origin/main || falha "main integrada aprovada fora da main"
  git merge-base --is-ancestor "$APROVADO_CHAT01" "$APROVADO_MAIN" || falha "CHAT-01 fora da main integrada"
  # O backend que o chat usa é o MESMO na API aprovada e na main integrada:
  # é o que permite usar a 94e2037 para o objeto B (compatibilidade, objeto C).
  # shellcheck disable=SC2086
  git diff --quiet "$APROVADO_API" "$APROVADO_MAIN" -- $ARQUIVOS_BACKEND_CHAT \
    || falha "backend do chat difere entre a API aprovada e a main integrada"
  ok "backend do chat idêntico entre $APROVADO_API e $APROVADO_MAIN"
  { echo "objeto=$IN_OBJETO"; echo "topologias=$IN_TOPOLOGIAS"
    echo "release=$APROVADO_RELEASE"; echo "main=$APROVADO_MAIN"; echo "api=$APROVADO_API"; echo "chat01=$APROVADO_CHAT01"
    echo "workflow_ref=$GITHUB_WORKFLOW_REF"; echo "workflow_sha=$GITHUB_SHA"
    (cd "$DIR_LAB" && find . -maxdepth 1 -type f -print0 | sort -z | xargs -0 -r sha256sum) | sed 's/^/arquivo_do_laboratorio=/'; } > "$EVID/referencias.txt"
}

arvore() {
  git worktree add --quiet --detach "$BASE/arvores/$1" "$2"
  confere "commit na árvore $1" "$(git -C "$BASE/arvores/$1" rev-parse HEAD)" "$2"
  [ -z "$(git -C "$BASE/arvores/$1" status --porcelain --untracked-files=all)" ] || falha "árvore $1 não é um checkout limpo"
}

# Front e API do objeto escolhido. B: v1.23.3 + só a mudança do CHAT-01, com
# a API aprovada. A: front e API da main integrada.
prepara_arvores() {
  mkdir -p "$BASE/arvores"
  case "$IN_OBJETO" in
    B)
      bash "$DIR_LAB/compoe_release.sh" "$GITHUB_WORKSPACE" "$BASE/arvores/front" | tee "$EVID/composicao.txt"
      arvore api "$APROVADO_API"
      ;;
    A)
      arvore front "$APROVADO_MAIN"
      arvore api "$APROVADO_MAIN"
      ;;
  esac
  echo "tree_front=$(git -C "$BASE/arvores/front" write-tree)" >> "$EVID/referencias.txt"
  grep -qx '\.env\*' "$BASE/arvores/front/frontend/.dockerignore" || falha ".dockerignore do front não exclui .env*"
}

# ── Imagens ──────────────────────────────────────────────────────────────
camadas() { docker image inspect -f '{{json .RootFS.Layers}}' "$1"; }
comeca_com() {
  jq -en --argjson i "$(camadas "$1")" --argjson b "$(camadas "$2")" '$i[0:($b | length)] == $b' > /dev/null
}

# digest_atual <registro> <repositório> <tag> — para onde a tag pública aponta hoje.
digest_atual() {
  local cab=() token
  if [ "$1" = "docker.io" ]; then
    token=$(curl -fsS -m 20 "https://auth.docker.io/token?service=registry.docker.io&scope=repository:$2:pull" | jq -r '.token')
    # Na saída de erro: esta função roda dentro de $(…), e a máscara (com o token)
    # não pode virar parte do digest que vai para bases.txt. O runner processa
    # comandos ::add-mask:: das duas saídas.
    echo "::add-mask::$token" >&2
    cab=(-H "Authorization: Bearer $token")
    set -- registry-1.docker.io "$2" "$3"
  fi
  curl -fsSI -m 20 "${cab[@]}" \
    -H 'Accept: application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json' \
    "https://$1/v2/$2/manifests/$3" | tr -d '\r' | awk -F': ' 'tolower($1) == "docker-content-digest" {print $2}'
}

# As tags dos Dockerfiles passam a apontar, NESTE runner, para os digests
# fixados; a deriva da tag pública é medida e registrada, não seguida.
fixa_bases() {
  local par tag reg repo rotulo fixada atual
  : > "$EVID/bases.txt"
  for par in \
    "node:20-alpine|docker.io|library/node|20-alpine|$IMAGEM_NODE" \
    "nginx:alpine|docker.io|library/nginx|alpine|$IMAGEM_NGINX" \
    "python:3.13-slim|docker.io|library/python|3.13-slim|$IMAGEM_PYTHON" \
    "-|docker.io|library/redis|7.4.12|$IMAGEM_REDIS" \
    "-|docker.io|pgvector/pgvector|0.8.6-pg17|$IMAGEM_BANCO" \
    "-|mcr.microsoft.com|playwright|v1.59.1-noble|$IMAGEM_PW"; do
    IFS='|' read -r tag reg repo rotulo fixada <<< "$par"
    # Pull limitado e repetido uma vez: um pull travado no registro não pode consumir o passo inteiro.
    timeout 180 docker pull -q "$fixada" > /dev/null || timeout 180 docker pull -q "$fixada" > /dev/null \
      || falha "pull de $fixada não concluiu em 2 tentativas de 180 s"
    if [ "$tag" != "-" ]; then
      docker tag "$(docker image inspect -f '{{.Id}}' "$fixada")" "$tag"
      confere "tag local $tag = imagem fixada" "$(docker image inspect -f '{{.Id}}' "$tag")" "$(docker image inspect -f '{{.Id}}' "$fixada")"
    fi
    atual=$(digest_atual "$reg" "$repo" "$rotulo" || true)
    echo "$repo:$rotulo fixado=${fixada##*@} tag-hoje=${atual:-indisponivel}" | tee -a "$EVID/bases.txt"
    if [ -n "$atual" ] && [ "$atual" != "${fixada##*@}" ]; then
      echo "::warning::deriva: $repo:$rotulo hoje aponta para $atual; o laboratório usa ${fixada##*@}"
    fi
  done
}

# constroi_front <nome> <VITE_API_URL> — imagem do Dockerfile real do front.
constroi_front() {
  local ctx="$BASE/arvores/front/frontend"
  docker build --target builder --build-arg VITE_API_URL="$2" -t "$P-builder-$1" "$ctx" > "$BASE/bruto/build-builder-$1.log" 2>&1 \
    || { tail -n 40 "$BASE/bruto/build-builder-$1.log"; falha "build do builder ($1) falhou"; }
  docker build --build-arg VITE_API_URL="$2" -t "$P-img-$1" "$ctx" > "$BASE/bruto/build-$1.log" 2>&1 \
    || { tail -n 40 "$BASE/bruto/build-$1.log"; falha "build do front ($1) falhou"; }
  comeca_com "$P-builder-$1" "$IMAGEM_NODE" || falha "$1: builder fora do node:20-alpine fixado"
  comeca_com "$P-img-$1" "$IMAGEM_NGINX" || falha "$1: imagem final fora do nginx:alpine fixado"
  confere "$1: camadas acima do nginx fixado" \
    "$(jq -n --argjson i "$(camadas "$P-img-$1")" --argjson b "$(camadas "$IMAGEM_NGINX")" '($i | length) - ($b | length)')" "2"
  docker run --rm --network none --entrypoint sh "$P-builder-$1" -c 'cd /app/dist && find . -type f -print0 | sort -z | xargs -0 -r sha256sum' > "$EVID/dist-$1.sha256" \
    || falha "$1: não foi possível gerar o manifesto do dist"
  manifesto_valido "$EVID/dist-$1.sha256" || falha "$1: dist vazio"
  docker run --rm -i --network none --entrypoint sh "$P-img-$1" -c 'cd /usr/share/nginx/html && sha256sum -c -s -' < "$EVID/dist-$1.sha256" \
    || falha "$1: o que o nginx serve difere do dist do builder"
  # O bundle aponta para a API do laboratório e só para ela. Sem -q: o grep lê tudo, o cat não leva
  # broken pipe e o pipefail só reprova quando a URL falta ou o docker run falha.
  docker run --rm --network none --entrypoint sh "$P-img-$1" -c 'cat /usr/share/nginx/html/assets/*.js' | grep -F -- "$2" > /dev/null \
    || falha "$1: bundle sem a API do laboratório ($2)"
  echo "$1 id=$(docker image inspect -f '{{.Id}}' "$P-img-$1") api=$2" >> "$EVID/imagens.txt"
  ok "front $1: Dockerfile real, nginx real, bases fixadas, dist conferido"
}

constroi_api() {
  docker build -t "$P-img-api" "$BASE/arvores/api/backend" > "$BASE/bruto/build-api.log" 2>&1 \
    || { tail -n 40 "$BASE/bruto/build-api.log"; falha "build da API falhou"; }
  comeca_com "$P-img-api" "$IMAGEM_PYTHON" || falha "API fora do python:3.13-slim fixado"
  echo "api id=$(docker image inspect -f '{{.Id}}' "$P-img-api") commit=$(git -C "$BASE/arvores/api" rev-parse HEAD)" >> "$EVID/imagens.txt"
  ok "API: Dockerfile real sobre o python:3.13-slim fixado"
}

# @playwright/test pelo lockfile do front homologado, sem scripts de
# instalação: o navegador já vem na imagem fixada.
prepara_playwright() {
  mkdir -p "$BASE/pw/chat"
  cp "$BASE/arvores/front/frontend/package.json" "$BASE/arvores/front/frontend/package-lock.json" "$BASE/pw/"
  cp "$DIR_LAB/cenarios-chat-redis.spec.ts" "$DIR_LAB/playwright.config.ts" "$BASE/pw/chat/"
  docker run --rm --network bridge -v "$BASE/pw:/pw" -w /pw "$IMAGEM_PW" \
    npm ci --ignore-scripts --no-audit --no-fund > "$BASE/bruto/playwright-npm-ci.log" 2>&1 \
    || { tail -n 40 "$BASE/bruto/playwright-npm-ci.log"; falha "npm ci do Playwright falhou"; }
  confere "@playwright/test e playwright-core = imagem" \
    "$(docker run --rm --network none -v "$BASE/pw:/pw:ro" -w /pw "$IMAGEM_PW" sh -c \
      'node -p "require(\"@playwright/test/package.json\").version + \" \" + require(\"playwright-core/package.json\").version"')" \
    "$VERSAO_PW $VERSAO_PW"
  # O spec lê o ambiente e o dados.json ao carregar, e nesta etapa ainda não há
  # semente nem senha: a listagem recebe as variáveis da topologia de verdade
  # (as checagens de T1/T2 do spec rodam sobre elas) e, no lugar do resto,
  # valores sintéticos e um dados.json com a forma que o semear.py produz.
  # Nada disso chega aos cenários: roda_cenarios passa o ambiente real.
  mkdir -p "$BASE/pw-lista"
  cat > "$BASE/pw-lista/dados.json" << 'JSON'
{"rodada": "lista",
 "usuarios": {"cli_a": {"id": "00000000-0000-4000-8000-000000000001", "email": "cli.a.lista@example.com", "papel": "client"},
              "cli_b": {"id": "00000000-0000-4000-8000-000000000002", "email": "cli.b.lista@example.com", "papel": "client"},
              "tec_a": {"id": "00000000-0000-4000-8000-000000000003", "email": "tec.a.lista@example.com", "papel": "technician"},
              "tec_b": {"id": "00000000-0000-4000-8000-000000000004", "email": "tec.b.lista@example.com", "papel": "technician"},
              "admin": {"id": "00000000-0000-4000-8000-000000000005", "papel": "admin"}},
 "chamados": {"cli_a": "00000000-0000-4000-8000-00000000000a", "cli_b": "00000000-0000-4000-8000-00000000000b"},
 "historico": [{"autor": "cli_a", "texto": "lista"}, {"autor": "tec_a", "texto": "lista"},
               {"autor": "admin", "texto": "lista"}, {"autor": "tec_b", "texto": "lista"}]}
JSON
  jq -e '.chamados.cli_a and .chamados.cli_b and (.historico | length == 4)' "$BASE/pw-lista/dados.json" > /dev/null \
    || falha "dados sintéticos da listagem fora do contrato da semente"
  docker run --rm --network none -v "$BASE/pw:/pw:ro" -v "$BASE/pw-lista/dados.json:/dados/dados.json:ro" -w /pw \
    -e TOPOLOGIA -e "OBJETO=$IN_OBJETO" -e FRONT_CLIENTE -e FRONT_EQUIPE -e API_CLIENTE -e API_EQUIPE \
    -e SAIDA=/tmp -e SINAIS=/tmp -e DADOS=/dados/dados.json \
    -e ADMIN_EMAIL=admin.lista@example.com -e ADMIN_SENHA=lista -e SENHA_CLI_A=lista -e SENHA_CLI_B=lista \
    -e SENHA_TEC_A=lista -e SENHA_TEC_B=lista \
    "$IMAGEM_PW" ./node_modules/.bin/playwright test --config=chat/playwright.config.ts --list > "$EVID/playwright-lista.txt" 2>&1 \
    || { cat "$EVID/playwright-lista.txt"; falha "o Playwright não listou os cenários"; }
  # Os 12 cenários R1–R12 (R1b e R5/R6 contam como um cada) num arquivo só.
  confere "cenários listados pelo Playwright" "$(grep -E '^Total: ' "$EVID/playwright-lista.txt")" "Total: 12 tests in 1 file"
}

# ── Rede isolada e serviços ──────────────────────────────────────────────
sql() { docker exec "$P-pg" psql -U postgres -d "$1" -At -v ON_ERROR_STOP=1 -c "$2"; }
sem_porta() { [ -z "$(docker port "$P-$1")" ] || falha "$1 tem porta publicada no runner"; ok "$1: sem porta publicada"; }
saude() { docker exec "$P-$1" curl -sS -m 8 http://localhost:8000/api/v1/health 2>/dev/null || echo '{}'; }
numsub() { docker exec "$P-redis" redis-cli PUBSUB NUMSUB helphs:chat | sed -n 2p; }

sobe_banco_e_redis() {
  docker network create --internal "$REDE" > /dev/null
  confere "rede do laboratório é interna" "$(docker network inspect -f '{{.Internal}}' "$REDE")" "true"
  POSTGRES_PASSWORD="$PG_SENHA" docker run -d --name "$P-pg" --network "$REDE" \
    -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD -e POSTGRES_DB=postgres "$IMAGEM_BANCO" > /dev/null
  docker run -d --name "$P-redis" --network "$REDE" "$IMAGEM_REDIS" > /dev/null
  local i
  for i in $(seq 1 60); do
    docker exec "$P-pg" pg_isready -h 127.0.0.1 -U postgres -d postgres > /dev/null 2>&1 && break
    [ "$i" = "60" ] && falha "Postgres não ficou pronto"; sleep 2
  done
  for i in $(seq 1 30); do
    [ "$(docker exec "$P-redis" redis-cli ping 2>/dev/null)" = "PONG" ] && break
    [ "$i" = "30" ] && falha "Redis não respondeu"; sleep 1
  done
  local pg redis
  pg=$(sql postgres 'SHOW server_version')
  [[ "$pg" == 17.* ]] || falha "o servidor não é PostgreSQL 17 ($pg)"
  redis=$(docker exec "$P-redis" redis-cli INFO server | tr -d '\r' | sed -n 's/^redis_version://p')
  [[ "$redis" == 7.* ]] || falha "o servidor não é Redis 7 ($redis)"
  sql postgres 'CREATE DATABASE homolog' > /dev/null
  sql homolog 'CREATE EXTENSION IF NOT EXISTS vector' > /dev/null
  echo "postgres=$pg pgvector=$(sql homolog "select extversion from pg_extension where extname = 'vector'") redis=$redis" | tee "$EVID/servicos.txt"
}

# sobe_api <nome> — o CMD é o start.sh real (migrations, seeds, uvicorn com 1 worker).
sobe_api() {
  DATABASE_URL="postgresql+asyncpg://postgres:${PG_SENHA}@$P-pg:5432/homolog" SEED_ADMIN_PASSWORD="$ADMIN_SENHA" \
    docker run -d --name "$P-$1" --hostname "$1" --network "$REDE" --network-alias "$1" \
    -v "$BASE/chaves:/app/keys:ro" \
    -e APP_ENV=testing \
    -e DATABASE_URL \
    -e SEED_ADMIN_PASSWORD \
    -e "REDIS_URL=redis://$P-redis:6379/0" \
    -e "CORS_ORIGINS=$ORIGENS_FRONT" \
    -e LLM_ENABLED=false \
    -e HELO_ENABLED=false \
    -e SLA_WARNING_INTERVAL_SECONDS=0 \
    "$P-img-api" > /dev/null
  local i estado
  for i in $(seq 1 90); do
    estado=$(docker inspect -f '{{.State.Status}}' "$P-$1" 2>/dev/null || echo ausente)
    [ "$estado" = "running" ] || { docker logs "$P-$1" > "$BASE/bruto/$1-boot.log" 2>&1 || true; falha "$1 parou no boot ($estado)"; }
    if [ "$(saude "$1" | jq -r '.chat_backplane.assinado // false')" = "true" ]; then
      ok "$1: readiness 200 e backplane assinado"
      return 0
    fi
    sleep 2
  done
  falha "$1 não ficou pronta (readiness com backplane assinado) em 180 s"
}

sobe_front() {
  docker run -d --name "$P-$1" --network "$REDE" --network-alias "$1" "$P-img-$1" > /dev/null
  local i
  for i in $(seq 1 30); do
    docker exec "$P-$1" wget -q -O /dev/null http://127.0.0.1/ 2>/dev/null && { ok "$1 no ar"; return 0; }
    sleep 1
  done
  falha "$1 não respondeu"
}

sem_saida() {
  local c rc
  for c in $APIS; do
    if docker exec "$P-$c" curl -sS -m 6 -o /dev/null https://pypi.org/simple/ 2>/dev/null; then
      falha "$c alcançou a internet: a rede não está isolada"
    fi
  done
  rc=0
  docker run --rm --network "$REDE" "$IMAGEM_PW" node -e \
    'fetch("https://pypi.org/simple/", { signal: AbortSignal.timeout(6000) }).then(() => process.exit(0), () => process.exit(3))' || rc=$?
  [ "$rc" = "3" ] || falha "o contêiner do Playwright alcançou a internet (ou falhou de outro jeito: $rc)"
  ok "APIs e Playwright: sem saída para a internet"
}

# Assinantes do canal do chat: um por processo. É a prova, do lado do Redis,
# de quantos processos estão ligados ao backplane.
confere_assinantes() {
  confere "assinantes de helphs:chat no Redis ($1)" "$(numsub)" "$(wc -w <<< "$APIS" | tr -d ' ')"
}

semeia() {
  docker exec -i -e ADMIN_EMAIL -e ADMIN_SENHA -e SENHA_CLI_A -e SENHA_CLI_B -e SENHA_TEC_A -e SENHA_TEC_B -e RODADA \
    "$P-api-a" python - < "$DIR_LAB/semear.py" > "$BASE/dados.json" 2> "$BASE/bruto/semear.log" \
    || { cat "$BASE/bruto/semear.log"; falha "semente sintética falhou"; }
  jq -e '.chamados.cli_a and .chamados.cli_b and (.historico | length == 4)' "$BASE/dados.json" > /dev/null || falha "semente incompleta"
  # Isolamento entre empresas: as duas clientes não podem cair na mesma empresa.
  confere "empresas distintas das clientes" \
    "$(sql homolog "select count(distinct company_id) from users where email like '%.lab${RODADA}@example.com' and role = 'client'")" "2"
}

# ── Cenários ─────────────────────────────────────────────────────────────
# Em segundo plano durante o Playwright: atende os sinais do R8.
controla_redis() {
  local s="$1" c t0 i
  while [ ! -e "$s/fim" ]; do
    if [ -e "$s/parar-redis" ] && [ ! -e "$s/redis-parado" ]; then
      date -u +%FT%T.%NZ > "$BASE/janela-inicio"
      echo "$(date -u +%FT%T.%3NZ) parar redis" >> "$EVID/redis-controle.txt"
      docker stop -t 5 "$P-redis" > /dev/null
      date -u +%FT%TZ > "$s/redis-parado"
    fi
    if [ -e "$s/retomar-redis" ] && [ ! -e "$s/redis-retomado" ]; then
      t0=$(date +%s)
      echo "$(date -u +%FT%T.%3NZ) retomar redis" >> "$EVID/redis-controle.txt"
      docker start "$P-redis" > /dev/null
      for i in $(seq 1 60); do [ "$(docker exec "$P-redis" redis-cli ping 2>/dev/null)" = "PONG" ] && break; sleep 1; done
      for c in $APIS; do
        for i in $(seq 1 60); do [ "$(saude "$c" | jq -r '.chat_backplane.assinado // false')" = "true" ] && break; sleep 1; done
        echo "$(date -u +%FT%T.%3NZ) $c assinado=$(saude "$c" | jq -r '.chat_backplane.assinado') apos $(($(date +%s) - t0)) s" >> "$EVID/redis-controle.txt"
      done
      echo "$(date -u +%FT%T.%3NZ) assinantes=$(numsub)" >> "$EVID/redis-controle.txt"
      date -u +%FT%T.%NZ > "$BASE/janela-fim"
      date -u +%FT%TZ > "$s/redis-retomado"
    fi
    sleep 0.5
  done
}

roda_cenarios() {
  local s="$BASE/sinais" ctl rc=0
  mkdir -p "$s" "$BASE/pw-saida"
  chmod 777 "$s" "$BASE/pw-saida"
  controla_redis "$s" &
  ctl=$!
  # O boot das APIs (readiness ainda subindo) fica fora da contagem do R12.
  date -u +%FT%T.%NZ > "$BASE/cenarios-inicio"
  docker run --rm --name "$P-pw" --network "$REDE" --init --shm-size=1g \
    -v "$BASE/pw:/pw:ro" -v "$BASE/pw-saida:/saida" -v "$s:/sinais" -v "$BASE/dados.json:/dados/dados.json:ro" -w /pw \
    -e CI=1 -e TOPOLOGIA -e "OBJETO=$IN_OBJETO" -e FRONT_CLIENTE -e FRONT_EQUIPE -e API_CLIENTE -e API_EQUIPE \
    -e SAIDA=/saida -e SINAIS=/sinais -e DADOS=/dados/dados.json \
    -e ADMIN_EMAIL -e ADMIN_SENHA -e SENHA_CLI_A -e SENHA_CLI_B -e SENHA_TEC_A -e SENHA_TEC_B \
    -e PLAYWRIGHT_JSON_OUTPUT_FILE=/saida/resultado.json \
    "$IMAGEM_PW" ./node_modules/.bin/playwright test --config=chat/playwright.config.ts \
    --reporter=list,json --output=/saida/test-results \
    > "$BASE/bruto/playwright.log" 2>&1 || rc=$?
  : > "$s/fim"
  wait "$ctl" || true
  echo "$rc" > "$BASE/rc-playwright"
  echo "assinantes de helphs:chat no fim dos cenários: $(numsub || echo indisponivel) (esperado $(wc -w <<< "$APIS" | tr -d ' '))" >> "$EVID/redis-controle.txt"
  rc=0
  confere_logs_api || rc=$?
  echo "$rc" > "$BASE/rc-logs"
}

# R12 do lado das APIs, por fase: antes de parar o Redis, durante a queda e
# depois que todos reassinaram. Fora da janela: 0 traceback e 0 resposta 5xx.
# Na janela, só se registra (a queda é provocada). `publish falhou` é log de
# DEBUG no backplane e não aparece no nível INFO: não dá para contar.
confere_logs_api() {
  local c ini fim fase arg n5 nt rc=0 comeco
  comeco=$(cat "$BASE/cenarios-inicio")
  ini=$(cat "$BASE/janela-inicio" 2>/dev/null || true)
  fim=$(cat "$BASE/janela-fim" 2>/dev/null || true)
  : > "$EVID/logs-api-por-fase.txt"
  for c in $APIS; do
    for fase in antes durante depois; do
      case "$fase" in
        antes) arg=(--since "$comeco"); [ -n "$ini" ] && arg+=(--until "$ini") ;;
        durante) [ -n "$ini" ] && [ -n "$fim" ] || continue; arg=(--since "$ini" --until "$fim") ;;
        depois) [ -n "$fim" ] || continue; arg=(--since "$fim") ;;
      esac
      docker logs "${arg[@]}" "$P-$c" > "$BASE/bruto/fase-$c-$fase.txt" 2>&1 || true
      nt=$(grep -c 'Traceback (most recent call last)' "$BASE/bruto/fase-$c-$fase.txt" || true)
      n5=$(grep -cE '" 5[0-9]{2}( |$)' "$BASE/bruto/fase-$c-$fase.txt" || true)
      echo "$c $fase tracebacks=$nt respostas_5xx=$n5"         "caiu=$(grep -c 'Backplane do chat caiu' "$BASE/bruto/fase-$c-$fase.txt" || true)"         "restabelecida=$(grep -c 'assinatura restabelecida' "$BASE/bruto/fase-$c-$fase.txt" || true)"         "entrega_local_falhou=$(grep -c 'entrega local falhou' "$BASE/bruto/fase-$c-$fase.txt" || true)"         "envelope_ilegivel=$(grep -c 'envelope ilegível' "$BASE/bruto/fase-$c-$fase.txt" || true)" >> "$EVID/logs-api-por-fase.txt"
      if [ "$fase" != "durante" ] && { [ "$nt" != "0" ] || [ "$n5" != "0" ]; }; then
        echo "::error::$c: $nt traceback(s) e $n5 resposta(s) 5xx na fase '$fase' (fora da janela do Redis)"
        rc=1
      fi
    done
  done
  cat "$EVID/logs-api-por-fase.txt"
  return "$rc"
}

# ── Evidências ───────────────────────────────────────────────────────────
segredos_lab() { printf '%s\n' "$PG_SENHA" "$ADMIN_SENHA" "$SENHA_CLI_A" "$SENHA_CLI_B" "$SENHA_TEC_A" "$SENHA_TEC_B"; }

coleta() {
  local c
  for c in $APIS $FRONTS redis pg; do
    docker logs --timestamps "$P-$c" > "$BASE/bruto/$c.log" 2>&1 || true
  done
  cp "$BASE/pw-saida/resultado.json" "$BASE/bruto/playwright.json" 2>/dev/null || true
  cp "$BASE/pw-saida/cenarios-$TOPOLOGIA.json" "$BASE/bruto/cenarios-$TOPOLOGIA.json" 2>/dev/null || true
  for c in "$BASE"/bruto/*.log "$BASE"/bruto/*.json; do
    [ -e "$c" ] || continue
    SEGREDOS_LAB="$(segredos_lab)" python3 -I "$DIR_LAB/filtra_logs.py" "$c" "$EVID/$(basename "$c")"
  done
}

# O que não pode chegar a nenhum artefato: JWT, token em URL ou texto, chave
# privada e URL de banco com senha. As senhas efêmeras são conferidas à parte,
# pelo valor exato.
PADROES_SENSIVEIS='eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}|(access_|refresh_)?token=[^<&[:space:]"]|BEGIN [A-Z ]*PRIVATE KEY|postgres(ql)?(\+asyncpg)?://[^:/@ ]+:[^<@ ]+@'

# arquivos_sensiveis <alvo> — caminhos dos arquivos com senha efêmera ou
# padrão sensível, um por linha. Só NOMES: nenhum conteúdo é impresso.
# Sai com 2 se a própria busca falhar (falha fechada para quem chama).
arquivos_sensiveis() {
  local rc lista_s lista_p
  rc=0; lista_s=$(segredos_lab | grep -rlF -f - -- "$1") || rc=$?
  [ "$rc" -le 1 ] || return 2
  rc=0; lista_p=$(grep -rlE -- "$PADROES_SENSIVEIS" "$1") || rc=$?
  [ "$rc" -le 1 ] || return 2
  printf '%s\n%s\n' "$lista_s" "$lista_p" | sed '/^$/d' | sort -u
}

# Última barreira antes do upload. Achado sensível = falha fechada: o job sai
# com erro, NADA das evidências é publicado e nada é apagado (o runner
# efêmero é descartado pela própria plataforma). Só sobe um diagnóstico com
# contagem e nomes fixos de arquivo, e só se ele mesmo passar pela varredura.
varre() {
  local rc lista diag="$BASE/diagnostico" n
  rc=0; lista=$(arquivos_sensiveis "$EVID") || rc=$?
  [ "$rc" = "0" ] || { echo "publicar=nada" >> "$GITHUB_OUTPUT"; falha "a varredura final falhou ($rc): nada é publicado"; }
  if [ -z "$lista" ]; then
    # Falha ao gerar ou manifesto sem arquivo: publicar=nada vai para o
    # GITHUB_OUTPUT ANTES da falha, e nada é publicado.
    if ! (cd "$EVID" && find . -type f ! -name SHA256SUMS.txt -print0 | sort -z | xargs -0 -r sha256sum > SHA256SUMS.txt); then
      echo "publicar=nada" >> "$GITHUB_OUTPUT"; falha "o manifesto das evidências não pôde ser gerado: nada é publicado"
    fi
    manifesto_valido "$EVID/SHA256SUMS.txt" \
      || { echo "publicar=nada" >> "$GITHUB_OUTPUT"; falha "nenhuma evidência a publicar (manifesto vazio): nada é publicado"; }
    echo "publicar=evidencias" >> "$GITHUB_OUTPUT"
    ok "varredura limpa; $(wc -l < "$EVID/SHA256SUMS.txt") arquivos com SHA-256"
    return 0
  fi
  n=$(wc -l <<< "$lista" | tr -d ' ')
  mkdir -p "$diag"
  {
    echo "Publicacao das evidencias BLOQUEADA pela varredura final (topologia $TOPOLOGIA)."
    echo "arquivos_com_conteudo_sensivel=$n"
    echo "Nenhum valor foi impresso. As evidencias nao foram publicadas nem apagadas;"
    echo "ficam no runner efemero, descartado pela plataforma ao fim do job."
    echo "arquivos:"
    # Os nomes são os fixos do laboratório; qualquer outro caractere é omitido.
    sed "s|^$EVID/||; s|[^A-Za-z0-9._/-]|?|g; s|^|  |" <<< "$lista"
  } > "$diag/PUBLICACAO-BLOQUEADA.txt"
  local no_diag
  rc=0; no_diag=$(arquivos_sensiveis "$diag") || rc=$?
  if [ "$rc" = "0" ] && [ -z "$no_diag" ]; then
    echo "publicar=diagnostico" >> "$GITHUB_OUTPUT"
  else
    echo "publicar=nada" >> "$GITHUB_OUTPUT"
  fi
  echo "::error::a varredura final achou conteúdo sensível em $n arquivo(s); publicação das evidências bloqueada"
  return 1
}
