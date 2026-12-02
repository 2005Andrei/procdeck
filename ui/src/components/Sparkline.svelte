<script lang="ts">
    let {
        data,
        color,
        n = 90,
    }: { data: number[]; color: string; n?: number } = $props();
    const w = 300,
        h = 46;
    const id = `sp${Math.random().toString(36).slice(2, 8)}`;
    const pts = $derived.by(() => {
        const dx = w / (n - 1),
            off = (n - data.length) * dx;
        return data
            .map(
                (v, i) =>
                    `${(off + i * dx).toFixed(1)},${(h - 4 - Math.min(1, Math.max(0, v)) * (h - 10)).toFixed(1)}`,
            )
            .join(" ");
    });
    const start = $derived(((n - data.length) * w) / (n - 1));
</script>

{#if data.length > 1}
    <svg viewBox="0 0 {w} {h}" preserveAspectRatio="none" aria-hidden="true">
        <defs>
            <linearGradient {id} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color={color} stop-opacity=".28" />
                <stop offset="1" stop-color={color} stop-opacity="0" />
            </linearGradient>
        </defs>
        <polygon points="{start},{h} {pts} {w},{h}" fill="url(#{id})" />
        <polyline
            points={pts}
            fill="none"
            stroke={color}
            stroke-width="1.6"
            vector-effect="non-scaling-stroke"
            stroke-linejoin="round"
        />
    </svg>
{/if}

<style>
    svg {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        width: 100%;
        height: 46px;
    }
</style>
