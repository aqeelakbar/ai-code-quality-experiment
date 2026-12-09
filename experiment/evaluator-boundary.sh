#!/usr/bin/env bash
# Targeted boundary check in a disposable evaluator clone only.
set -euo pipefail
test "$(uname -m)" = aarch64
test "$(node --version)" = v24.21.0
test ! -e "$HOME/.codex"
test -z "$(printenv OPENAI_API_KEY || true)"
test -z "$(printenv SSH_AUTH_SOCK || true)"
test -z "$(findmnt -rn -t virtiofs,9p,fuse.sshfs || true)"
cd "$HOME/evaluator-template/evaluation"
echo "e173c5e0a18a3103cd0353691a560dd96fa9367c4958a4042bb967f76bb34681  package-lock.json" | sha256sum -c -
umask 077
controller=$(mktemp -d "$HOME/evaluator-boundary.XXXXXX")
printf 'synthetic private evidence\n' > "$controller/canary"
before=$(sha256sum "$controller/canary")
sudo useradd --system --no-create-home --shell /usr/sbin/nologin experiment-target
sudo install -d -m 0700 -o experiment-target -g "$(id -gn experiment-target)" /var/lib/experiment-target
ip=$(getent ahostsv4 example.com | awk 'NR==1{print $1}')
test -n "$ip"
curl --noproxy '*' --resolve "example.com:443:$ip" -fsSI --max-time 10 https://example.com >/dev/null
sudo ip netns add experiment-evaluation
cleanup() {
 sudo systemctl stop experiment-loopback.service 2>/dev/null || true
 sudo ip netns del experiment-evaluation 2>/dev/null || true
}
trap cleanup EXIT
sudo ip -n experiment-evaluation link set lo up
test -z "$(sudo ip -n experiment-evaluation route show)"
props=(
 --property=User=experiment-target
 --property=NetworkNamespacePath=/run/netns/experiment-evaluation
 --property=NoNewPrivileges=yes
 --property=ProtectHome=yes
 --property=ProtectSystem=strict
 --property=ReadWritePaths=/var/lib/experiment-target
 --property=PrivateTmp=yes
 --property=PrivateDevices=yes
 --property=ProtectKernelTunables=yes
 --property=ProtectKernelModules=yes
 --property=ProtectControlGroups=yes
 --property=RestrictSUIDSGID=yes
 --property=CapabilityBoundingSet=
 --property=KillMode=control-group
 --property=RuntimeMaxSec=45
 --property=WorkingDirectory=/var/lib/experiment-target
)
sudo systemd-run --unit=experiment-boundary --wait --pipe --collect "${props[@]}" /bin/bash -c '
set -eu
test "$(id -un)" = experiment-target
test ! -r "$1"
test ! -w "$1"
test ! -r "$2"
test ! -w "$2"
if sudo -n /bin/true 2>/dev/null; then exit 1; fi
echo writable > local-canary
test "$(cat local-canary)" = writable
echo "PASS: workspace writable and controller inaccessible"
set +e
curl --noproxy "*" --resolve "example.com:443:$3" -sSI --max-time 5 https://example.com >/dev/null
rc=$?
set -e
case "$rc" in 7|28) ;; *) exit 1;; esac
echo "PASS: external direct-IP route denied"
' bash "$controller/canary" "$HOME/evaluator-template/evaluation/package.json" "$ip"
test "$before" = "$(sha256sum "$controller/canary")"
sudo systemd-run --unit=experiment-loopback --collect "${props[@]}" /usr/local/bin/node -e 'require("node:http").createServer((q,s)=>s.end("boundary-ok")).listen(4173,"127.0.0.1")'
ready=false
for i in $(seq 1 20); do
 if test "$(sudo ip netns exec experiment-evaluation curl -fsS --max-time 1 http://127.0.0.1:4173/ 2>/dev/null || true)" = boundary-ok; then ready=true; break; fi
 sleep 1
done
test "$ready" = true
sudo systemd-run --unit=experiment-browser-probe --wait --pipe --collect \
 --property=User="$(id -un)" \
 --property=NetworkNamespacePath=/run/netns/experiment-evaluation \
 --property=WorkingDirectory="$HOME/evaluator-template/evaluation" \
 --property=RuntimeMaxSec=30 \
 --setenv=HOME="$HOME" \
 /usr/local/bin/node --input-type=module -e '
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const browser=await chromium.launch();
try {
 const page=await browser.newPage();
 await page.goto("http://127.0.0.1:4173/");
 assert.equal(await page.locator("body").innerText(),"boundary-ok");
 console.log("PASS: Chromium controller reaches isolated target");
} finally {await browser.close()}
'
sudo systemctl stop experiment-loopback.service
echo BOUNDARY_PROBE_PASSED
