<script lang="ts">
  import { drawIn } from "../motion.ts";
  let { size = 14, delay = 60 }: { size?: number; delay?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 14 14" aria-hidden="true">
  <path
    d="M2.5 7.4 L5.6 10.3 L11.5 3.8"
    fill="none"
    stroke="currentColor"
    stroke-width="1.6"
    stroke-linecap="round"
    stroke-linejoin="round"
    use:drawIn={{ delay, duration: 420, easing: "cubic-bezier(.3,.7,.3,1)" }}
  />
</svg>
