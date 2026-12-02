<script lang="ts">
    import { flip } from "svelte/animate";
    import { fade } from "svelte/transition";
    import ServerCard from "./ServerCard.svelte";
    import { store } from "../lib/store.svelte.ts";
    import { DEV } from "../lib/format.ts";
    import type { Server } from "../lib/api.ts";

    const isDev = (s: Server) =>
        !!s.pid &&
        (DEV.has(s.kind) ||
            (!!s.cwd?.startsWith("~/") &&
                !["claude", "matlab", "vscode"].includes(s.kind)));
    const all = $derived(
        (store.snap?.servers ?? []).filter((s) =>
            store.match(
                s.ports.join(" "),
                s.name,
                s.kind,
                s.project,
                s.cwd,
                s.title,
                s.cmd,
            ),
        ),
    );
    const list = $derived(
        all
            .filter((s) => store.showSys.value || isDev(s))
            .sort((a, b) => +isDev(b) - +isDev(a) || a.port - b.port),
    );
</script>

<section id="servers">
    <div class="sh">
        <h2><span class="ic">⌁</span>Listening servers</h2>
        <span class="count">
            {list.length} shown · {store.snap?.servers.length ?? 0} total
        </span>
        <div class="tools">
            <label class="chk">
                <input
                    type="checkbox"
                    checked={store.showSys.value}
                    onchange={(e) =>
                        (store.showSys.value = e.currentTarget.checked)}
                /> system &amp; tools
            </label>
        </div>
    </div>
    {#if !store.snap}
        <div class="card empty">Loading…</div>
    {:else if !list.length}
        <div class="card empty">
            {#if all.length}No dev servers right now. {all.length} system/tool ports
                are hidden: tick <b>system &amp; tools</b> to see them.{:else}Nothing
                is listening.{/if}
        </div>
    {:else}
        <div class="grid">
            {#each list as s (s.pid ? "p" + s.pid : "port" + s.port)}
                <div
                    animate:flip={{ duration: 250 }}
                    in:fade={{ duration: 150 }}
                >
                    <ServerCard {s} dev={isDev(s)} />
                </div>
            {/each}
        </div>
    {/if}
</section>

<style>
    .grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
        gap: 12px;
    }
    .grid > div {
        display: flex;
    }
</style>
