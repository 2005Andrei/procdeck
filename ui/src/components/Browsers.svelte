<script lang="ts">
    import BrowserCard from "./BrowserCard.svelte";
    import { store } from "../lib/store.svelte.ts";
    import { fmtB } from "../lib/format.ts";

    const list = $derived(store.snap?.browsers ?? []);
</script>

<section id="browser">
    <div class="sh">
        <h2><span class="ic">◎</span>Browsers</h2>
        {#if list.length}<span class="count">
                {list.length} running · {fmtB(
                    list.reduce((a, b) => a + b.mem, 0),
                )}
            </span>{/if}
    </div>
    {#if !store.snap}
        <div class="card empty">Loading…</div>
    {:else if !list.length}
        <div class="card empty">
            No Chromium/Firefox-family browser running.
        </div>
    {:else}
        {#each list as b (b.pid)}<BrowserCard {b} />{/each}
    {/if}
</section>
