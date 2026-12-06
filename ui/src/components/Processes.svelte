<script lang="ts">
    import { slide } from "svelte/transition";
    import Badge from "./Badge.svelte";
    import Bar from "./Bar.svelte";
    import KillButton from "./KillButton.svelte";
    import { store } from "../lib/store.svelte.ts";
    import { fmtB, fmtCpu, kind } from "../lib/format.ts";

    const LIMIT = 30;
    let showAll = $state(false);
    const S = $derived(store.snap);

    const apps = $derived.by(() => {
        if (!S) return [];
        let a = S.apps;
        if (store.mineOnly.value)
            a = a
                .map((g) => {
                    const procs = g.procs.filter((p) => p.user);
                    return {
                        ...g,
                        procs,
                        count: procs.length,
                        mem: procs.reduce((x, p) => x + p.mem, 0),
                        cpu: procs.reduce((x, p) => x + p.cpu, 0),
                    };
                })
                .filter((g) => g.procs.length);
        a = a.filter((g) =>
            store.match(g.name, ...g.procs.map((p) => p.cmd + " " + p.pid)),
        );
        const s = store.sort.value;
        return [...a].sort((x, y) =>
            s === "name"
                ? x.name.localeCompare(y.name)
                : s === "cpu"
                  ? y.cpu - x.cpu
                  : s === "count"
                    ? y.count - x.count
                    : y.mem - x.mem,
        );
    });
    const maxMem = $derived(Math.max(...apps.map((a) => a.mem), 1));
    const shown = $derived(showAll || store.q ? apps : apps.slice(0, LIMIT));
    const cols = [
        ["name", "Application"],
        ["count", "Procs"],
        ["cpu", "CPU"],
        ["mem", "Memory"],
    ] as const;
    // While filtering, auto-expand groups that only match through a child command line.
    const expanded = (name: string, procs: { cmd: string; pid: number }[]) =>
        store.isOpen("app:" + name) ||
        (!!store.q &&
            !store.match(name) &&
            procs.some((p) => store.match(p.cmd, p.pid)));
</script>

<section id="procs">
    <div class="sh">
        <h2><span class="ic">≡</span>Everything else</h2>
        <span class="count">
            {apps.length} apps · {apps.reduce((a, x) => a + x.count, 0)} processes
        </span>
        <div class="tools">
            <label class="chk">
                <input
                    type="checkbox"
                    checked={store.mineOnly.value}
                    onchange={(e) =>
                        (store.mineOnly.value = e.currentTarget.checked)}
                /> only mine
            </label>
        </div>
    </div>
    <div class="card tbl">
        <div class="row hd">
            {#each cols as [k, label]}
                <span class:r={k === "count" || k === "cpu"}>
                    <button
                        class:on={store.sort.value === k}
                        onclick={() => (store.sort.value = k)}
                    >
                        {label}{store.sort.value === k ? " ▾" : ""}
                    </button>
                </span>
            {/each}
            <span></span>
        </div>
        {#each shown as a (a.name)}
            {@const open = expanded(a.name, a.procs)}
            {@const k = kind(a.name.toLowerCase())}
            <div
                class="row click"
                role="button"
                tabindex="0"
                onclick={() => store.toggle("app:" + a.name)}
                onkeydown={(e) =>
                    e.key === "Enter" && store.toggle("app:" + a.name)}
            >
                <div class="cname">
                    <span class="chev" class:open>›</span>
                    <Badge label={k[0]} color={k[1]} size={24} />
                    <span class="ell nm">{a.name}</span>
                </div>
                <span class="r num dim">{a.count}</span>
                <span class="r num">{fmtCpu(a.cpu)}</span>
                <Bar
                    value={a.mem}
                    max={maxMem}
                    color={S && a.mem / S.system.memTotal > 0.1
                        ? "var(--pink)"
                        : "var(--accent)"}
                    label={fmtB(a.mem)}
                />
                <span>
                    {#if a.count === 1 && a.procs[0].user}<KillButton
                            pid={a.procs[0].pid}
                        />{/if}
                </span>
            </div>
            {#if open}
                <div transition:slide={{ duration: 160 }}>
                    {#each a.procs.filter((p) => !store.q || store.match(a.name) || store.match(p.cmd, p.pid)) as p (p.pid)}
                        <div class="row sub">
                            <span class="mono faint">{p.pid}</span>
                            <span class="ell mono dim" title={p.cmd}>
                                {#if p.container}<span class="tag ctag">
                                        container
                                    </span>{/if}{p.cmd}
                            </span>
                            <span class="r num">{fmtCpu(p.cpu)}</span>
                            <span class="r num">{fmtB(p.mem)}</span>
                            <span>
                                {#if p.user}<KillButton pid={p.pid} />{/if}
                            </span>
                        </div>
                    {/each}
                </div>
            {/if}
        {/each}
        {#if apps.length > LIMIT && !store.q}
            <button class="more" onclick={() => (showAll = !showAll)}>
                {showAll ? "Show fewer" : `Show all ${apps.length} apps`}
            </button>
        {/if}
    </div>
</section>

<style>
    .row {
        grid-template-columns:
            minmax(160px, 1.3fr) 60px 80px minmax(200px, 1.4fr)
            34px;
    }
    .row.sub {
        grid-template-columns: 70px minmax(200px, 1fr) 70px 90px 34px;
    }
    .row.hd .r button {
        justify-self: end;
    }
    .row.hd > span.r {
        display: flex;
        justify-content: flex-end;
    }
    .cname {
        display: flex;
        gap: 10px;
        align-items: center;
        min-width: 0;
    }
    .nm {
        font-weight: 500;
        color: var(--hi);
    }
    .ctag {
        margin-right: 6px;
    }
</style>
