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
    style:font-size="{Math.max(9, Math.round(size / 3.2))}px"
>
    {label}
</div>

<style>
    .badge {
        flex: none;
        display: grid;
        place-items: center;
        border-radius: var(--r);
        font-family: var(--mono);
        font-weight: 500;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: color-mix(in oklab, var(--k) 75%, var(--hi));
        background: color-mix(in srgb, var(--k) 7%, transparent);
        border: 1px solid color-mix(in srgb, var(--k) 32%, transparent);
    }
</style>
