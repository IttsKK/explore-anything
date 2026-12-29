import { Body, Box, Circle, Contact, Edge, Settings, Vec2, World } from "planck";
import { upOf, type Setup } from "./setup.ts";

/**
 * Builds the planck (Box2D) world for a setup. Friction and bounce are set on
 * every contact from our own numbers, and contact forces are collected per
 * body, so the normal and friction arrows show what the solver really did.
 */

// Box2D treats bounces slower than 1 m/s as dead stops; keep small bounces honest.
Settings.velocityThreshold = 0.25;

/** Friction between two bodies touching (they have no μ of their own). */
const BODY_FRICTION = 0.5;
/** Below this slip speed (m/s) a contact uses its starting friction. */
const SLIP = 0.01;

type Tag = { kind: "body"; index: number; bounce: number } | { kind: "fixed"; friction: number; sliding: number; planet?: boolean };

export interface Built {
  world: World;
  bodies: Body[];
  /** Contact forces on each body from the last step: normal x, y, then friction x, y (N). */
  contact: Float64Array;
  /** Bodies that have hit a planet this step: they stay where they land. */
  hitPlanet: Set<number>;
}

export function build(setup: Setup, dt: number): Built {
  const world = new World({ gravity: Vec2(0, -setup.gravity), allowSleep: false });
  const fixed = world.createBody();
  const tagged = (f: { setUserData(t: Tag): void }, tag: Tag) => f.setUserData(tag);

  // Box2D rounds edges and boxes by a skin; lines sit a skin below where they're drawn, and boxes
  // shrink by it, so things touch where they're drawn touching.
  const skin = Settings.polygonRadius;
  if (setup.ground) {
    const g = setup.ground;
    tagged(fixed.createFixture(new Edge(Vec2(-1e4, g.y - skin), Vec2(1e4, g.y - skin))), { kind: "fixed", friction: g.friction, sliding: g.friction });
  }
  for (const s of setup.surfaces) {
    const { nx, ny } = upOf(s);
    const a = Vec2(s.ax - nx * skin, s.ay - ny * skin);
    const b = Vec2(s.bx - nx * skin, s.by - ny * skin);
    tagged(fixed.createFixture(new Edge(a, b)), { kind: "fixed", friction: s.friction, sliding: s.sliding });
  }
  for (const a of setup.attractors) {
    tagged(fixed.createFixture(new Circle(Vec2(a.x, a.y), a.radius)), { kind: "fixed", friction: 0.6, sliding: 0.6, planet: true });
  }

  const bodies = setup.bodies.map((b, index) => {
    const body = world.createBody({ type: "dynamic", position: Vec2(b.x, b.y), angle: b.angle, bullet: true, allowSleep: false });
    const shape = b.shape === "ball" ? new Circle(b.w / 2) : new Box(Math.max(0.001, b.w / 2 - skin), Math.max(0.001, b.h / 2 - skin));
    tagged(body.createFixture(shape, { density: 1 }), { kind: "body", index, bounce: b.bounce });
    // A ball is a solid sphere (I = 2/5 m r²), a block a cube, a sheet a plate: not Box2D's flat discs.
    const inertia = b.shape === "ball" ? 0.4 * b.mass * (b.w / 2) ** 2 : (b.mass * (b.w * b.w + b.h * b.h)) / 12;
    body.setMassData({ mass: b.mass, center: Vec2(0, 0), I: inertia });
    body.setLinearVelocity(Vec2(b.vx, b.vy));
    return body;
  });

  const contact = new Float64Array(bodies.length * 4);
  const hitPlanet = new Set<number>();
  const tags = (c: Contact) => [c.getFixtureA().getUserData() as Tag, c.getFixtureB().getUserData() as Tag] as const;

  world.on("pre-solve", (c: Contact) => {
    const [a, b] = tags(c);
    const fixedTag = a.kind === "fixed" ? a : b.kind === "fixed" ? b : undefined;
    const bounce = Math.max(a.kind === "body" ? a.bounce : 0, b.kind === "body" ? b.bounce : 0);
    c.setRestitution(bounce);
    if (!fixedTag) return c.setFriction(BODY_FRICTION);
    const wm = c.getWorldManifold(null);
    const p = wm?.points[0];
    if (!p) return c.setFriction(fixedTag.friction);
    const va = c.getFixtureA().getBody().getLinearVelocityFromWorldPoint(p);
    const vb = c.getFixtureB().getBody().getLinearVelocityFromWorldPoint(p);
    const n = wm.normal;
    const rel = Vec2(vb.x - va.x, vb.y - va.y);
    const slip = Math.abs(rel.x * -n.y + rel.y * n.x);
    c.setFriction(slip < SLIP ? fixedTag.friction : fixedTag.sliding);
  });

  world.on("post-solve", (c: Contact, impulse) => {
    const wm = c.getWorldManifold(null);
    if (!wm) return;
    const ns = impulse.normalImpulses;
    const ts = impulse.tangentImpulses;
    let jn = 0;
    let jt = 0;
    for (let i = 0; i < c.getManifold().pointCount; i++) {
      jn += ns[i] ?? 0;
      jt += ts[i] ?? 0;
    }
    // The normal points from A to B; the tangent is (n.y, −n.x). B gets +J, A gets −J.
    const { x: nx, y: ny } = wm.normal;
    const add = (tag: Tag, sign: number) => {
      if (tag.kind !== "body") return;
      const k = tag.index * 4;
      contact[k] = contact[k]! + (sign * jn * nx) / dt;
      contact[k + 1] = contact[k + 1]! + (sign * jn * ny) / dt;
      contact[k + 2] = contact[k + 2]! + (sign * jt * ny) / dt;
      contact[k + 3] = contact[k + 3]! + (sign * jt * -nx) / dt;
    };
    const [a, b] = tags(c);
    add(a, -1);
    add(b, 1);
    if (a.kind === "fixed" && a.planet && b.kind === "body") hitPlanet.add(b.index);
    if (b.kind === "fixed" && b.planet && a.kind === "body") hitPlanet.add(a.index);
  });

  return { world, bodies, contact, hitPlanet };
}
