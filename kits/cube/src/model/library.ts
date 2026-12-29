/** Patterns made from a solved cube, by the turns that make them. Each is checked by a test. */
export const PATTERNS: Record<string, { name: string; moves: string }> = {
  checkerboard: { name: "Checkerboard", moves: "M2 E2 S2" },
  dots: { name: "Six dots", moves: "M E M' E'" },
  cubeInCube: { name: "Cube in a cube", moves: "F L F U' R U F2 L2 U' L' B D' B' L2 U" },
  cubeInCubeInCube: { name: "Cube in a cube in a cube", moves: "U' L' U' F' R2 B' R F U B2 U B' L U' F U R F'" },
  crosses: { name: "Plus signs", moves: "U F B' L2 U2 L2 F' B U2 L2 U" },
  superflip: { name: "Superflip: every edge flipped", moves: "U R2 F B R B2 R U2 L B2 R U' D' R2 F R' L B2 U2 F2" },
  stripes: { name: "Stripes", moves: "F U F R L2 B D' R D2 L D' B R2 L F U F" },
  snake: { name: "Snake", moves: "L U B' U' R L' B R' F B' D R D' F'" },
};
export type PatternId = keyof typeof PATTERNS;

/** Well-known techniques, so a lesson only has to name one. */
export const TECHNIQUES: Record<string, { name: string; moves: string; why: string }> = {
  trigger: { name: "Right-hand trigger", moves: "R U R' U'", why: "Four turns your right hand learns by feel. It takes a corner and an edge out, swaps them round and puts them back." },
  sune: { name: "Sune", moves: "R U R' U R U2 R'", why: "Turns three top corners and leaves the fourth alone, with everything below untouched." },
  tPerm: { name: "T-perm", moves: "R U R' U' R' F R2 U' R' U' R U R' F'", why: "Swaps two corners and two edges of the top layer at once." },
  uPerm: { name: "U-perm", moves: "R U' R U R U R U' R' U' R2", why: "Moves three top edges round in a circle and nothing else." },
  sledgehammer: { name: "Sledgehammer", moves: "R' F R F'", why: "Swaps a corner and an edge into a slot from the other side, without turning the top." },
  edgeInRight: { name: "Edge in, right", moves: "U R U' R' U' F' U F", why: "Takes an edge from the front of the top layer into the middle layer on the right." },
};
