<script lang="ts">
  /** Home before any lesson: what Explore Anything is for, and where lessons will be. */
  const tries = ["Why do prices rise in a shortage?", "How does a fridge keep things cold?", "Why is the sum of 1 to n equal to n(n+1)/2?"];
</script>

<div class="empty">
  <span class="spark" aria-hidden="true"></span>
  <h2>Your AI can teach you anything</h2>
  <p>Ask it how something works, and it opens a lesson beside your chat: a picture you can move, a few steps at a time. Your lessons collect here, ready to pick up again.</p>
  <ul aria-label="Things to ask">
    {#each tries as ask (ask)}<li>“{ask}”</li>{/each}
  </ul>
</div>

<style>
  .empty { align-self: center; justify-self: center; max-width: 400px; padding: 24px 8px 40px; text-align: center; display: grid; justify-items: center; animation: rise 0.4s var(--exa-ease-out) backwards; }
  .spark { width: 10px; height: 10px; border-radius: 50%; background: var(--exa-accent); box-shadow: 0 0 0 6px var(--exa-accent-soft); margin-bottom: 18px; }
  h2 { margin: 0 0 8px; font-size: 19px; font-weight: 750; letter-spacing: -0.01em; line-height: 1.25; text-wrap: balance; }
  p { margin: 0 0 18px; font-size: 14px; line-height: 1.55; color: var(--exa-body); text-wrap: pretty; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; justify-items: center; }
  li { padding: 7px 12px; border-radius: 10px; background: var(--exa-stock); font-size: 13px; font-weight: 600; color: var(--exa-muted); }
  @keyframes rise { from { opacity: 0; transform: translateY(6px); } }
  @media (prefers-reduced-motion: reduce) { .empty { animation: none; } }
</style>
