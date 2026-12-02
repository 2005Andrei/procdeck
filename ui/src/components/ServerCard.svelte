<script lang="ts">
    import Badge from "./Badge.svelte";
    import Icon from "./Icon.svelte";
    import KillButton from "./KillButton.svelte";
    import { store } from "../lib/store.svelte.ts";
    import { fmtB, fmtCpu, kind } from "../lib/format.ts";
    import type { Server } from "../lib/api.ts";

    let { s, dev }: { s: Server; dev: boolean } = $props();
    const k = $derived(kind(s.kind));
    const name = $derived(s.title || s.project || s.name);
    const sub = $derived(s.title && s.project ? s.project : s.kind);
    const lan = $derived(
        s.addrs.find((a) => !a.startsWith("127.") && a !== "::1"),
    );
    const urlFor = (p: number) => s.url.replace(/:\d+$/, ":" + p);

    async function copy() {
        await navigator.clipboard?.writeText(s.url).catch(() => {});
        store.notify("Copied " + s.url);
    }
</script>

<div class="card srv" class:sys={!dev}>
    <div class="top">
        <Badge label={k[0]} color={k[1]} />
        <div class="ttl">
            <div class="name ell" title={s.cmd}>{name}</div>
            <div class="path" title={s.cwd ?? s.cmd}>
                <bdi>{s.cwd ?? (s.pid ? s.cmd : "owned by another user")}</bdi>
            </div>
        </div>
        <span class="tag">{sub}</span>
    </div>
    <div class="ports">
        {#each s.ports as p}
            {#if s.pid}
                <a class="port" href={urlFor(p)} target="_blank" rel="noopener">
                    :{p}<Icon name="ext" size={12} />
                </a>
            {:else}
                <span class="port">:{p}</span>
            {/if}
        {/each}
        {#if s.exposed}
            <span
                class="tag warn"
                title="Bound to {s.addrs.join(
                    ', ',
                )}: reachable from your network"
            >
                LAN {lan}
            </span>
        {:else}
            <span class="tag" title={s.addrs.join(", ")}>local</span>
        {/if}
        {#if s.container}<span class="tag">container</span>{/if}
    </div>
    <div class="foot">
        {#if s.pid}
            <b>{fmtB(s.mem)}</b><span>{fmtCpu(s.cpu)}</span>
            <span class="faint">
                pid {s.pid}{s.children ? ` +${s.children}` : ""}
            </span>
            <div class="acts">
                <button class="btn" onclick={copy} title="Copy URL">
                    <Icon name="copy" />
                </button>
                <KillButton pid={s.pid} />
            </div>
        {:else}
            <span class="faint">
                process not visible (root or another user)
            </span>
        {/if}
    </div>
</div>

<style>
    .srv {
        flex: 1;
        padding: 14px 14px 12px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        transition: border-color 0.15s;
        min-width: 0;
    }
    .srv:hover {
        border-color: var(--line2);
    }
    .sys {
        opacity: 0.62;
    }
    .top {
        display: flex;
        gap: 11px;
        align-items: flex-start;
        min-width: 0;
    }
    .ttl {
        min-width: 0;
        flex: 1;
    }
    .name {
        font-weight: 600;
        font-size: 14px;
        letter-spacing: -0.01em;
    }
    .path {
        font: 12px var(--mono);
        color: var(--faint);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        direction: rtl;
        text-align: left;
    }
    .port :global(svg) {
        opacity: 0.5;
    }
    .foot {
        display: flex;
        align-items: center;
        gap: 14px;
        font: 12px var(--mono);
        color: var(--dim);
        border-top: 1px solid var(--line);
        padding-top: 10px;
        margin-top: auto;
    }
    .foot b {
        color: var(--text);
        font-weight: 600;
    }
</style>
