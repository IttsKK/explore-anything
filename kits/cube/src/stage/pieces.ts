import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { SPOTS, type Vec } from "../model/cube.ts";
import { ARROW, GROUND, LIGHT, PLASTIC, SHADOW, TILE } from "./palette.ts";

export const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
export const QUARTER = Math.PI / 2;

/** Soft light from above and both sides, so all three sides in view keep their colour. */
export function lights(): THREE.Light[] {
  const key = new THREE.DirectionalLight(LIGHT.key, 1.15);
  key.position.set(-4, 6, 9);
  const fill = new THREE.DirectionalLight(LIGHT.fill, 1.5);
  fill.position.set(9, 2, 4);
  return [new THREE.HemisphereLight(LIGHT.sky, LIGHT.ground, 1.35), key, fill];
}

/** The 27 small cubes, with their 54 tiles in the model's order. */
export function pieces() {
  const cubies: { at: Vec; mesh: THREE.Group }[] = [];
  const tiles: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>[] = [];
  const shell = new RoundedBoxGeometry(0.985, 0.985, 0.985, 4, 0.13);
  const plastic = new THREE.MeshPhysicalMaterial({ color: PLASTIC, roughness: 0.62, clearcoat: 0.15, clearcoatRoughness: 0.6 });
  const tile = tileShape();
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
    const at: Vec = [x, y, z];
    const mesh = new THREE.Group();
    mesh.add(new THREE.Mesh(shell, plastic));
    mesh.position.set(x, y, z);
    cubies.push({ at, mesh });
  }
  SPOTS.forEach((s, i) => {
    const paint = new THREE.MeshPhysicalMaterial({ color: TILE["?"], roughness: 0.6, clearcoat: 0.12, clearcoatRoughness: 0.45, specularIntensity: 0.5 });
    const mesh = new THREE.Mesh(tile, paint);
    mesh.quaternion.setFromUnitVectors(AXES[2]!, new THREE.Vector3(...s.out));
    mesh.position.set(...s.out).multiplyScalar(0.487);
    cubies.find((c) => c.at.every((v, k) => v === s.at[k]))!.mesh.add(mesh);
    tiles[i] = mesh;
  });
  return { cubies, tiles };
}

/** A square with soft corners and a slightly pillowed edge. */
function tileShape(): THREE.BufferGeometry {
  return new THREE.ExtrudeGeometry(square(0.405, 0.115), { depth: 0.012, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.022, bevelSegments: 3, curveSegments: 8 });
}
/** A rounded square reaching `s` each way from its middle, with corners of `r`. */
function square(s: number, r: number): THREE.Shape {
  const p = new THREE.Shape();
  p.moveTo(-s + r, -s);
  p.lineTo(s - r, -s); p.quadraticCurveTo(s, -s, s, -s + r);
  p.lineTo(s, s - r); p.quadraticCurveTo(s, s, s - r, s);
  p.lineTo(-s + r, s); p.quadraticCurveTo(-s, s, -s, s - r);
  p.lineTo(-s, -s + r); p.quadraticCurveTo(-s, -s, -s + r, -s);
  return p;
}

/** The cube's soft shadow on the ground, small enough that its whole edge is in the picture. */
export function shadow(): THREE.Mesh {
  // Blended by hand, not `transparent`: that would draw it after the cube, as a line across a tilted one.
  const material = new THREE.MeshBasicMaterial({ map: blob(), depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 2.5), material);
  mesh.renderOrder = -1;
  mesh.position.set(0, -2.06, -0.4);
  mesh.rotation.x = -QUARTER + 0.36;
  return mesh;
}

/** "FRONT" on the ground before the side that faces them. It stays when the cube turns, and goes round with the picture. */
export function frontSign(): THREE.Mesh {
  const c = document.createElement("canvas");
  [c.width, c.height] = [512, 128];
  const g = c.getContext("2d")!;
  g.fillStyle = GROUND;
  g.font = "700 92px system-ui, sans-serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText("FRONT", 256, 68);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  // One-sided: from below there's nothing to read backwards.
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.55), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  mesh.position.set(0, -1.62, 1.86);
  mesh.rotation.x = -QUARTER + 0.45;
  mesh.visible = false;
  return mesh;
}

function blob(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const fade = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  fade.addColorStop(0, SHADOW[0]);
  fade.addColorStop(0.45, SHADOW[1]);
  fade.addColorStop(1, SHADOW[2]);
  g.fillStyle = fade;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/** A ring round the square being asked about: white with a dark edge, so it shows beside any colour. */
export function ring(): THREE.Group {
  const band = (outer: number, inner: number, colour: string, z: number) => {
    const shape = square(outer, 0.17);
    shape.holes.push(square(inner, 0.12));
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape, 8), new THREE.MeshBasicMaterial({ color: colour }));
    mesh.position.z = z;
    return mesh;
  };
  const out = new THREE.Group();
  out.add(band(0.6, 0.425, ARROW.edge, 0.05), band(0.565, 0.455, ARROW.fill, 0.056));
  return out;
}

/** A question mark that faces whoever's looking, to stick on the square being asked about. */
export function mark(): THREE.Sprite {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = ARROW.edge;
  g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.fill();
  g.fillStyle = ARROW.fill;
  g.font = "700 88px system-ui, sans-serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText("?", 64, 69);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false }));
  sprite.position.z = 0.08;
  sprite.renderOrder = 2;
  return sprite;
}
