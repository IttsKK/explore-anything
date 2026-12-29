import { describe, expect, it } from "vitest";
import { fadeIn } from "../src/index.ts";

/** An element that records what it is asked to animate. */
function recorder() {
  const calls: { keyframes: Keyframe[]; options: KeyframeAnimationOptions }[] = [];
  const node = {
    animate(keyframes: Keyframe[], options: KeyframeAnimationOptions) {
      calls.push({ keyframes, options });
      return { cancel() {} };
    },
  } as unknown as Element;
  return { node, calls };
}

describe("fadeIn", () => {
  it("starts from clear and leaves the end to the element's own opacity", () => {
    const { node, calls } = recorder();
    fadeIn(node, { delay: 100, duration: 400 });
    const { keyframes, options } = calls[0]!;
    // One keyframe at an EXPLICIT offset 0: the browser's implicit end is the element's computed
    // opacity, live, so a shape that is hidden (opacity 0) or half-faded never flashes to 1, and
    // one whose opacity changes during the fade follows the change. Without offset 0 the lone
    // keyframe is the END (offset 1) and the element fades out instead (checked in Chromium with
    // a paused animation: 1 -> 0, and full opacity during the delay).
    expect(keyframes).toEqual([{ offset: 0, opacity: 0 }]);
    expect(keyframes[0]!.offset).toBe(0);
    expect(keyframes.some((k) => k.opacity === 1)).toBe(false);
    expect(options).toMatchObject({ delay: 100, duration: 400, fill: "backwards" });
  });

  it("lifts from an offset without forcing a transform or an opacity at the end", () => {
    const { node, calls } = recorder();
    fadeIn(node, { lift: 6 });
    expect(calls[0]!.keyframes).toEqual([{ offset: 0, opacity: 0, transform: "translateY(6px)" }]);
  });

  it("stops the animation when the element goes", () => {
    let cancelled = false;
    const node = { animate: () => ({ cancel: () => (cancelled = true) }) } as unknown as Element;
    fadeIn(node)!.destroy();
    expect(cancelled).toBe(true);
  });
});
