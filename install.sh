#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

PREFIX="${PREFIX:-$HOME/.local}"
APP="$PREFIX/share/procdeck"
BIN="$PREFIX/bin"
UNIT_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
PORT="${PROCDECK_PORT:-7878}"
SERVICE=1

for a in "$@"; do
  case "$a" in
    --no-service) SERVICE=0 ;;
    --uninstall)
      systemctl --user disable --now procdeck.service 2>/dev/null || true
      rm -f "$UNIT_DIR/procdeck.service" "$BIN/procdeck"
      rm -rf "$APP"
      systemctl --user daemon-reload 2>/dev/null || true
      echo "✓ procdeck removed"; exit 0 ;;
    *) echo "unknown option: $a" >&2; exit 2 ;;
  esac
done

[[ "$(uname -s)" == Linux ]] || { echo "procdeck reads /proc and only supports Linux" >&2; exit 1; }
BUN="$(command -v bun || true)"
[[ -z "$BUN" && -x "$HOME/.bun/bin/bun" ]] && BUN="$HOME/.bun/bin/bun"
[[ -n "$BUN" ]] || { echo "bun is required: https://bun.sh (curl -fsSL https://bun.sh/install | bash)" >&2; exit 1; }

if [[ ! -f dist/index.html ]] || [[ -n "$(find ui package.json -newer dist/index.html -type f -not -path '*/node_modules/*' | head -1)" ]]; then
  echo "→ building UI (svelte + vite)"
  "$BUN" install --silent
  "$BUN" run --silent build >/dev/null
fi

echo "→ installing to $APP"
rm -rf "$APP"
mkdir -p "$APP" "$BIN"
cp -r src dist package.json "$APP/"

cat > "$BIN/procdeck" <<LAUNCH
#!/bin/sh
PROCDECK_PORT="\${PROCDECK_PORT:-$PORT}" exec "$BUN" --smol "$APP/src/cli.ts" "\$@"
LAUNCH
chmod +x "$BIN/procdeck"
echo "✓ launcher: $BIN/procdeck"
case ":$PATH:" in *":$BIN:"*) ;; *) echo "  ! $BIN is not on your PATH" ;; esac

if [[ $SERVICE == 1 ]] && command -v systemctl >/dev/null; then
  mkdir -p "$UNIT_DIR"
  sed -e "s|@BUN@|$BUN|" -e "s|@APP@|$APP|" -e "s|@PORT@|$PORT|" procdeck.service > "$UNIT_DIR/procdeck.service"
  systemctl --user daemon-reload
  systemctl --user enable --now procdeck.service >/dev/null 2>&1
  systemctl --user restart procdeck.service
  echo "✓ service: procdeck.service (systemctl --user status procdeck)"
  for _ in $(seq 1 30); do curl -fs "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1 && break; sleep 0.1; done
  echo "✓ dashboard: http://localhost:$PORT"
else
  echo "  service skipped: run 'procdeck serve' to start the dashboard"
fi
