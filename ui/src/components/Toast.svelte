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
        border-left: 2px solid var(--accent);
        padding: 9px 16px;
        font: 11.5px var(--mono);
        letter-spacing: 0.04em;
        color: var(--hi);
        box-shadow: 0 20px 40px -14px rgba(0, 0, 0, 0.6);
        z-index: 50;
    }
    .toast::before {
        content: "// ";
        color: var(--faint);
    }
    .bad {
        border-left-color: var(--red);
        color: var(--red);
    }
</style>
