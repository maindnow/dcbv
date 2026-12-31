#!/bin/sh
# Startet Desert Convoy auf diesem Rechner. Fehlt Node.js, lädt der Starter es einmalig von nodejs.org in den Ordner .node (nichts wird installiert).
cd "$(dirname "$0")" || exit 1
V=v26.15.1
ok() { command -v "$1" >/dev/null 2>&1 && [ "$("$1" -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)" -ge 18 ]; }
if ok node; then N=node
else
  case "$(uname -s)-$(uname -m)" in
    Darwin-arm64) A=darwin-arm64; H=61736b6519adcc3142aba5a7cffe0763cd750f96b58a27ea4c95f109d9fe6515 ;;
    Darwin-x86_64) A=darwin-x64; H=e03baed9ebdf74d98987bff133984d3546458ace517fe6669c6e995ff0c61a32 ;;
    Linux-x86_64) A=linux-x64; H=1866b4e5a0116e006cdffd40c32980429760613406df18fa5e8900efd0a662cd ;;
    Linux-aarch64) A=linux-arm64; H=445cbe20f8dd106dabd470c81bcb0f7758684dac81dc2b68dffcb8af6de927b5 ;;
    *) echo "Bitte Node.js von https://nodejs.org installieren und nochmals starten."; exit 1 ;;
  esac
  N=".node/node-$V-$A/bin/node"
  if [ ! -x "$N" ]; then
    echo "Einmalige Vorbereitung: Node.js wird geladen (rund 50 MB) ..."
    mkdir -p .node && curl -fL --progress-bar -o .node/node.tar.gz "https://nodejs.org/dist/$V/node-$V-$A.tar.gz" || { echo "Laden gescheitert. Ist der Rechner im Internet?"; exit 1; }
    if command -v sha256sum >/dev/null 2>&1; then S=$(sha256sum .node/node.tar.gz | cut -d' ' -f1); else S=$(shasum -a 256 .node/node.tar.gz | cut -d' ' -f1); fi
    [ "$S" = "$H" ] || { echo "Die geladene Datei ist beschädigt. Bitte nochmals starten."; rm -f .node/node.tar.gz; exit 1; }
    tar -xzf .node/node.tar.gz -C .node && rm -f .node/node.tar.gz
  fi
fi
exec "$N" server/server.mjs "$@"
