import type { KitComponent, KitUI } from "@explore/kit-core";
import { conceptKit, conceptPages } from "@explore/protocol/concept";
import View from "./View.svelte";

/**
 * A kit at the concept stage (kits/<id>/idea/kit.json), standing in for the kit: each
 * component is its prototype page. Used with ?concept=<id> on a dev-hub page or demo, for
 * the studio's fresh lessons. Development only.
 */
export async function conceptKitUI(id: string): Promise<KitUI> {
  const r = await fetch(`/__studio/kits/${encodeURIComponent(id)}/idea/kit.json`);
  if (!r.ok) throw new Error(`No concept kit for "${id}" (kits/${id}/idea/kit.json)`);
  const file: unknown = await r.json();
  const views = Object.fromEntries(Object.entries(conceptPages(id, file)).map(([type, src]) => [type, withSrc(src)]));
  return { manifest: conceptKit(id, file), views };
}

/** The prototype view with its page filled in; props stay live (read through, not copied). */
function withSrc(src: string): KitComponent {
  type Props = Parameters<typeof View>[1];
  const view = (anchor: Parameters<typeof View>[0], props: Props) =>
    View(anchor, new Proxy(props, { get: (target, key) => (key === "state" ? { ...target.state, src, bare: true } : Reflect.get(target, key)) }));
  return view as unknown as KitComponent;
}
