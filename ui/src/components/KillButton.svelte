<script lang="ts">
    import Icon from "./Icon.svelte";
    import { store } from "../lib/store.svelte.ts";

    let { pid }: { pid: number } = $props();
    let armed = $state(false);
    let t: ReturnType<typeof setTimeout>;

    function click(e: MouseEvent) {
        e.stopPropagation();
        if (armed) {
            armed = false;
            clearTimeout(t);
            store.kill(pid, e.shiftKey);
        } else {
            armed = true;
            t = setTimeout(() => (armed = false), 3000);
        }
    }
    $effect(() => () => clearTimeout(t));
</script>

<button
    class="btn danger"
    class:armed
    onclick={click}
    title="Kill {pid} (shift-click for SIGKILL)"
>
    {#if armed}kill?{:else}<Icon name="x" />{/if}
</button>

<style>
    .armed,
    .armed:hover {
        color: var(--on-accent);
        background: var(--red);
        border-color: var(--red);
        font-weight: 500;
    }
</style>
