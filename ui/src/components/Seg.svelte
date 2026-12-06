<script lang="ts">
    // Segmented meter: n tiny blocks, filled ones bright.
    let { pct, n = 8 }: { pct: number; n?: number } = $props();
    const on = $derived(Math.round((Math.max(0, Math.min(100, pct)) / 100) * n));
</script>

<span class="seg" aria-hidden="true">
    {#each Array(n) as _, i}<i class:on={i < on}></i>{/each}
</span>

<style>
    .seg {
        display: inline-flex;
        gap: 2px;
        align-items: center;
        vertical-align: middle;
    }
    i {
        width: 3px;
        height: 3px;
        background: var(--faint);
    }
    .on {
        background: var(--hi);
    }
</style>
