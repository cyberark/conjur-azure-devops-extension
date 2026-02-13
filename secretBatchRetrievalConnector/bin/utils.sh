declare DOCKER_COMPOSE_ARGS

# shellcheck disable=SC2086
# DOCKER_COMPOSE_ARGS needs to stay unquoted to work 
function dockerCompose() {
  docker compose $DOCKER_COMPOSE_ARGS "$@"
}

function conjurExec() {
  if [[ "$TARGET" == "oss" ]]; then
    dockerCompose exec -T conjur "$@"
  else
    dockerCompose exec -T conjur-server "$@"
  fi
}

function clientExec() {
  dockerCompose exec -T client "$@"
}

function make_network(){
  local name="$1"
  if ! docker network inspect "$name" > /dev/null 2>&1; then
    docker network create "$name"
  fi
}