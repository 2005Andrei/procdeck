<script lang="ts">
    let {
        label,
        color,
        size = 34,
    }: { label: string; color: string; size?: number } = $props();
</script>

<div
    class="badge"
    style:--k={color}
    style:width="{size}px"
    style:height="{size}px"
    style:font-size="{Math.round(size / 3)}px"
    style:border-radius="{Math.round(size / 3.3)}px"
>
    {label}
</div>

<style>
    .badge {
        flex: none;
        display: grid;
        place-items: center;
        font-family: var(--mono);
        font-weight: 700;
        letter-spacing: -0.02em;
        color: var(--k);
        background: color-mix(in srgb, var(--k) 13%, transparent);
        border: 1px solid color-mix(in srgb, var(--k) 28%, transparent);
    }
</style>
