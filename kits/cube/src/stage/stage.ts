import * as THREE from "three";
import { applyMove, spotIndex, turnOf, UNKNOWN, type Cube, type Face, type Turn, type Vec } from "../model/cube.ts";
import { arrowFor } from "./arrow.ts";
import { click, smooth } from "./ease.ts";
import { layerFor, nameOf, touch, type Layer, type Touch } from "./hand.ts";
import { TILE } from "./palette.ts";
import { AXES, frontSign, lights, mark, pieces, QUARTER, ring, shadow } from "./pieces.ts";
import { HOME, viewFrom, viewOf } from "./views.ts";

export interface StageEvents {
  /** The learner turned a layer by hand. */
  onturn(move: string): void;
  /** A square was tapped. */
  ontap(spot: number): void;
}

/** The 3D cube. Shows a cube, turns its layers, and points at the turn to make next. */
export class Stage {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(24, 1, 1, 60);
  /** Tilts for looking round. */
  private view = new THREE.Group();
  /** Bobs and holds the layers. */
  private body = new THREE.Group();
  private pivot = new THREE.Group();
  private cubies: { at: Vec; mesh: THREE.Group }[];
  private tiles: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>[];
  private arrow: THREE.Group | undefined;
  private arrowTurn = "";
  private shadow: THREE.Mesh;
  private frame = 0;
  private last = 0;
  private cube: Cube = UNKNOWN;
  private job: { move: string; turn: Turn; from: number; t: number; ms: number; done(): void } | undefined;
  private angle = 0;
  /** Where the cube wants to face when nobody is holding it. */
  private rest = HOME.clone();
  private spinning = 0;
  private pops = new Map<number, number>();
  private pulsing = new Set<number>();
  /** Squares to find: the rest go quiet, but for the middles, which say what goes where. */
  private finding = new Set<number>();
  private clock = 0;
  private still: boolean;
  /** False: dragging the cube only looks round it, and taps count (choosing colours). */
  turnable = true;
  /** True: it stays the way the learner leaves it. */
  loose = false;
  private sign = frontSign();
  /** Says which side is the front: turns are named from there. */
  set front(on: boolean) { this.sign.visible = on; this.wake(); }
  private hold: { x: number; y: number; spot?: Touch; layer?: Layer; look: boolean; moved: boolean; arrow?: string } | undefined;

  constructor(readonly canvas: HTMLCanvasElement, private events: StageEvents, reduced = false) {
    this.still = reduced;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    this.camera.position.set(0, 0, 14.2);

    this.scene.add(...lights());
    this.shadow = shadow();
    this.scene.add(this.shadow, this.view);
    this.view.add(this.body, this.sign);
    this.body.add(this.pivot);
    this.view.quaternion.copy(HOME);

    ({ cubies: this.cubies, tiles: this.tiles } = pieces());
    this.body.add(...this.cubies.map((c) => c.mesh));
    canvas.addEventListener("pointerdown", this.down);
    canvas.addEventListener("pointermove", this.move);
    canvas.addEventListener("pointerup", this.up);
    canvas.addEventListener("pointercancel", this.up);
    this.paint();
    this.wake();
  }

