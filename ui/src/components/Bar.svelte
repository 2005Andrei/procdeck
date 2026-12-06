<script lang="ts">
    let {
        value,
        max,
        color = "var(--accent)",
        label,
    }: { value: number; max: number; color?: string; label: string } = $props();
    const pct = $derived(
        max ? Math.max(1.5, Math.min(100, (value / max) * 100)) : 0,
    );
</script>

<div class="bar">
    <div class="track">
        <i style:width="{pct}%" style:background={color}></i>
        <span class="rest"></span>
    </div>
    <span class="v">{label}</span>
</div>

<style>
    .bar {
        display: flex;
        align-items: center;
        gap: 12px;
    }
    .track {
        flex: 1;
        height: 7px;
        display: flex;
        gap: 3px;
        min-width: 40px;
    }
    i {
        display: block;
        height: 100%;
        flex: none;
        transition: width 0.4s;
    }
    .rest {
        flex: 1;
        background: radial-gradient(
                circle at 1px 1px,
                var(--faint) 0.75px,
                transparent 1px
            )
            0 0 / 3px 3.5px;
        opacity: 0.8;
    }
    .v {
        font: 11.5px var(--mono);
        min-width: 62px;
        text-align: right;
        color: var(--hi);
    }
</style>
