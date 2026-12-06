<script lang="ts">
    import { slide } from "svelte/transition";
    import Badge from "./Badge.svelte";
    import Bar from "./Bar.svelte";
    import Icon from "./Icon.svelte";
    import KillButton from "./KillButton.svelte";
    import { store } from "../lib/store.svelte.ts";
    import { fmtB, fmtCpu, hue, domain, typeColor } from "../lib/format.ts";
    import type { Browser } from "../lib/api.ts";

    let { b }: { b: Browser } = $props();
    const LIMIT = 14;
    let showAll = $state(false);

    const types = $derived(
        Object.entries(b.types).sort((x, y) => y[1].mem - x[1].mem),
    );
    const tabs = $derived(
        b.tabs.filter((t) => store.match(t.title, t.url, b.name)),
    );
    const shown = $derived(showAll || store.q ? tabs : tabs.slice(0, LIMIT));
    const hasHeap = $derived(b.tabsSource === "cdp");
    const maxHeap = $derived(Math.max(...tabs.map((t) => t.heap ?? 0), 1));
    const windows = $derived([...new Set(tabs.map((t) => t.window))]);
    const procKey = $derived("bwp" + b.pid);

    const tabAct = (id: string, action: "close" | "activate") =>
        store.act(
            "/api/tab",
            { port: b.cdp, id, action },
            action === "close" ? "Tab closed" : "Tab focused",
        );
    const initial = (d: string) =>
        (d.replace(/^[a-z-]+:\/\//, "")[0] ?? "?").toUpperCase();
</script>

<div class="card bw">
    <div class="bh">
        <Badge label={b.name.slice(0, 2)} color={hue(b.name)} size={44} />
        <div class="ell">
            <div class="bn">{b.name}</div>
            <div class="faint ell meta">
                pid {b.pid} · {b.dataDir ?? b.exe}
            </div>
        </div>
        <div class="kpis">
            <div class="kpi"><b>{fmtB(b.mem)}</b><span>mem · pss</span></div>
            <div class="kpi"><b>{fmtCpu(b.cpu)}</b><span>cpu</span></div>
            <div class="kpi"><b>{b.procs.length}</b><span>processes</span></div>
            <div class="kpi">
                <b>{b.tabs.length || "?"}</b><span>tabs</span>
            </div>
        </div>
    </div>

    <div class="stack">
        {#each types as [k, v] (k)}<i
                title="{k}: {fmtB(v.mem)}"
                style:flex={v.mem}
                style:background={typeColor(k)}
            ></i>{/each}
    </div>
    <div class="legend">
        {#each types as [k, v] (k)}
            <span>
                <i class="sw" style:background={typeColor(k)}></i>{k}{v.count >
                1
                    ? ` ×${v.count}`
                    : ""} <b>{fmtB(v.mem)}</b>
            </span>
        {/each}
        <button class="btn push" onclick={() => store.toggle(procKey)}>
            <span class="chev" class:open={store.isOpen(procKey)}>›</span> processes
        </button>
    </div>

    {#if store.isOpen(procKey)}
        <div class="list" transition:slide={{ duration: 180 }}>
            {#each b.procs as p (p.pid)}
                <div class="line proc">
                    <span class="mono faint">{p.pid}</span>
                    <span class="mono ptype" style:color={typeColor(p.type)}>
                        {p.type}
                    </span>
                    <span class="num r">{fmtCpu(p.cpu)}</span>
                    <span class="num r">{fmtB(p.mem)}</span>
                    <KillButton pid={p.pid} />
                </div>
            {/each}
        </div>
    {/if}

    {#if b.tabsNote}
        <div class="note">
            <span class="cap">note //</span> {b.tabsNote}
            {#if b.tabsSource !== "cdp" && b.name !== "Firefox"}Run <code>
                    procdeck tabs enable
                </code>, then restart the browser.{/if}
        </div>
    {/if}

    {#if tabs.length}
        <div class="list">
            {#each shown as t, i (t.id)}
                {#if windows.length > 1 && (i === 0 || shown[i - 1].window !== t.window)}
                    <div class="wsep">
                        window // 0{windows.indexOf(t.window) + 1}
                    </div>
                {/if}
                {@const d = domain(t.url)}
                <div class="line tab">
                    <div class="fav" style:background={hue(d)}>
                        {initial(d)}
                    </div>
                    <div class="ell t" title={t.title}>
                        {t.title}{#if t.active}<span
                                class="act"
                                title="Active tab in its window"
                            ></span>{/if}
                    </div>
                    <div class="ell u" title={t.url}>{d}</div>
                    <div>
                        {#if hasHeap}
                            {#if t.heap != null}<Bar
                                    value={t.heap}
                                    max={maxHeap}
                                    label={fmtB(t.heap)}
                                />{:else}<span class="faint mono sleep">
                                    zz sleeping
                                </span>{/if}
                        {/if}
                    </div>
                    <div class="acts">
                        {#if hasHeap}
                            <button
                                class="btn"
                                onclick={() => tabAct(t.id, "activate")}
                                title="Focus tab"
                            >
                                <Icon name="eye" />
                            </button>
                            <button
                                class="btn danger"
                                onclick={() => tabAct(t.id, "close")}
                                title="Close tab"
                            >
                                <Icon name="x" />
                            </button>
                        {/if}
                    </div>
                </div>
            {/each}
        </div>
        {#if tabs.length > LIMIT && !store.q}
            <button class="more" onclick={() => (showAll = !showAll)}>
                {showAll ? "Show fewer" : `Show all ${tabs.length} tabs`}
            </button>
        {/if}
    {/if}
</div>

<style>
    .bw {
        overflow: hidden;
        margin-bottom: 6px;
    }
    .bh {
        display: flex;
        gap: 14px;
        align-items: center;
        padding: 16px 16px 14px;
    }
    .bn {
        font-weight: 500;
        font-size: 17px;
        color: var(--hi);
        letter-spacing: -0.01em;
    }
    .meta {
        font: 10.5px var(--mono);
        text-transform: uppercase;
        letter-spacing: 0.1em;
        margin-top: 2px;
    }
    .kpis {
        display: flex;
        gap: 30px;
        margin-left: auto;
    }
    .kpi {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
    }
    .kpi b {
        font: 200 26px/1.1 var(--sans);
        letter-spacing: -0.02em;
        color: var(--hi);
        font-variant-numeric: tabular-nums;
    }
    .kpi span {
        font: 9.5px var(--mono);
        color: var(--faint);
        text-transform: uppercase;
        letter-spacing: 0.14em;
        white-space: nowrap;
    }
    .stack {
        display: flex;
        height: 6px;
        margin: 0 16px;
        gap: 3px;
    }
    .stack i {
        display: block;
        height: 100%;
        min-width: 3px;
        transition: flex 0.5s;
    }
    .legend {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px 18px;
        padding: 10px 16px 12px;
        font: 10.5px var(--mono);
        text-transform: uppercase;
        letter-spacing: 0.1em;
        color: var(--dim);
    }
    .legend > span {
        display: flex;
        align-items: center;
        gap: 6px;
    }
    .legend b {
        font-weight: 400;
        color: var(--hi);
        letter-spacing: 0.02em;
    }
    .sw {
        width: 6px;
        height: 6px;
        display: inline-block;
    }
    .push {
        margin-left: auto;
    }
    .note {
        margin: 0 16px 14px;
        padding: 8px 12px;
        border: 1px dashed var(--line2);
        color: var(--dim);
        font-size: 12px;
        display: flex;
        gap: 6px;
        align-items: center;
        flex-wrap: wrap;
    }
    .list {
        border-top: 1px solid var(--line);
    }
    .line {
        display: grid;
        gap: 12px;
        align-items: center;
        padding: 6px 16px;
        border-top: 1px solid var(--line);
    }
    .line:first-child {
        border-top: 0;
    }
    .line:hover {
        background: var(--hover);
    }
    .tab {
        grid-template-columns: 22px minmax(0, 1fr) minmax(0, 220px) 150px 64px;
    }
    .proc {
        grid-template-columns: 70px minmax(0, 1fr) 90px 160px 34px;
    }
    .fav {
        width: 18px;
        height: 18px;
        display: grid;
        place-items: center;
        font: 500 10px var(--mono);
        color: #12131b;
    }
    .t {
        color: var(--hi);
    }
    .u {
        font: 11px var(--mono);
        color: var(--faint);
    }
    .ptype {
        font-size: 11px;
        text-transform: uppercase;
        letter-spacing: 0.08em;
    }
    .act {
        width: 5px;
        height: 5px;
        background: var(--accent);
        display: inline-block;
        margin-left: 7px;
        vertical-align: middle;
    }
    .sleep {
        font-size: 10.5px;
        text-transform: uppercase;
        letter-spacing: 0.12em;
    }
    .wsep {
        padding: 6px 16px;
        font: 10px var(--mono);
        letter-spacing: 0.14em;
        text-transform: uppercase;
        color: var(--dim);
        background: color-mix(in srgb, var(--bg) 35%, var(--panel));
        border-top: 1px solid var(--line);
    }
    .wsep:first-child {
        border-top: 0;
    }
    @media (max-width: 700px) {
        .kpis {
            display: none;
        }
        .tab {
            grid-template-columns: 22px 1fr 64px;
        }
        .tab > :nth-child(3),
        .tab > :nth-child(4) {
            display: none;
        }
    }
</style>
