<script lang="ts">
  /**
   * "Something's off?": the learner can tell their AI a step is wrong or
   * confusing without leaving the lesson. It reaches the AI with their next message.
   */
  let { onflag }: { onflag: (note: string) => void } = $props();
  let open = $state(false);
  let sent = $state(false);
  let note = $state("");

  function send(e: SubmitEvent) {
    e.preventDefault();
    onflag(note.trim());
    sent = true;
    open = false;
    note = "";
  }
</script>

<div class="flag">
  {#if sent}
    <span class="sent">Noted. Your AI sees this with your next message.</span>
  {:else if open}
    <form onsubmit={send}>
      <!-- svelte-ignore a11y_autofocus -->
      <input bind:value={note} maxlength="200" placeholder="What looks wrong? (optional)" autofocus onkeydown={(e) => e.key === "Escape" && (open = false)} />
      <button type="submit">Send</button>
    </form>
  {:else}
    <button class="link exa-hit" onclick={() => (open = true)}>Something's off?</button>
  {/if}
</div>

<style>
  .flag { flex-shrink: 0; margin-top: auto; min-height: 28px; display: flex; align-items: center; justify-content: flex-end; padding-top: 6px; font-size: 12px; }
  .link { border: 0; background: none; padding: 4px 2px; color: var(--exa-muted); font: inherit; font-size: 12px; cursor: pointer; transition: color 0.15s; }
  .link:hover { color: var(--exa-accent); }
  .sent { color: var(--exa-muted); }
  form { display: flex; gap: 6px; width: 100%; }
  input {
    flex: 1; min-width: 0; height: 28px; padding: 0 10px; border-radius: 8px; border: 1px solid var(--exa-rule); background: var(--exa-surface);
    color: var(--exa-text); font: inherit; font-size: 12.5px;
  }
  input:focus { outline: none; border-color: var(--exa-accent); }
  form button { height: 28px; padding: 0 10px; border: 0; border-radius: 8px; background: var(--exa-stock); color: var(--exa-text); font-size: 12.5px; font-weight: 600; cursor: pointer; }
</style>
