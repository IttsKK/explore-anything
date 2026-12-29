import type { ModelStatement } from "@explore/protocol";

/** What a physics world honestly models (shown under it, and to the AI). */
export const MODEL: ModelStatement = {
  models:
    "Rigid balls, blocks and sheets in 2D, pulled by uniform gravity or by fixed planets (weaker with distance squared), slowed by air drag, meeting straight surfaces with friction (one μ to start sliding, one once sliding) and bouncing with a set bounciness. Balls roll and blocks can tip. The run is worked out from the start in steps of 1/240 s (Box2D, via planck.js), so the same moment always looks the same.",
  assumes: [
    "Still air; drag is ½ρC_dAv² with C_d 0.47 for a ball, 1.05 for a block and 1.28 for a sheet, which falls flat.",
    "Collisions are instant. Bodies touching each other grip with μ 0.5.",
    "Planets stay put and bodies don't pull on each other. A body that hits a planet stays where it lands, as a cannonball digs in.",
    "Planets are small and scaled: a 6 m planet with Earth's pull needs about 7.7 m/s to orbit, where Earth needs 7.9 km/s.",
    "Bodies are drawn to scale unless that would make them too small to see: then they're drawn at least 14 px across (a sheet 24 px wide) and lifted to rest on top of what they land on. Their paths, times and collisions use their true size.",
    "Times are good to about a step (±0.005 s); energy drifts under 1% over 10 s.",
  ],
  cannotShow: [
    "Tumbling or fluttering in air, lift, wind, buoyancy, or spin curving a ball.",
    "Bodies bending or breaking, heat, two-body or many-body orbits, relativity.",
    "Real objects' drag is only roughly a ball's, a block's or a sheet's.",
  ],
};
