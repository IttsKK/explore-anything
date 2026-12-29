<script lang="ts">
  import { Segmented } from "@explore/kit-core/ui";
  import type { Settings } from "@explore/protocol";
  import type { HomeState } from "./home.svelte.ts";

  /** The learner's settings: how lessons arrive, and how Explore Anything looks. Saved as they change. */
  let { home }: { home: HomeState } = $props();

  // The same choice control lessons use.
  const presentations: Settings["presentation"][] = ["open", "offer"];
  const themes: Settings["theme"][] = ["system", "light", "dark"];
</script>

<div class="settings">
  <section>
    <h2>Lessons</h2>
    <div class="setting">
      <div class="label">
        <span class="name">When your AI has something to show you</span>
        <span class="hint">Your agent picks this up the next time it starts.</span>
      </div>
      <div class="control wide">
        <Segmented label="When your AI has something to show you" options={["Open it right away", "Ask me first"]} value={presentations.indexOf(home.settings.presentation)} onchange={(i) => home.saveSettings({ presentation: presentations[i]! })} />
      </div>
    </div>
  </section>
  <section>
    <h2>Appearance</h2>
    <div class="setting">
      <div class="label"><span class="name">Theme</span></div>
      <div class="control">
        <Segmented label="Theme" options={["System", "Light", "Dark"]} value={themes.indexOf(home.settings.theme)} onchange={(i) => home.saveSettings({ theme: themes[i]! })} />
      </div>
    </div>
  </section>
</div>

<style>
  .settings { display: grid; gap: 14px; }
  section { padding: 4px 4px 6px; border-radius: var(--exa-radius-lg); background: var(--exa-stock); animation: rise 0.3s var(--exa-ease-out) backwards; }
  h2 { margin: 0; padding: 10px 14px 4px; font-size: 11.5px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: var(--exa-muted); }
  .setting { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px 16px; padding: 8px 10px 8px 14px; }
  .label { flex: 1 1 200px; min-width: 0; display: grid; gap: 3px; }
  .control { flex: 0 1 240px; min-width: 0; }
  .control.wide { flex-basis: 300px; }
  .name { font-size: 14px; font-weight: 650; color: var(--exa-text); }
  .hint { font-size: 12.5px; color: var(--exa-muted); }
  @keyframes rise { from { opacity: 0; transform: translateY(6px); } }
  @media (prefers-reduced-motion: reduce) { section { animation: none; } }
</style>
