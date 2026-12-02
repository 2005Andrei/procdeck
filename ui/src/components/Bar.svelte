<script lang="ts">
    let {
        value,
        max,
        color = "var(--violet)",
        label,
    }: { value: number; max: number; color?: string; label: string } = $props();
    const pct = $derived(
        max ? Math.max(1.5, Math.min(100, (value / max) * 100)) : 0,
    );
</script>

<div class="bar">
    <div class="track">
        <i style:width="{pct}%" style:background={color}></i>
    </div>
    <span class="v">{label}</span>
</div>

<style>
    .bar {
        display: flex;
        align-items: center;
        gap: 10px;
    }
    .track {
        flex: 1;
        height: 5px;
        border-radius: 5px;
        background: var(--line);
        overflow: hidden;
        min-width: 40px;
    }
    i {
        display: block;
        height: 100%;
        border-radius: 5px;
        transition: width 0.4s;
    }
    .v {
        font: 12px var(--mono);
        min-width: 64px;
        text-align: right;
    }
</style>
