<script lang="ts">
    import Sparkline from "./Sparkline.svelte";
    import { store } from "../lib/store.svelte.ts";
    import { fmtB } from "../lib/format.ts";

    const S = $derived(store.snap);
    const sys = $derived(S?.system);
    const top = $derived(
        S
            ? [
                  ...S.browsers.map((b) => ({ name: b.name, mem: b.mem })),
                  ...S.apps,
              ].sort((a, b) => b.mem - a.mem)[0]
            : null,
    );
    const pct = (a: number, b: number) => (b ? (a / b) * 100 : 0);
</script>

<div class="stats">
    {#if S && sys}
        <div class="card stat">
            <div class="lbl">
                Memory <span class="num">
                    {pct(sys.memUsed, sys.memTotal).toFixed(0)}%
                </span>
            </div>
            <div class="big">
                {fmtB(sys.memUsed)}<small>/ {fmtB(sys.memTotal)}</small>
            </div>
            <div class="sub">{fmtB(sys.memAvail)} available</div>
            <Sparkline data={store.hist.mem} color="#a78bfa" />
        </div>
        <div class="card stat">
            <div class="lbl">CPU <span class="num">{S.ncpu} cores</span></div>
            <div class="big">{sys.cpu.toFixed(1)}<small>%</small></div>
            <div class="sub num">
                load {sys.load.map((l) => l.toFixed(2)).join("  ")}
            </div>
            <Sparkline data={store.hist.cpu} color="#22d3ee" />
        </div>
        <div class="card stat">
            <div class="lbl">
                Swap <span class="num">
                    {sys.swapTotal
                        ? pct(sys.swapUsed, sys.swapTotal).toFixed(0) + "%"
                        : "off"}
                </span>
            </div>
            <div class="big">
                {fmtB(sys.swapUsed)}<small>/ {fmtB(sys.swapTotal)}</small>
            </div>
            <div class="sub">{sys.procs} processes</div>
            <Sparkline data={store.hist.swap} color="#f472b6" />
        </div>
        <div class="card stat">
            <div class="lbl">Heaviest app</div>
            <div class="big name">{top?.name ?? "–"}</div>
            <div class="sub num">
                {fmtB(top?.mem)} · {pct(top?.mem ?? 0, sys.memTotal).toFixed(
                    1,
                )}% of RAM
            </div>
            <div class="meter">
                <i style:width="{pct(top?.mem ?? 0, sys.memTotal)}%"></i>
            </div>
        </div>
    {:else}
        {#each Array(4) as _}<div class="skel"></div>{/each}
    {/if}
</div>

<style>
    .stats {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 14px;
        margin-bottom: 30px;
    }
    .stat {
        padding: 16px 18px 0;
        position: relative;
        overflow: hidden;
        min-height: 118px;
        display: flex;
        flex-direction: column;
    }
    .lbl {
        font-size: 11.5px;
        color: var(--dim);
        font-weight: 550;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        display: flex;
        justify-content: space-between;
    }
    .big {
        font: 600 26px/1.1 var(--mono);
        letter-spacing: -0.03em;
        margin-top: 8px;
    }
    .big small {
        font-size: 13px;
        color: var(--faint);
        font-weight: 500;
        margin-left: 4px;
        letter-spacing: 0;
    }
    .big.name {
        font-family: var(--sans);
        font-size: 22px;
        letter-spacing: -0.02em;
    }
    .sub {
        font-size: 12px;
        color: var(--faint);
        margin-top: 3px;
    }
    .meter {
        height: 4px;
        border-radius: 4px;
        background: var(--line);
        overflow: hidden;
        margin-top: 10px;
    }
    .meter i {
        display: block;
        height: 100%;
        border-radius: 4px;
        background: var(--grad);
        transition: width 0.5s;
    }
    .skel {
        height: 118px;
        border-radius: var(--r);
        background: linear-gradient(
            90deg,
            var(--panel),
            var(--panel2),
            var(--panel)
        );
        background-size: 200% 100%;
        animation: sh 1.4s infinite;
    }
    @keyframes sh {
        to {
            background-position: -200% 0;
        }
    }
    @media (max-width: 1100px) {
        .stats {
            grid-template-columns: repeat(2, 1fr);
        }
    }
</style>
