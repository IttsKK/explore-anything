<script lang="ts">
  /** A button that copies something and says so. */
  let { text, label, done = "Copied", quiet = false }: { text: string; label: string; done?: string; quiet?: boolean } = $props();
  let state = $state<"" | "done" | "failed">("");
  let timer: ReturnType<typeof setTimeout> | undefined;
  async function copy() {
    state = await navigator.clipboard.writeText(text).then(() => "done" as const, () => "failed" as const);
    clearTimeout(timer);
    timer = setTimeout(() => (state = ""), 2200);
  }
</script>

<button class:quiet onclick={copy} aria-live="polite">{state === "done" ? done : state === "failed" ? "Couldn't copy" : label}</button>

<style>
  button {
    font: inherit; font-size: 14px; font-weight: 650; min-height: 40px; padding: 0 16px; border: 0; border-radius: 10px; cursor: pointer; white-space: nowrap;
    background: var(--exa-accent); color: var(--exa-on-accent); transition: filter 0.15s;
  }
  button:hover { filter: brightness(1.07); }
  .quiet { background: var(--exa-hover); color: var(--exa-text); }
  .quiet:hover { filter: brightness(0.97); }
</style>
