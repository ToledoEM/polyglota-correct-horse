#!/usr/bin/env bash
# Runs the Home Assistant image the way Supervisor does and checks it.
#
#   scripts/smoke_addon.sh <image>
#
# REQUIRE_APPARMOR=1 fails when the host has no AppArmor (CI sets it). Without
# it, the AppArmor part is skipped on such hosts, for example Docker Desktop.
set -euo pipefail

image=${1:?usage: smoke_addon.sh <image>}
cd "$(dirname "$0")/.."
addon=polyglota_correct_horse
version=$(sed -n 's/^version: "\(.*\)"/\1/p' "$addon/config.yaml")

subnet=172.30.32.0/23   # Supervisor's own network
ingress=172.30.32.2     # the only client Home Assistant wants to see
key=00000000-1111-2222-3333-444444444444
name=pch-smoke-$$
# Supervisor puts the hash of the repository in front of the profile name.
profile=abcd1234_$addon
network='' own_network='' own_profile='' failed=0

# shellcheck disable=SC2329 # called by trap
cleanup() {
  docker stop -t 1 "$name" >/dev/null 2>&1 || true
  docker rm "$name" >/dev/null 2>&1 || true
  docker volume rm "$name" >/dev/null 2>&1 || true
  [ -z "$own_network" ] || docker network rm "$own_network" >/dev/null || true
  [ -z "$own_profile" ] || sudo apparmor_parser -R "$own_profile" || true
  [ -z "$own_profile" ] || unlink "$own_profile" || true
}
trap cleanup EXIT

check() { # check <what> <command...>
  local what=$1
  shift
  if "$@"; then echo "ok    $what"; else echo "FAIL  $what"; failed=1; fi
}

label() { docker image inspect -f "{{index .Config.Labels \"$1\"}}" "$image"; }

# fetch <client address> <path>: prints the status and the body
fetch() {
  docker run --rm --network "$network" --ip "$1" --entrypoint python "$image" -c '
import sys, urllib.error, urllib.request
try:
    answer = urllib.request.urlopen(sys.argv[1], timeout=5)
except urllib.error.HTTPError as error:
    answer = error
print(answer.status, answer.read().decode())' "http://$address:8000$2"
}

echo "$image, version $version"
check "label io.hass.type is app" test "$(label io.hass.type)" = app
check "label io.hass.version is $version" test "$(label io.hass.version)" = "$version"

# Two networks cannot share a subnet, so use the one that has it.
for id in $(docker network ls -q); do
  if [ "$(docker network inspect -f '{{range .IPAM.Config}}{{.Subnet}}{{end}}' "$id")" = "$subnet" ]; then
    network=$id
  fi
done
if [ -z "$network" ]; then
  docker network create --subnet "$subnet" "$name" >/dev/null
  network=$name own_network=$name
fi
address=172.30.33.10

security=(--security-opt seccomp=unconfined --cap-drop NET_RAW)
if [ -d /sys/kernel/security/apparmor ] && command -v apparmor_parser >/dev/null; then
  own_profile=$(mktemp)
  sed "s/^profile $addon /profile $profile /" "$addon/apparmor.txt" >"$own_profile"
  sudo apparmor_parser -r "$own_profile"
  security+=(--security-opt "apparmor=$profile")
elif [ "${REQUIRE_APPARMOR:-}" = 1 ]; then
  echo "FAIL  this host has no AppArmor"
  exit 1
else
  echo "skip  AppArmor is not available here"
fi

denials() {
  sudo journalctl -k --since "@$started" --no-pager | grep 'apparmor="DENIED"' | grep -F "$profile" || true
}

started=$(date +%s)
if [ -n "$own_profile" ]; then
  # Proves that the profile is enforced and that this script would see a denial.
  docker run --rm --security-opt "apparmor=$profile" --entrypoint python "$image" -c '
try:
    open("/usr/smoke-probe", "w")
except PermissionError:
    raise SystemExit(0)
raise SystemExit(1)' && probe=blocked || probe=allowed
  check "AppArmor blocks a forbidden write" test "$probe" = blocked
  check "the kernel log shows it" grep -q smoke-probe <<<"$(denials)"
fi

docker volume create "$name" >/dev/null
docker run --rm -v "$name:/data" --user 0 --entrypoint python "$image" -c '
import json, os, sys
with open("/data/options.json", "w") as file:
    json.dump({"random_org_api_key": sys.argv[1], "password_manager_url": "https://vault.example"}, file)
os.chmod("/data/options.json", 0o600)' "$key"

docker run -d --init --name "$name" --network "$network" --ip "$address" \
  -v "$name:/data" "${security[@]}" "$image" >/dev/null
health=starting
for _ in $(seq 60); do
  health=$(docker inspect -f '{{.State.Health.Status}}' "$name")
  [ "$health" = starting ] || break
  [ "$(docker inspect -f '{{.State.Running}}' "$name")" = true ] || break
  sleep 1
done
check "container is healthy" test "$health" = healthy
if [ "$health" != healthy ]; then
  docker logs "$name"
  exit 1
fi

page=$(fetch "$ingress" /)
config=$(fetch "$ingress" /api/config)
lists=$(fetch "$ingress" /wordlists/index.json)
stranger=$(fetch 172.30.33.20 /)
check "ingress gets the page" grep -q '^200 ' <<<"$page"
check "the page is the app" grep -q 'id="root"' <<<"$page"
check "ingress gets the word lists" grep -q '^200 ' <<<"$lists"
check "every other address gets 403" grep -q '^403 ' <<<"$stranger"
check "the options are used" grep -q '"randomOrg":true.*vault\.example' <<<"$config"
check "the server version is $version" grep -qF "\"version\":\"$version\"" <<<"$config"

processes=$(docker top "$name" -eo pid,uid,args)
check "the server runs as uid 1000" grep -Eq '^ *[0-9]+ +1000 .*python' <<<"$processes"
check "no python process is root" test -z "$(grep -E '^ *[0-9]+ +0 .*python -m app' <<<"$processes" || true)"

if [ -n "$own_profile" ]; then
  check "the AppArmor profile is on" test "$(docker inspect -f '{{.AppArmorProfile}}' "$name")" = "$profile"
fi

before=$(date +%s)
docker stop -t 10 "$name" >/dev/null
check "stops on request, within 5 seconds" test $(($(date +%s) - before)) -le 5
check "was not killed" test "$(docker inspect -f '{{.State.ExitCode}}' "$name")" != 137

logs=$(docker logs "$name" 2>&1)
check "the API key is not shown" test -z "$(grep -F "$key" <<<"$page$config$logs" || true)"

if [ -n "$own_profile" ]; then
  denied=$(denials | grep -v smoke-probe || true)
  check "AppArmor denied nothing" test -z "$denied"
  [ -z "$denied" ] || echo "$denied"
fi

exit "$failed"
