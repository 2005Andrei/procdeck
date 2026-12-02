<script lang="ts">
    import Icon from "./Icon.svelte";
    import { store } from "../lib/store.svelte.ts";
    import { fmtB, fmtUp, DEV } from "../lib/format.ts";

    let input: HTMLInputElement;
    const S = $derived(store.snap);
    const counts = $derived(
        S
            ? {
                  servers: S.servers.filter((s) => s.pid && DEV.has(s.kind))
                      .length,
                  docker: S.docker.available
                      ? S.docker.containers.filter((c) => c.state === "running")
                            .length
                      : "–",
                  browser:
                      S.browsers.reduce((a, b) => a + b.tabs.length, 0) ||
                      S.browsers.length,
                  procs: S.system.procs,
              }
            : null,
    );
    const rates = [
        [1000, "1s"],
        [2000, "2s"],
        [5000, "5s"],
        [0, "❚❚"],
    ] as const;

    function onkey(e: KeyboardEvent) {
        if (e.key === "/" && document.activeElement !== input) {
            e.preventDefault();
            input.focus();
            input.select();
        }
        if (e.key === "Escape") {
            store.query = "";
            input.blur();
        }
    }
</script>

<svelte:window onkeydown={onkey} />

<header>
    <div class="wrap">
        <div class="brand">
            <div class="logo">
                <div>
                    <i style:width="14px"></i><i style:width="9px"></i><i
                        style:width="11px"
                    ></i>
                </div>
            </div>
            procdeck
            {#if S}<span class="host">
                    {S.host} · up {fmtUp(S.system.uptime)}
                </span>{/if}
        </div>
        <nav>
            {#each [["servers", "Servers"], ["docker", "Docker"], ["browser", "Browser"], ["procs", "Processes"]] as [id, label]}
                <a href="#{id}">
                    {label} <b>{counts?.[id as keyof typeof counts] ?? "–"}</b>
                </a>
            {/each}
        </nav>
        <div class="spacer"></div>
        <label class="search">
            <Icon name="search" size={14} />
            <input
                bind:this={input}
                bind:value={store.query}
                placeholder="Filter ports, names, tabs…"
                autocomplete="off"
                spellcheck="false"
            />
            <kbd>/</kbd>
        </label>
        <div class="seg">
            {#each rates as [ms, label]}
                <button
                    class:on={store.rate.value === ms}
                    onclick={() => store.setRate(ms)}
                    title={ms ? `Refresh every ${label}` : "Pause"}
                >
                    {label}
                </button>
            {/each}
        </div>
        <div class="live" title="Memory used by procdeck's server process">
            <span
                class="dot"
                class:off={!store.rate.value}
                class:err={store.error}
            ></span>
            {store.error ? "offline" : S ? `procdeck ${fmtB(S.self.rss)}` : "…"}
        </div>
    </div>
</header>

<style>
    header {
        position: sticky;
        top: 0;
        z-index: 20;
        backdrop-filter: blur(14px) saturate(1.4);
        background: color-mix(in srgb, var(--bg) 78%, transparent);
        border-bottom: 1px solid var(--line);
    }
    .wrap {
        max-width: 1440px;
        margin: 0 auto;
        padding: 12px 24px;
        display: flex;
        align-items: center;
        gap: 18px;
    }
    .brand {
        display: flex;
        align-items: center;
        gap: 10px;
        font-weight: 650;
        letter-spacing: -0.02em;
        font-size: 15px;
        white-space: nowrap;
    }
    .logo {
        width: 26px;
        height: 26px;
        border-radius: 8px;
        background: var(--panel2);
        border: 1px solid var(--line2);
        display: grid;
        place-items: center;
    }
    .logo div {
        width: 14px;
    }
    .logo i {
        display: block;
        height: 2.5px;
        border-radius: 2px;
        background: var(--grad);
        margin: 1.5px 0;
    }
    .host {
        font-size: 12px;
        color: var(--faint);
        font-weight: 500;
        margin-left: 2px;
    }
    nav {
        display: flex;
        gap: 2px;
        background: var(--panel);
        border: 1px solid var(--line);
        border-radius: 10px;
        padding: 3px;
    }
    nav a {
        padding: 5px 11px;
        border-radius: 7px;
        color: var(--dim);
        font-weight: 520;
        font-size: 12.5px;
        display: flex;
        gap: 7px;
        align-items: center;
        transition: 0.15s;
    }
    nav a:hover {
        color: var(--text);
        background: var(--hover);
    }
    nav b {
        font: 500 11px var(--mono);
        color: var(--faint);
    }
    .spacer {
        flex: 1;
    }
    .search {
        position: relative;
        display: flex;
        align-items: center;
        color: var(--faint);
    }
    .search :global(svg) {
        position: absolute;
        left: 10px;
    }
    input {
        width: 240px;
        background: var(--panel);
        border: 1px solid var(--line);
        border-radius: 10px;
        color: var(--text);
        font: inherit;
        padding: 7px 34px 7px 32px;
        outline: none;
        transition: 0.15s;
    }
    input:focus {
        border-color: color-mix(in srgb, var(--violet) 55%, transparent);
        box-shadow: 0 0 0 3px color-mix(in srgb, var(--violet) 15%, transparent);
        width: 300px;
    }
    kbd {
        font: 500 10.5px var(--mono);
        color: var(--faint);
        border: 1px solid var(--line2);
        border-bottom-width: 2px;
        border-radius: 5px;
        padding: 0 5px;
        position: absolute;
        right: 9px;
    }
    .seg {
        display: flex;
        background: var(--panel);
        border: 1px solid var(--line);
        border-radius: 10px;
        padding: 3px;
    }
    .seg button {
        padding: 4px 8px;
        border-radius: 7px;
        font: 500 11.5px var(--mono);
        color: var(--faint);
    }
    .seg button.on {
        background: var(--hover);
        color: var(--text);
        box-shadow: 0 0 0 1px var(--line2) inset;
    }
    .live {
        display: flex;
        align-items: center;
        gap: 7px;
        font: 500 11.5px var(--mono);
        color: var(--dim);
        white-space: nowrap;
    }
    .dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: var(--green);
        animation: pulse 2s infinite;
    }
    .dot.off {
        background: var(--faint);
        animation: none;
    }
    .dot.err {
        background: var(--red);
        animation: none;
    }
    @keyframes pulse {
        0% {
            box-shadow: 0 0 0 0
                color-mix(in srgb, var(--green) 60%, transparent);
        }
        70%,
        100% {
            box-shadow: 0 0 0 6px transparent;
        }
    }
    @media (max-width: 1100px) {
        nav {
            display: none;
        }
    }
    @media (max-width: 700px) {
        .wrap {
            flex-wrap: wrap;
        }
        .search {
            flex: 1;
        }
        input,
        input:focus {
            width: 100%;
        }
    }
</style>
