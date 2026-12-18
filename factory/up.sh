#!/usr/bin/env bash
# Richtet die Pipeline dieses Repos in der Software-Factory ein
# (https://github.com/iweinzierl/open-software-factory): baut und pusht die
# Images, legt die Agenten aus factory/agents.json (Prompts in
# factory/prompts/) an und importiert factory/pipeline.yaml. Erneut
# ausführen nach Änderungen an Prompts oder agents.json: vorhandene Agenten
# (gleicher Name) werden aktualisiert; eine vorhandene Pipeline bleibt, nur
# ihr Checks-Image folgt dem neuen Tag.
#
# Einstellungen aus der Umgebung:
#   FACTORY_API_TOKEN  Pflicht: API-Token der Factory
#                      (factory-api token create <name>)
#   FACTORY_API        Basis-URL, Standard https://factory.dev4fun.cloud
#   CREDENTIAL_NAME    Credential der Agenten, Standard claude-code; muss
#                      schon existieren und ein `claude setup-token`-Token
#                      enthalten
#   REGISTRY           Standard ghcr.io/iweinzierl
#   TAG                Standard der kurze Commit
#   RUNTIME_IMAGE      Claude-Code-Runtime der Factory für die Doku-Stufen
#                      und als Basis des Build-Images
#   PUSH_IMAGES=1      Images bauen und pushen (docker login nötig)
#   PLATFORM           Standard linux/amd64
set -euo pipefail

dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="$(cd "$dir/.." && pwd)"
api_url="${FACTORY_API:-https://factory.dev4fun.cloud}"
api_url="${api_url%/}"
credential_name="${CREDENTIAL_NAME:-claude-code}"
registry="${REGISTRY:-ghcr.io/iweinzierl}"
registry="${registry%/}"
tag="${TAG:-$(git -C "$root" rev-parse --short HEAD)}"
platform="${PLATFORM:-linux/amd64}"
doc_image="${RUNTIME_IMAGE:-ghcr.io/iweinzierl/factory-claude-code-runtime:b8b7739}"
build_image="$registry/owl-build-claude-code:$tag"
checks_image="$registry/owl-checks:$tag"

die() {
  echo "factory/up.sh: $*" >&2
  exit 1
}

for tool in curl jq git; do
  command -v "$tool" > /dev/null || die "$tool ist nicht installiert"
done
[ -n "${FACTORY_API_TOKEN:-}" ] || die "FACTORY_API_TOKEN ist nicht gesetzt"

# Das Token geht über eine Header-Datei an curl, nie über argv.
auth_header="$(mktemp)"
trap 'rm -f "$auth_header"' EXIT
chmod 600 "$auth_header"
printf 'Authorization: Bearer %s\n' "$FACTORY_API_TOKEN" > "$auth_header"

api() {
  curl -sS --fail-with-body -H @"$auth_header" "$@"
}

api "$api_url/api/v1/credentials?limit=1" > /dev/null || die "die API unter $api_url lehnt das Token ab oder antwortet nicht"

if [ "${PUSH_IMAGES:-}" = 1 ]; then
  build() {
    echo "Baue und pushe $1 für $platform."
    docker buildx build -f "$dir/Dockerfile" --target "$2" -t "$1" \
      --build-arg "RUNTIME_IMAGE=$doc_image" \
      --label "org.opencontainers.image.source=https://github.com/iweinzierl/open-world-learning-app" \
      --platform "$platform" --push "$root"
  }
  build "$build_image" build-runtime
  build "$checks_image" checks
fi

# list_all <pfad> gibt alle Einträge einer paginierten Liste als JSON-Array aus.
list_all() {
  local path="$1" cursor="" page all='[]'
  while :; do
    page="$(api -G "$api_url$path" --data-urlencode limit=200 ${cursor:+--data-urlencode "cursor=$cursor"})"
    all="$(jq -c --argjson a "$all" '$a + .items' <<< "$page")"
    cursor="$(jq -r '.next_cursor // ""' <<< "$page")"
    [ -n "$cursor" ] || break
  done
  printf '%s' "$all"
}

credential_id="$(list_all /api/v1/credentials | jq -r --arg n "$credential_name" '[.[] | select(.name == $n)][0].id // ""')"
[ -n "$credential_id" ] || die "kein Credential namens $credential_name; zuerst auf der Credentials-Seite anlegen"

existing_agents="$(list_all /api/v1/agents)"
count="$(jq '.agents | length' "$dir/agents.json")"
for i in $(seq 0 $((count - 1))); do
  entry="$(jq -c ".agents[$i]" "$dir/agents.json")"
  name="$(jq -r .name <<< "$entry")"
  prompt_file="$dir/prompts/$name.md"
  [ -f "$prompt_file" ] || die "Prompt fehlt: $prompt_file"
  case "$(jq -r .image <<< "$entry")" in
    doc) image="$doc_image" ;;
    build) image="$build_image" ;;
    *) die "Agent $name: image muss doc oder build sein" ;;
  esac
  body="$(jq -n --argjson e "$entry" --rawfile prompt "$prompt_file" \
    --arg image "$image" --arg cred "$credential_id" '{
      name: $e.name, runtime_image: $image, provider_credential_id: $cred,
      model: $e.model, prompt: $prompt, tools: $e.tools, resources: $e.resources
    }')"
  id="$(jq -r --arg n "$name" '[.[] | select(.name == $n)][0].id // ""' <<< "$existing_agents")"
  if [ -n "$id" ]; then
    api -X PATCH -H 'Content-Type: application/json' "$api_url/api/v1/agents/$id" -d "$body" > /dev/null
    echo "Agent $name aktualisiert ($id), Image $image."
  else
    id="$(api -X POST -H 'Content-Type: application/json' "$api_url/api/v1/agents" -d "$body" | jq -r .id)"
    echo "Agent $name angelegt ($id), Image $image."
  fi
done

pipeline_name="$(sed -n 's/^name: //p' "$dir/pipeline.yaml")"
pipeline="$(list_all /api/v1/pipelines | jq -c --arg n "$pipeline_name" '[.[] | select(.name == $n)][0] // empty')"
if [ -n "$pipeline" ]; then
  pipeline_id="$(jq -r .id <<< "$pipeline")"
  if [ "$(jq -r .checks.image <<< "$pipeline")" = "$checks_image" ]; then
    echo "Pipeline $pipeline_name existiert ($pipeline_id), unverändert."
  else
    jq -c --arg image "$checks_image" '{checks: {image: $image, command: .checks.command}, version: .version}' <<< "$pipeline" \
      | api -X PATCH -H 'Content-Type: application/json' "$api_url/api/v1/pipelines/$pipeline_id" -d @- \
      | jq -r '"Pipeline \(.name) (\(.id)): Checks-Image jetzt \(.checks.image) (Version \(.version))."'
  fi
else
  sed "s|^  image: owl-checks:dev\$|  image: $checks_image|" "$dir/pipeline.yaml" \
    | api -X POST -H 'Content-Type: application/yaml' "$api_url/api/v1/pipelines/import" --data-binary @- \
    | jq -r '"Pipeline \(.name) angelegt (\(.id)) für \(.repository), Label \(.trigger_label), Checks-Image \(.checks.image)."'
fi

echo
echo "Der Build-Agent braucht den Sandbox-Step-Pod. Im Orchestrator muss genau dieses Image stehen:"
echo "  STEP_SANDBOX_IMAGES / orchestrator.stepSandboxImages: $build_image"
