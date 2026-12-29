import type { ComponentContext } from "@explore/kit-core";
import { Glide } from "@explore/kit-core/ui";

/**
 * A focus rack: the focus distance glides to a new subject instead of jumping.
 * The engine can't glide a component's own write yet (contract.md, "What values
 * can't do yet"), so the view moves it, calling `ctx.change` every frame and
 * giving the summary only on the last.
 */
export class Rack {
  private readonly glide = new Glide(560);
  private target: { to: number; summary: string; write: (focus: number) => Record<string, unknown> } | undefined;

  constructor(private readonly ctx: ComponentContext) {}

  /** Glides focus from `from` to `to` metres, in log distance so near and far racks feel alike. */
  start(from: number, to: number, summary: string, write: (focus: number) => Record<string, unknown>): void {
    this.glide.to({ f: Math.log(from) }, false);
    this.target = { to: Math.log(to), summary, write };
    this.glide.to({ f: Math.log(to) }, true);
  }

  /** Call from an $effect: sends this frame's focus while a rack runs. */
  frame(): void {
    const f = this.glide.current.f;
    const t = this.target;
    if (f === undefined || !t) return;
    const done = Math.abs(f - t.to) < 1e-9;
    if (done) this.target = undefined;
    this.ctx.change(t.write(Math.exp(done ? t.to : f)), done ? t.summary : undefined);
  }

  get running(): boolean {
    return this.target !== undefined;
  }

  destroy(): void {
    this.glide.destroy();
  }
}
