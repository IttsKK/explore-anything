import { FACES, type Cube, type Face, type Vec } from "../model/cube.ts";
import { at, sidesIn, type Flat } from "./grid.ts";
import { judge, Room } from "./light.ts";
import { Memory, QUARTERS, type Known, type Spotted } from "./memory.ts";
import { half, type Picture } from "./picture.ts";
import { clash, facesOf, nameOf, together, type Reading } from "./solve.ts";
import { around, routeTo, wayTo, type Edge, type Way } from "./steer.ts";
import { tiles } from "./tiles.ts";
import { plus, times, type V3 } from "./pose.ts";
import { Tracker, type Held } from "./track.ts";

/** One side in the picture now. */
export interface Shown {
  flat: Flat;
  face?: Face;
  /** What colour each square looks like, left to right as it's seen; none where something's in the way. */
  names: (Face | undefined)[];
  /** Everything on it has been read. */
  done: boolean;
}
/** What would help most now. */
export type Wish =
  | { do: "show" }
  | { do: "hold"; face: Face; hidden: number }
  | { do: "turn"; from: Face; way: Way; left: Face[]; /** This one again: it didn't fit with the rest. */ again?: Face; /** The side in front as it's seen, and what's round it, from the top edge clockwise, as far as that's known. */ squares: Cube; round?: Face[] }
  | { do: "two" }
  | { do: "wait" };

export interface Look {
  shown: Shown[];
  /** The whole cube, where it is and how it's held. */
  held?: Held;
  wish: Wish;
  /** Sides finished by this look. */
  took: Face[];
  /** The side in front now. */
  front?: Face;
  /** Which way out the side to bring round is now, as the camera sees it. */
  aim?: V3;
  /** It's over: the cube, and whether every square is beyond doubt. */
  reading?: Reading;
  sure?: boolean;
}

const FACE = [0, 1, 2, 3, 4, 5, 6, 7, 8];
/** No square may be further than this from the colour it was given. In a right cube the worst is under 90, in a wrong one 270 and up. */
const FITS = 150;
/** How long to wait for a side it asked to see again. */
const PATIENCE = 12000;
/** Looks at a side with nothing new to read before it's taken as it is, a square or two short. */
const STAYED = 14;
/** Looks another side has to be in front for before it counts as the one in front. */
const SETTLES = 5;
/** The same, for the side it asked for. */
const SOON = 1;
/** Looks it has to be held another way up before the way to turn it is said differently. */
const ROLLED = 7;
/** A side is shown again at most this many times before it asks about single squares instead. */
const AGAINS = 3;
/** And never for longer than this in all. */
const LONGEST = 25000;

/**
 * Watches camera pictures until it knows the cube. Any side in any picture adds to what's known, held
 * still or not, and nothing seen is thrown away: a side that doesn't fit with the rest is asked for again.
 */
export class Reader {
  private memory = new Memory();
  private tracker = new Tracker();
  private room = new Room();
  private looks = 0;
  private done = new Set<Face>();
  private named: Partial<Record<Face, Known>> = {};
  private front: { face: Face; known: Known; turns: number } | undefined;
  /** Another side that has come to the front, and for how many looks. */
  private other: { of: Known; looks: number } | undefined;
  private going: Edge = 1;
  /** Times running the cube has gone another way than that. */
  private against = 0;
  /** What was round the side in front at the last look, so when another takes its place it's plain which way the cube went. */
  private beside: { face: Face; round: Face[] } | undefined;
  private way: { key: string; way: Way; run?: number; /** Along the cube's own directions. */ toward?: V3; /** Looks in which it has been held so that another way would be right. */ off: number } | undefined;
  private last: Reading | undefined;
  /** When every side had been seen. */
  private since = 0;
  private redo: { face: Face; from: number | undefined; when: number } | undefined;
  private agains = 0;
  /** What it made of the cube before a side was shown again. The same once more, and an odd square or two is only light on it. */
  private checked: Cube | undefined;
  private most = AGAINS;
  /** When it first had all six. */
  private first = 0;
  private asked: Face[] = [];
  private two = false;
  private need = "";
  private tries = 0;
  /** Sides that have been in front and gone again with squares still unread. They wait until the rest have been seen. */
  private passed = new Set<Face>();
  /** The side in front, and looks since any more of it could be read. */
  private tried: { of: Known | undefined; sure: number; looks: number } = { of: undefined, sure: 0, looks: 0 };

