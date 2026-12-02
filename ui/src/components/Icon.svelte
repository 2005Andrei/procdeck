<script lang="ts">
    let {
        name,
        size = 13,
    }: {
        name: "ext" | "copy" | "x" | "stop" | "play" | "re" | "eye" | "search";
        size?: number;
    } = $props();
</script>

<svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2.2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
>
    {#if name === "ext"}<path d="M7 17 17 7M8 7h9v9" />
    {:else if name === "copy"}<rect
            x="9"
            y="9"
            width="11"
            height="11"
            rx="2.5"
        /><path d="M5 15V6a2 2 0 0 1 2-2h8" />
    {:else if name === "x"}<path d="M6 6l12 12M18 6 6 18" />
    {:else if name === "stop"}<rect
            x="5"
            y="5"
            width="14"
            height="14"
            rx="3"
            fill="currentColor"
            stroke="none"
        />
    {:else if name === "play"}<path
            d="M7 4.5v15l13-7.5z"
            fill="currentColor"
            stroke="none"
        />
    {:else if name === "re"}<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />
    {:else if name === "eye"}<path
            d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"
        /><circle cx="12" cy="12" r="3" />
    {:else if name === "search"}<circle cx="11" cy="11" r="7" /><path
            d="m20 20-3.5-3.5"
        />
    {/if}
</svg>
