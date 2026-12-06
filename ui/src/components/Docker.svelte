<script lang="ts">
    import Bar from "./Bar.svelte";
    import Icon from "./Icon.svelte";
    import { store } from "../lib/store.svelte.ts";
    import { fmtB, fmtCpu } from "../lib/format.ts";
    import type { Container } from "../lib/api.ts";

    const D = $derived(store.snap?.docker);
    const running = $derived(
        D?.containers.filter((c) => c.state === "running") ?? [],
    );
    const shown = $derived(
        (D?.containers ?? [])
            .filter(
                (c) =>
                    (store.showStopped.value || c.state === "running") &&
                    store.match(
                        c.name,
                        c.image,
                        c.project,
                        c.ports.map((p) => p.port).join(" "),
                    ),
            )
            .sort(
                (a, b) =>
                    +(b.state === "running") - +(a.state === "running") ||
                    b.mem - a.mem,
            ),
    );
    const maxMem = $derived(Math.max(...shown.map((c) => c.mem), 1));
    const groups = $derived.by(() => {
        const m = new Map<string, Container[]>();
        for (const c of shown) {
            const k = c.project ?? "";
            if (!m.has(k)) m.set(k, []);
            m.get(k)!.push(c);
        }
        return [...m.entries()].sort(
            ([a], [b]) => +(a === "") - +(b === "") || a.localeCompare(b),
        );
    });
    let busy = $state<string[]>([]);

    async function act(id: string, action: string) {
        busy = [...busy, id];
        await store.act("/api/docker", { id, action }, `${action} ✓`);
        busy = busy.filter((x) => x !== id);
    }
    const stateColor = (s: string) =>
        s === "running"
            ? "var(--green)"
            : s === "paused"
              ? "var(--amber)"
              : "var(--line2)";
</script>

<section id="docker">
    <div class="sh">
        <h2><span class="ic">◫</span>Docker</h2>
        {#if D?.available}
            <span class="count">
                {running.length} running · {D.containers.length} total · {fmtB(
                    running.reduce((a, c) => a + c.mem, 0),
                )}
            </span>
        {/if}
        <div class="tools">
            <label class="chk">
                <input
                    type="checkbox"
                    checked={store.showStopped.value}
                    onchange={(e) =>
                        (store.showStopped.value = e.currentTarget.checked)}
                /> stopped
            </label>
        </div>
    </div>
    <div class="card tbl">
        {#if !D}
            <div class="empty">Loading…</div>
        {:else if !D.available}
            <div class="empty">{D.error ?? "Docker not available"}</div>
        {:else if !shown.length}
            <div class="empty">
                {D.containers.length
                    ? "No running containers."
                    : "No containers."}
            </div>
        {:else}
            <div class="row hd">
                <span>Container</span><span>Ports</span><span class="r">
                    CPU
                </span><span>Memory</span><span></span>
            </div>
            {#each groups as [project, cs] (project)}
                {#if groups.length > 1 || project}<div class="row grp">
                        {project ? "compose // " + project : "standalone"}
                    </div>{/if}
                {#each cs as c (c.id)}
                    {@const on = c.state === "running"}
                    {@const isBusy = busy.includes(c.id)}
                    <div class="row" class:stopped={!on}>
                        <div class="cname">
                            <span
                                class="sdot"
                                style:background={stateColor(c.state)}
                            ></span>
                            <div class="ell">
                                <div class="ell nm">{c.name}</div>
                                <div class="ell faint mono meta">
                                    {c.image} · {c.status}
                                </div>
                            </div>
                        </div>
                        <div class="ports">
                            {#each c.ports as p}
                                <a
                                    class="port sm"
                                    href="http://localhost:{p.port}"
                                    target="_blank"
                                    rel="noopener"
                                    title="→ {p.target}/{p.proto}"
                                >
                                    :{p.port}
                                </a>
                            {:else}<span class="faint">—</span>{/each}
                        </div>
                        <div class="r num">{on ? fmtCpu(c.cpu) : "—"}</div>
                        <div>
                            {#if on}<Bar
                                    value={c.mem}
                                    max={maxMem}
                                    color="var(--accent)"
                                    label={fmtB(c.mem)}
                                />{:else}<span class="faint">—</span>{/if}
                        </div>
                        <div class="acts">
                            {#if on}
                                <button
                                    class="btn"
                                    disabled={isBusy}
                                    onclick={() => act(c.id, "restart")}
                                    title="Restart"
                                >
                                    <Icon name="re" />
                                </button>
                                <button
                                    class="btn danger"
                                    disabled={isBusy}
                                    onclick={() => act(c.id, "stop")}
                                    title="Stop"
                                >
                                    <Icon name="stop" size={11} />
                                </button>
                            {:else}
                                <button
                                    class="btn"
                                    disabled={isBusy}
                                    onclick={() => act(c.id, "start")}
                                    title="Start"
                                >
                                    <Icon name="play" size={11} />
                                </button>
                            {/if}
                        </div>
                    </div>
                {/each}
            {/each}
        {/if}
    </div>
</section>

<style>
    .row {
        grid-template-columns:
            minmax(200px, 1.6fr) minmax(120px, 1fr) 70px minmax(150px, 1fr)
            110px;
    }
    .row.grp {
        display: block;
    }
    .stopped {
        opacity: 0.6;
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
    .meta {
        font-size: 10.5px;
        letter-spacing: 0.02em;
    }
    @media (max-width: 700px) {
        .row {
            grid-template-columns: 1fr 80px 100px;
        }
        .row > :nth-child(2),
        .row > :nth-child(4) {
            display: none;
        }
    }
</style>