  look(pic: Picture, now = performance.now()): Look {
    const { small, width, height } = half(pic);
    const patches = tiles(small, width, height);
    const held = this.tracker.follow(pic, patches, sidesIn(pic, patches, 2), 2, now);
    return this.take(held?.sides.map((s) => s.flat) ?? [], now, held);
  }
  /** The same, from sides already found in the picture. */
  take(flats: Flat[], now: number, held?: Held): Look {
    this.looks++;
    const fits = this.room.name(flats);
    const spots = held ? this.memory.follow(held, fits) : this.memory.add(flats, fits);
    const sides = this.memory.sides();
    if (held && this.looks % 5 === 0 && sides.length) {
      const few = sides.slice(0, 6);
      const seen = few.map((k) => FACE.map((i) => k.colour(i)));
const { is, fits: lit } = judge(seen, (names) => 6 * clash(FACES.map((_, f) => few[names.indexOf(f)]), this.memory.links.filter((l) => l.seen > 2)));
      // White and yellow are the two the light confuses most: a square that looks like the middle that's one of them is that one.
      const [white, yellow] = [0, 3].map((f) => seen[is.indexOf(f)]?.[4]);
      const alike = (a: Vec | undefined, b: Vec | undefined) => Boolean(a && b && (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2 < 60);
      few.forEach((k, s) => (k.lit = lit[s]!.map((row, j) => row.map((v, c) => (j === 4 ? (c === is[s] ? 0 : v + 250) : v + (c === 0 && alike(seen[s]![j], yellow) ? 80 : c === 3 && alike(seen[s]![j], white) ? 80 : 0))))));
    }
    this.named = facesOf(sides, this.memory.links);
    const faceOf = (k?: Known) => (k ? FACES.find((f) => this.named[f] === k) : undefined);

    // The side most towards the camera. The one that was stays it until another is plainly more so.
    const much = (s: Spotted) => area(s.flat) * (s.of === this.front?.known ? 1.5 : 1);
    const most = spots.filter((s) => faceOf(s.of)).sort((a, b) => much(b) - much(a))[0];
    // One odd look at another side isn't a turn of the cube: it has to stay for a few.
    if (most && most.of !== this.front?.known) this.other = this.other?.of === most.of ? { of: most.of!, looks: this.other!.looks + 1 } : { of: most.of!, looks: 1 };
    else if (most) this.other = undefined;
    const big = most && (!this.front || !faceOf(this.front.known) || most.of === this.front.known || this.other!.looks > (faceOf(most.of) === this.way?.way.to ? SOON : SETTLES)) ? most : undefined;
    if (big) { if (this.front && this.front.known !== big.of) { const was = faceOf(this.front.known); if (was && !this.done.has(was)) this.passed.add(was); } this.front = { face: faceOf(big.of)!, known: big.of!, turns: big.turns }; this.other = undefined; }
    // A finger that stays put mustn't hold everything up: the rest of the cube usually says what's under it.
    if (big) { const { known } = this.front!; if (this.tried.of !== known || known.sure > this.tried.sure + 0.02) this.tried = { of: known, sure: known.sure, looks: 0 }; else this.tried.looks++; }
    const enough = (k: Known) => k.done || (k === this.tried.of && k.clear(4) > 0.9 && this.tried.looks > (k.sure > 0.74 ? STAYED : k.sure > 0.6 ? STAYED * 3 : 1e9));
    const took: Face[] = [];
    for (const f of FACES) { const k = this.named[f]; if (!k) this.done.delete(f); else if (!this.done.has(f) && enough(k)) { this.done.add(f); took.push(f); } }
    const shown = spots.map((s) => this.show(s, faceOf(s.of)));
    const out: Look = { shown, took, ...(held && { held }), wish: { do: "wait" }, ...(big && { front: this.front!.face }) };

    if (this.redo && this.front?.face === this.redo.face && big) {
      // It's back in view: what was read of it before counts for little now.
      if (this.redo.from === undefined) { this.front.known.doubt(); this.done.delete(this.redo.face); this.redo.from = this.front.known.looks; }
      else if (this.done.has(this.redo.face) && this.front.known.looks - this.redo.from > 7) { this.redo = undefined; this.since = now; this.checked = this.last?.cube; this.last = undefined; }
    }
    this.settle(out, now);
    if (!out.reading) out.wish = this.wish(big, held);
    const { toward } = out.wish.do === "turn" && held && this.way?.run === held.run ? this.way! : {};
    if (toward) out.aim = held!.pose.axes.reduce<V3>((v, a, i) => plus(v, a, toward[i]!), [0, 0, 0]);
    return out;
  }

  /** Works the cube out once there's enough of it, and what to look at again when it won't come out. */
  private settle(out: Look, now: number): void {
    const six = FACES.every((f) => this.named[f] && (this.done.has(f) || this.named[f].sure > 0.7));
    if (!six) { if (!this.redo) this.since = 0; return; }
    this.since ||= now;
    this.first ||= now;
    if (this.looks % 3 || (this.redo && this.redo.from === undefined && this.looks % 9)) return;
    const put = together(this.named as Record<Face, Known>, this.memory.links);
    this.two = Boolean(put && "ask" in put);
    if (put && "reading" in put) {
      const { reading } = put;
      const [worst, next, third] = reading.squares.map((row, i) => row[FACES.indexOf(reading.cube[i] as Face)]!).sort((a, b) => b - a);
      // One square with a shine or a fingertip on it is no reason to doubt a cube the rest agree on.
      const fits = worst! < FITS || (worst! < 230 && next! < 80) || (this.checked === reading.cube && third! < FITS);
      const good = fits && !reading.unsure.length;
      // What was seen all fits: only covered squares are left, and those are quicker asked than shown.
      this.most = fits ? 1 : AGAINS;
      if (good && this.last?.cube === reading.cube) { out.reading = reading; out.sure = true; return; }
      this.last = reading;
      if (good) return;
    }
    if (this.redo && now - this.redo.when > PATIENCE) { this.redo = undefined; this.since = now - 2000; }
    if (now - this.since < 2200 || this.redo) return;
    if (this.two && now - this.since < 9000) return;
    if (this.last && (this.agains >= this.most || now - this.first > LONGEST)) { out.reading = this.last; out.sure = false; return; }
    const face = this.worst();
    this.agains++;
    this.asked.push(face);
    this.redo = { face, from: undefined, when: now };
  }
  /** The side whose squares fit worst with everything else, one that hasn't just been asked for if it can. */
  private worst(): Face {
    const r = this.last;
    const score = FACES.map((f, i) => {
      let n = this.asked.includes(f) ? -400 : 0;
      for (let k = i * 9; r && k < i * 9 + 9; k++) { const miss = r.squares[k]![FACES.indexOf(r.cube[k] as Face)]!; n += (miss > 60 ? miss : 0) + (r.unsure.includes(k) ? 150 : 0); }
      return n - (this.named[f]?.sure ?? 0) * 40;
    });
    return FACES[score.indexOf(Math.max(...score))]!;
  }

  private wish(big: Spotted | undefined, held: Held | undefined): Wish {
    if (!this.front) return { do: "show" };
    const { face, known, turns } = this.front;
    const left = this.redo ? [this.redo.face] : FACES.filter((f) => !this.done.has(f));
    if (left.includes(face) && !(this.redo && this.redo.from === undefined && !big)) return { do: "hold", face, hidden: known.looks > 16 ? known.weight.filter((_, i) => known.clear(i) < 0.6).length : 0 };
    if (!left.length) return this.two ? { do: "two" } : { do: "wait" };
    // It goes for one side until that's been seen, however the cube wanders on the way there.
    const need = left.join("");
    if (this.need !== need) { this.need = need; this.tries = 0; }
    const key = `${face} ${need} ${this.redo?.face ?? ""}`;
    const round = around(face, known, turns, this.memory.links, this.named);
    // Someone who goes the other way twice running has their own way round, and it goes along with that. Once is only a slip.
    const went = this.beside && this.beside.face !== face ? this.beside.round.indexOf(face) : -1;
    if (went >= 0) { this.against = went === this.going ? 0 : this.against + 1; if (this.against > 1) [this.going, this.against] = [went as Edge, 0]; }
    if (round) this.beside = { face, round }; else if (this.beside?.face !== face) this.beside = undefined;
    const was = this.way;
    if (was?.key !== key || (!was.way.to && round)) {
      // Turned twice that way with nothing new to show for it: the other way round, then.
      if (was && was.key !== key && !was.way.to && ++this.tries > 2) { this.tries = 0; this.going = this.going % 2 ? 0 : 1; }
      let ahead = left.filter((f) => !this.passed.has(f));
      if (!ahead.length) { this.passed.clear(); ahead = left; }
      const target = was?.way.to && ahead.includes(was.way.to) ? was.way.to : undefined;
      const kept = target && routeTo(face, target, round, this.going);
      const back = (this.going + 2) % 4;
      // Gone past it. Carrying on finds the others first, and comes round to it again.
      const way = kept && (kept.edge !== back || ahead.length === 1) ? kept : wayTo(face, ahead, round, this.going);
      this.way = { key, way, off: 0 };
    }
    this.steady(big, held, round);
    if (this.going !== this.way!.way.edge) [this.going, this.against] = [this.way!.way.edge, 0];
    const kept = nameOf(known);
    const squares = FACE.map((_, j) => (j === 4 ? face : kept[QUARTERS[turns]!.indexOf(j)]!)).join("");
    return { do: "turn", from: face, way: this.way!.way, left, squares, ...(round && { round }), ...(this.redo && { again: this.redo.face }) };
  }
  /** The way to turn it belongs to the cube, not the picture: however it's tilted since, the arrow points at the same side. */
  private steady(big: Spotted | undefined, held: Held | undefined, round: Face[] | undefined): void {
    const w = this.way!;
    if (!held) return;
    if (w.run === held.run && w.toward) {
      const [x, y] = held.pose.axes.reduce<V3>((v, a, i) => plus(v, a, w.toward![i]!), [0, 0, 0]);
      const [a, b] = [Math.abs(x), Math.abs(y)];
      // Only once the cube has been held another way for a while: part way through a turn it's at every angle.
      const edge = Math.max(a, b) < 0.5 || Math.max(a, b) < 1.4 * Math.min(a, b) ? w.way.edge : a > b ? (x > 0 ? 1 : 3) : y < 0 ? 0 : 2;
      w.off = edge === w.way.edge ? 0 : w.off + 1;
      if (w.off > ROLLED) { w.way = { ...w.way, edge }; w.off = 0; }
      return;
    }
    const front = held.sides.find((s) => s.flat === big?.flat);
    if (!front) return;
    const known = w.way.to && round ? round.indexOf(w.way.to) : -1;
    if (known >= 0) w.way = { ...w.way, edge: known as Edge };
    w.off = 0;
    [w.run, w.toward] = [held.run, [times(front.y, -1), front.x, front.y, times(front.x, -1)][w.way.edge]!];
    this.steady(big, held, round);
  }
  private show({ flat, fits, of, turns }: Spotted, face: Face | undefined): Shown {
    // What it has been all along, not what this one look makes of it.
    const kept = of && [...nameOf(of)];
    return { flat, ...(face && { face }), names: fits.map((_, i) => { const c = kept?.[QUARTERS[turns]!.indexOf(i)]; return c && c !== "?" ? (i === 4 && face ? face : (c as Face)) : undefined; }), done: Boolean(of?.done) };
  }

  /** What's known of each side so far, the way it was first held; ? where a square hasn't been seen plainly. */
  soFar(): Partial<Record<Face, { squares: Cube; done: boolean }>> {
    return Object.fromEntries(FACES.flatMap((f) => { const k = this.named[f]; return k ? [[f, { squares: nameOf(k).slice(0, 4) + f + nameOf(k).slice(5), done: this.done.has(f) }]] : []; }));
  }
}
function area(f: Flat): number {
  const c = ([[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]] as const).map(([x, y]) => at(f.map, x, y));
  return c.reduce((n, p, i) => { const q = c[(i + 1) % 4]!; return n + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
}
