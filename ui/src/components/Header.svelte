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
        backdrop-filter: blur(12px);
        background: color-mix(in srgb, var(--panel) 86%, transparent);
        border-bottom: 1px solid var(--line);
    }
    .wrap {
        max-width: 1440px;
        margin: 0 auto;
        padding: 10px 24px;
        display: flex;
        align-items: center;
        gap: 18px;
    }
    .brand {
        display: flex;
        align-items: center;
        gap: 10px;
        font: 500 12px var(--mono);
        text-transform: uppercase;
        letter-spacing: 0.2em;
        color: var(--hi);
        white-space: nowrap;
    }
    .logo {
        width: 26px;
        height: 26px;
        border: 1px solid var(--line2);
        border-radius: var(--r);
        display: grid;
        place-items: center;
    }
    .logo div {
        width: 14px;
    }
    .logo i {
        display: block;
        height: 2px;
        background: var(--text);
        margin: 2px 0;
        opacity: 0.55;
    }
    .logo i:first-child {
        background: var(--accent);
        opacity: 1;
    }
    .host {
        font-size: 10.5px;
        letter-spacing: 0.14em;
        color: var(--faint);
        font-weight: 400;
        margin-left: 4px;
    }
    nav {
        display: flex;
        border: 1px solid var(--line2);
        border-radius: var(--r);
        height: 30px;
    }
    nav a {
        padding: 0 12px;
        color: var(--dim);
        font: 400 10.5px var(--mono);
        text-transform: uppercase;
        letter-spacing: 0.14em;
        display: flex;
        gap: 8px;
        align-items: center;
        border-bottom: 2px solid transparent;
        transition: 0.12s;
    }
    nav a + a {
        border-left: 1px solid var(--line);
    }
    nav a:hover {
        color: var(--hi);
        background: var(--panel2);
        border-bottom-color: var(--accent);
    }
    nav b {
        font-weight: 400;
        letter-spacing: 0.04em;
        color: var(--faint);
    }
    nav a:hover b {
        color: var(--accent);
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
        height: 30px;
        background: transparent;
        border: 1px solid var(--line2);
        border-radius: var(--r);
        color: var(--hi);
        font: 11.5px var(--mono);
        padding: 0 32px 0 30px;
        outline: none;
        transition: 0.15s;
    }
    input::placeholder {
        color: var(--faint);
        text-transform: uppercase;
        letter-spacing: 0.1em;
        font-size: 10.5px;
    }
    input:focus {
        border-color: var(--accent);
        width: 300px;
    }
    kbd {
        font: 10px var(--mono);
        color: var(--faint);
        border: 1px solid var(--line2);
        padding: 0 4px;
        position: absolute;
        right: 8px;
    }
    .seg {
        display: flex;
        border: 1px solid var(--line2);
        border-radius: var(--r);
        height: 30px;
    }
    .seg button {
        padding: 0 10px;
        font: 10.5px var(--mono);
        text-transform: uppercase;
        letter-spacing: 0.1em;
        color: var(--faint);
        border-bottom: 2px solid transparent;
        transition: 0.12s;
    }
    .seg button + button {
        border-left: 1px solid var(--line);
    }
    .seg button:hover {
        color: var(--hi);
    }
    .seg button.on {
        background: var(--panel2);
        color: var(--hi);
        border-bottom-color: var(--accent);
    }
    .live {
        display: flex;
        align-items: center;
        gap: 8px;
        font: 10.5px var(--mono);
        text-transform: uppercase;
        letter-spacing: 0.12em;
        color: var(--dim);
        white-space: nowrap;
    }
    .dot {
        width: 6px;
        height: 6px;
        background: var(--green);
        animation: blink 1.6s steps(2, jump-none) infinite;
    }
    .dot.off {
        background: var(--dim);
        animation: none;
    }
    .dot.err {
        background: var(--red);
        animation: none;
    }
    @keyframes blink {
        50% {
            opacity: 0.25;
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
