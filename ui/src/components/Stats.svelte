<script lang="ts">
    import Ticks from "./Ticks.svelte";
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
            <div class="spark"><Ticks data={store.hist.mem} h={18} /></div>
        </div>
        <div class="card stat">
            <div class="lbl">CPU <span class="num">{S.ncpu} cores</span></div>
            <div class="big">{sys.cpu.toFixed(1)}<small>%</small></div>
            <div class="sub num">
                load {sys.load.map((l) => l.toFixed(2)).join("  ")}
            </div>
            <div class="spark"><Ticks data={store.hist.cpu} h={18} /></div>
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
            <div class="spark"><Ticks data={store.hist.swap} h={18} /></div>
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
        gap: 6px;
        margin-bottom: 30px;
    }
    .stat {
        padding: 14px 16px 12px;
        min-height: 128px;
        display: flex;
        flex-direction: column;
    }
    .lbl {
        font: 400 10.5px var(--mono);
        color: var(--dim);
        text-transform: uppercase;
        letter-spacing: 0.16em;
        display: flex;
        justify-content: space-between;
    }
    .lbl .num {
        color: var(--faint);
        letter-spacing: 0.08em;
    }
    .big {
        font: 200 38px/1.05 var(--sans);
        letter-spacing: -0.03em;
        color: var(--hi);
        margin-top: 8px;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .big small {
        font: 300 12px var(--mono);
        color: var(--faint);
        margin-left: 6px;
        letter-spacing: 0.04em;
    }
    .big.name {
        font-size: 30px;
        letter-spacing: -0.02em;
    }
    .sub {
        font: 10.5px var(--mono);
        text-transform: uppercase;
        letter-spacing: 0.1em;
        color: var(--faint);
        margin-top: 4px;
    }
    .spark {
        margin-top: auto;
        padding-top: 10px;
    }
    .meter {
        height: 6px;
        margin-top: auto;
        display: flex;
        gap: 3px;
        background: radial-gradient(
                circle at 1px 1px,
                var(--faint) 0.75px,
                transparent 1px
            )
            0 0 / 3px 3px;
    }
    .meter i {
        display: block;
        height: 100%;
        background: var(--accent);
        box-shadow: 3px 0 0 var(--panel);
        transition: width 0.5s;
    }
    .skel {
        height: 128px;
        border: 1px solid var(--line);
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
