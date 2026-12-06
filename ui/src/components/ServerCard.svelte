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
        <Badge label={k[0]} color={k[1]} size={32} />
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
            <span><i>mem</i> <b>{fmtB(s.mem)}</b></span>
            <span><i>cpu</i> <b>{fmtCpu(s.cpu)}</b></span>
            <span>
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
        padding: 14px 16px 10px;
        display: flex;
        flex-direction: column;
        gap: 11px;
        transition: border-color 0.15s;
        min-width: 0;
    }
    .srv:hover {
        border-color: var(--line2);
    }
    .sys {
        opacity: 0.55;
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
        font-weight: 500;
        font-size: 15px;
        letter-spacing: -0.01em;
        color: var(--hi);
    }
    .path {
        font: 11px var(--mono);
        margin-top: 1px;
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
        gap: 16px;
        font: 10.5px var(--mono);
        text-transform: uppercase;
        letter-spacing: 0.1em;
        color: var(--faint);
        border-top: 1px dashed var(--line2);
        padding-top: 8px;
        margin-top: auto;
    }
    .foot i {
        font-style: normal;
    }
    .foot b {
        color: var(--hi);
        font-weight: 400;
        letter-spacing: 0.02em;
    }
</style>
