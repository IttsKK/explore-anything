<script lang="ts">
  import type { Gate } from "./goal.ts";

  /** Said before going on with their cube, when going straight on would be a chore. */
  interface Props { gate: Gate; onmain(): void; onother(): void }
  let { gate, onmain, onother }: Props = $props();
</script>

<div class="words"><h3>{gate.title}</h3><p>{gate.say}</p></div>
<div class="ways">
  <button class="main" onclick={onmain}>{gate.main}<kbd>space</kbd></button>
  <button class="quiet" onclick={onother}>{gate.other}</button>
</div>
