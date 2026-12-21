#!/usr/bin/env bash
set -euo pipefail

PROTECTED=(production staging)
HERE=$(cd "$(dirname "$0")" && pwd)

fail() {
  echo "$*" >&2
  exit 1
}

usage() {
  fail "Usage:
  environment.sh up <name> <image> [registry user]   start or replace an environment; with a user, the registry token comes on standard input
  environment.sh down <name>                         remove a preview
  environment.sh list                                the environments running
  environment.sh name <branch or text>               the environment name made from a branch, as the workflows make it"
}

name_of() {
  local name
  name=$(printf '%s' "$1" | tr '[:upper:]' '[:lower:]' | sed -E 's/[^a-z0-9]+/-/g; s/^-+//' | cut -c1-40 | sed -E 's/-+$//')
  [[ -n $name ]] || fail "No environment name can be made from '$1'"
  echo "$name"
}

check_name() {
  [[ $1 =~ ^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$ ]] ||
    fail "An environment's name is 1 to 40 lower-case letters, digits and hyphens, starting and ending with a letter or digit: '$1'"
}

load_settings() {
  cd "$HERE"
  [[ -f .env ]] || fail "No .env in $HERE: write one with DOMAIN=tactics.example.com"
  set -a
  source ./.env
  set +a
  [[ -n ${DOMAIN:-} ]] || fail "Set DOMAIN in $HERE/.env, for example DOMAIN=tactics.example.com"
  mkdir -p caddy/sites
}

host_of() {
  if [[ $1 == production ]]; then echo "$DOMAIN"; else echo "$1.$DOMAIN"; fi
}

pull() {
  local image=$1 user=$2
  if docker image inspect "$image" > /dev/null 2>&1; then return; fi
  if [[ -z $user ]]; then
    docker pull --quiet "$image" > /dev/null
    return
  fi
  REGISTRY_CONFIG=$(mktemp -d)
  trap 'rm -rf "$REGISTRY_CONFIG"' EXIT
  DOCKER_CONFIG=$REGISTRY_CONFIG docker login "${image%%/*}" --username "$user" --password-stdin > /dev/null
  DOCKER_CONFIG=$REGISTRY_CONFIG docker pull --quiet "$image" > /dev/null
  rm -rf "$REGISTRY_CONFIG"
}

wait_until_healthy() {
  local status
  for _ in $(seq 60); do
    status=$(docker inspect --format '{{.State.Health.Status}}' "$1")
    [[ $status == healthy ]] && return
    [[ $status == unhealthy ]] && break
    sleep 2
  done
  docker logs --tail 50 "$1" >&2
  fail "$1 did not become healthy"
}

reload_caddy() {
  docker compose up --detach --quiet-pull caddy
  docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile
}

up() {
  local name=$1 image=$2 user=${3:-} container="lotr-$1"
  check_name "$name"
  load_settings
  pull "$image" "$user"
  docker compose up --detach --quiet-pull caddy
  docker rm --force "$container" > /dev/null 2>&1 || true
  docker run --detach --name "$container" --network lotr --restart unless-stopped \
    --label lotr.environment="$name" \
    --env ALLOWED_ORIGINS="${ALLOWED_ORIGINS:-}" \
    --log-opt max-size=20m --log-opt max-file=5 \
    "$image" > /dev/null
  wait_until_healthy "$container"
  printf '%s {\n\timport game %s\n}\n' "$(host_of "$name")" "$container" > "caddy/sites/$name.caddy"
  reload_caddy
  docker image prune --all --force --filter label=org.opencontainers.image.source > /dev/null
  echo "https://$(host_of "$name")"
}

down() {
  local name=$1
  check_name "$name"
  for protected in "${PROTECTED[@]}"; do
    [[ $name != "$protected" ]] || fail "$name isn't a preview: stop it by hand with docker rm --force lotr-$name"
  done
  load_settings
  if [[ ! -f caddy/sites/$name.caddy ]] && ! docker container inspect "lotr-$name" > /dev/null 2>&1; then
    echo "No environment named $name"
    return
  fi
  rm -f "caddy/sites/$name.caddy"
  reload_caddy
  docker rm --force "lotr-$name" > /dev/null
  echo "Removed $name"
}

list() {
  load_settings
  docker ps --all --filter label=lotr.environment \
    --format '{{.Label "lotr.environment"}}\t{{.Image}}\t{{.Status}}'
}

case ${1:-} in
  up) [[ $# -eq 3 || $# -eq 4 ]] || usage; up "$2" "$3" "${4:-}" ;;
  down) [[ $# -eq 2 ]] || usage; down "$2" ;;
  list) [[ $# -eq 1 ]] || usage; list ;;
  name) [[ $# -eq 2 ]] || usage; name_of "$2" ;;
  *) usage ;;
esac
