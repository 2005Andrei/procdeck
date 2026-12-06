<script lang="ts">
    // Ruler-style history: one hairline tick per sample, height = value.
    let {
        data,
        n = 90,
        h = 14,
    }: { data: number[]; n?: number; h?: number } = $props();
    const step = 4;
    const w = $derived(n * step);
    const off = $derived(n - data.length);
    const y = (v: number) => h - Math.max(1.5, Math.min(1, Math.max(0, v)) * h);
</script>

<svg
    viewBox="0 0 {w} {h + 2}"
    preserveAspectRatio="none"
    style:height="{h + 2}px"
    aria-hidden="true"
>
    {#each Array(n) as _, i}
        {@const v = data[i - off]}
        {@const last = i === n - 1 && v != null}
        <line
            x1={i * step + 0.5}
            x2={i * step + 0.5}
            y1={v == null ? h - (i % 10 === 0 ? 5 : 2) : y(v)}
            y2={h}
            class:ghost={v == null}
            class:last
        />
    {/each}
    <line class="base" x1="0" x2={w} y1={h + 1.5} y2={h + 1.5} />
</svg>

<style>
    svg {
        display: block;
        width: 100%;
    }
    line {
        stroke: var(--dim);
        stroke-width: 1;
        vector-effect: non-scaling-stroke;
    }
    .ghost {
        stroke: var(--faint);
        opacity: 0.6;
    }
    .last {
        stroke: var(--accent);
    }
    .base {
        stroke: var(--faint);
        opacity: 0.5;
    }
</style>
