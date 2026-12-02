<script lang="ts">
    import { fly } from "svelte/transition";
    import { store } from "../lib/store.svelte.ts";

    $effect(() => {
        const t = store.toast;
        if (!t) return;
        const h = setTimeout(() => {
            if (store.toast?.id === t.id) store.toast = null;
        }, 2600);
        return () => clearTimeout(h);
    });
</script>

{#if store.toast}
    {#key store.toast.id}
        <div
            class="toast"
            class:bad={store.toast.bad}
            transition:fly={{ y: 16, duration: 220 }}
        >
            {store.toast.msg}
        </div>
    {/key}
{/if}

<style>
    .toast {
        position: fixed;
        bottom: 22px;
        left: 50%;
        translate: -50% 0;
        background: var(--panel2);
        border: 1px solid var(--line2);
        padding: 10px 16px;
        border-radius: 12px;
        box-shadow: 0 20px 40px -10px rgba(0, 0, 0, 0.5);
        font-size: 13px;
        z-index: 50;
    }
    .bad {
        border-color: color-mix(in srgb, var(--red) 50%, transparent);
    }
</style>
