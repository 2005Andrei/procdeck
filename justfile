port := env_var_or_default("PROCDECK_PORT", "7878")
dev_api_port := "7879"

default:
    @just --list

install:
    PROCDECK_PORT={{port}} ./install.sh

install-cli:
    PROCDECK_PORT={{port}} ./install.sh --no-service

uninstall:
    ./install.sh --uninstall

build:
    bun install --silent
    bun run build

dev:
    #!/usr/bin/env bash
    set -e
    bun install --silent
    trap 'kill 0' EXIT
    bun --smol --watch src/cli.ts serve --port {{dev_api_port}} &
    PROCDECK_API_PORT={{dev_api_port}} bun run dev

serve: build
    bun --smol src/cli.ts serve --port {{port}}

status:
    bun src/cli.ts status

check:
    bunx svelte-check --tsconfig ./ui/tsconfig.json --output human

footprint:
    @pid=$(systemctl --user show -p MainPID --value procdeck.service); \
      [ "$pid" != "0" ] && ps -o pid,rss,%cpu,etime,cmd -p $pid || echo "service not running"

helium-tabs:
    bun src/cli.ts tabs enable

helium-tabs-off:
    bun src/cli.ts tabs disable

logs:
    journalctl --user -u procdeck.service -f -n 50