  destroy(): void {
    cancelAnimationFrame(this.frame);
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); for (const m of [o.material].flat()) m.dispose(); } });
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  size(w: number, h: number): void {
    if (w < 2 || h < 2) return;
    this.renderer.setSize(w, h, false);
    const c = this.camera;
    c.aspect = w / h;
    // The cube fills the shorter way across; a turning corner still has room.
    c.fov = c.aspect >= 1 ? 22.5 : (2 * Math.atan(Math.tan((22.5 * Math.PI) / 360) / c.aspect) * 180) / Math.PI;
    c.updateProjectionMatrix();
    this.draw();
  }

  get shown(): Cube { return this.cube; }
  get busy(): boolean { return Boolean(this.job); }

  /** Shows a cube at once. `pop`: squares that weren't there before spring in. */
  set(cube: Cube, pop = false): void {
    this.finish();
    if (pop && !this.still) {
      let n = 0;
      for (let i = 0; i < 54; i++) if (cube[i] !== this.cube[i]) this.pops.set(i, -0.035 * n++);
    }
    this.cube = cube;
    this.paint();
    this.wake();
  }

  /** Squares to point out. */
  ask(spots: readonly number[]): void { this.pulsing = new Set(spots); this.question?.removeFromParent(); this.ring?.removeFromParent(); this.paint(); this.wake(); }
  /** One square to ask about: ringed, with a question mark on it, and its side turned to face them. */
  wonder(spot: number): void {
    this.ask([spot]);
    this.tiles[spot]!.add((this.question ??= mark()), (this.ring ??= ring()));
    const side = Math.floor(spot / 9);
    this.find(Array.from({ length: 9 }, (_, i) => side * 9 + i));
    this.rest = viewOf(side);
    this.wake();
  }
  private question: THREE.Sprite | undefined;
  private ring: THREE.Group | undefined;

  /** Squares to find. */
  find(spots: readonly number[]): void {
    if ([...this.finding].join() === spots.join()) return;
    this.finding = new Set(spots);
    this.paint();
    this.wake();
  }

  /** Turns a layer (or the whole cube) and resolves when it clicks home. */
  turn(move: string, ms: number): Promise<void> {
    this.finish();
    const turn = turnOf(move);
    return new Promise((done) => {
      this.point(undefined);
      this.gather(turn.axis, turn.layers);
      this.job = { move, turn, from: 0, t: 0, ms: this.still ? 1 : ms * (Math.abs(turn.quarters) === 2 ? 1.45 : 1), done };
      this.wake();
    });
  }
  /** Makes the turn under way finish soon. */
  hurry(): void { if (this.job) this.job.ms = Math.min(this.job.ms, 110); }

  /** The arrow for the turn to make next; none to take it away. */
  point(move: string | undefined): void {
    if ((move ?? "") === this.arrowTurn) return;
    this.arrowTurn = move ?? "";
    if (this.arrow) {
      this.body.remove(this.arrow);
      this.arrow.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
      this.arrow = undefined;
    }
    if (move) { this.arrow = arrowFor(turnOf(move)); this.body.add(this.arrow); }
    this.wake();
  }

  /** How the cube is seen: from the front, over the far corner, or from below. `round`: quarter turns that bring another side to the front. */
  face(way: "home" | "back" | "under", round = 0): void {
    this.rest = viewFrom(way, round);
    this.wake();
  }
  /** One happy spin. */
  celebrate(): void { if (!this.still) this.spinning = 0.0001; this.wake(); }

  private down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const hit = touch(e, this.canvas, this.camera, this.body);
    if (hit && this.turnable) { this.finish(); }
    this.canvas.setPointerCapture(e.pointerId);
    this.hold = { x: e.clientX, y: e.clientY, look: !hit || !this.turnable, moved: false, ...(hit && { spot: hit }) };
  };
  private move = (e: PointerEvent) => {
    const h = this.hold;
    if (!h) { this.canvas.style.cursor = touch(e, this.canvas, this.camera, this.body) ? (this.loose ? "pointer" : "grab") : "default"; return; }
    const [dx, dy] = [e.clientX - h.x, e.clientY - h.y];
    if (!h.moved && Math.hypot(dx, dy) < 6) return;
    if (h.look) {
      h.moved = true;
      const by = new THREE.Quaternion().setFromEuler(new THREE.Euler(dy * 0.009, dx * 0.009, 0));
      this.view.quaternion.premultiply(by);
      [h.x, h.y] = [e.clientX, e.clientY];
      this.wake();
      return;
    }
    if (!h.moved) {
      h.moved = true;
      h.layer = layerFor(h.spot!, new THREE.Vector2(dx, dy), this.canvas, this.camera, this.body);
      if (h.layer) { h.arrow = this.arrowTurn; this.point(undefined); this.gather(h.layer.axis, [h.layer.layer]); }
    }
    if (h.layer) {
      this.angle = Math.max(-2.2, Math.min(2.2, (dx * h.layer.dir.x + dy * h.layer.dir.y) * h.layer.gain)) * QUARTER;
      this.wake();
    }
  };
  private up = () => {
    const h = this.hold;
    this.hold = undefined;
    if (!h) return;
    if (h.look && h.moved && this.loose) this.rest = this.view.quaternion.clone();
    if (!h.moved) { if (h.spot) this.events.ontap(spotIndex(h.spot.at, h.spot.out)); return; }
    if (!h.layer) { this.wake(); return; }
    // A flick of a third is enough to mean it.
    const raw = this.angle / QUARTER;
    const quarters = Math.abs(raw) < 0.3 ? 0 : Math.sign(raw) * Math.max(1, Math.round(Math.abs(raw)));
    const move = nameOf(h.layer.axis, h.layer.layer, -quarters);
    const turn: Turn = { axis: h.layer.axis, layers: [h.layer.layer], quarters: -quarters };
    this.job = { move: move ?? "", turn, from: this.angle, t: 0, ms: this.still ? 1 : 170, done: () => (move ? this.events.onturn(move) : this.point(h.arrow)) };
    this.wake();
  };
  private gather(axis: 0 | 1 | 2, layers: number[]): void {
    this.scatter();
    this.angle = 0;
    this.pivot.rotation.set(0, 0, 0);
    this.pivotAxis = axis;
    for (const c of this.cubies) if (layers.includes(c.at[axis])) this.pivot.add(c.mesh);
  }
  private pivotAxis: 0 | 1 | 2 = 0;
  private scatter(): void { for (const m of [...this.pivot.children]) this.body.add(m); this.pivot.quaternion.identity(); this.angle = 0; }
  /** Ends the turn under way: the colours take their new places and the pieces go back to theirs. */
  private finish(): void {
    const job = this.job;
    if (!job) return;
    this.job = undefined;
    if (job.move) this.cube = applyMove(this.cube, job.move);
    this.scatter();
    this.paint();
    job.done();
  }
  private paint(): void {
    const quiet = new THREE.Color(TILE["?"]);
    this.tiles.forEach((t, i) => {
      t.material.color.set(TILE[this.cube[i] as Face]);
      if (this.finding.size && !this.finding.has(i) && i % 9 !== 4) t.material.color.lerp(quiet, 0.85);
    });
  }
  private wake(): void {
    if (this.frame) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }
  private tick = (now: number) => {
    this.frame = 0;
    const dt = Math.min(50, now - this.last);
    this.last = now;
    this.clock += dt;
    let more = false;
    if (this.job) {
      const j = this.job;
      j.t = Math.min(1, j.t + dt / j.ms);
      const to = -j.turn.quarters * QUARTER;
      this.angle = j.from + (to - j.from) * (j.ms > 160 ? click(smooth(j.t)) : smooth(j.t));
      more = true;
      if (j.t >= 1) this.finish();
    }
    this.pivot.quaternion.setFromAxisAngle(AXES[this.pivotAxis]!, this.angle);
    // Let go, the cube swings back to face the learner, so "right side" stays true.
    if (!this.hold?.look) {
      const gap = this.view.quaternion.angleTo(this.rest);
      if (gap > 0.002) { this.view.quaternion.slerp(this.rest, this.still ? 1 : 1 - Math.exp(-dt / 130)); more = true; } else this.view.quaternion.copy(this.rest);
    }
    if (this.spinning) {
      this.spinning = Math.min(1, this.spinning + dt / 1500);
      const e = 1 - (1 - this.spinning) ** 3;
      this.body.rotation.y = e * Math.PI * 2;
      this.body.position.y = Math.sin(Math.min(1, this.spinning * 1.6) * Math.PI) * 0.4;
      more = true;
      if (this.spinning >= 1) { this.spinning = 0; this.body.rotation.y = 0; this.body.position.y = 0; }
    }
    for (const [i, t] of this.pops) {
      const next = t + dt / 420;
      const k = next <= 0 ? 0.001 : next >= 1 ? 1 : click(next);
      this.tiles[i]!.scale.set(k, k, 1);
      if (next >= 1) this.pops.delete(i); else this.pops.set(i, next);
      more = true;
    }
    this.tiles.forEach((t, i) => {
      const on = this.pulsing.has(i) && !this.still ? 0.5 + 0.5 * Math.sin(this.clock / 190) : 0;
      // The one asked about swells; one of a piece to find dips.
      if (!this.pops.has(i)) t.scale.setScalar(1 + on * (this.question?.parent === t ? 0.07 : -0.16));
      if (this.question?.parent === t) this.question.scale.setScalar(0.62 + on * 0.16);
    });
    if (this.pulsing.size && !this.still) more = true;
    if (this.arrow && !this.still) {
      this.arrow.rotation.set(0, 0, 0);
      const turn = turnOf(this.arrowTurn);
      // It leans the way the layer goes, over and over, slowly.
      const beat = (this.clock % 1700) / 1700;
      this.arrow.setRotationFromAxisAngle(AXES[turn.axis]!, -Math.sign(turn.quarters) * 0.13 * Math.sin(Math.min(1, beat * 1.5) * Math.PI));
      more = true;
    }
    this.draw();
    if (more) { this.last = now; this.frame = requestAnimationFrame(this.tick); }
  };
  private draw(): void { if (this.canvas.width > 1) this.renderer.render(this.scene, this.camera); }
}
