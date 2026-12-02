<script lang="ts">
    import Header from "./components/Header.svelte";
    import Stats from "./components/Stats.svelte";
    import Servers from "./components/Servers.svelte";
    import Docker from "./components/Docker.svelte";
    import Browsers from "./components/Browsers.svelte";
    import Processes from "./components/Processes.svelte";
    import Toast from "./components/Toast.svelte";
    import { store } from "./lib/store.svelte.ts";

    $effect(() => {
        store.tick();
        const onVis = () => {
            if (!document.hidden) store.tick();
        };
        document.addEventListener("visibilitychange", onVis);
        return () => document.removeEventListener("visibilitychange", onVis);
    });
</script>

<Header />
<main>
    <Stats />
    <Servers />
    <Docker />
    <Browsers />
    <Processes />
</main>
<Toast />

<style>
    main {
        max-width: 1440px;
        margin: 0 auto;
        padding: 22px 24px 80px;
    }
</style>
