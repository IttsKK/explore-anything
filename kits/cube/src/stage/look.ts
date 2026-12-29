/** What people choose once and expect to stay: how far a press goes, how fast, and whether they try each piece before seeing the turns. Kept by the window, not the lesson. */
export interface Prefs { press: "1" | "2" | "3" | "all"; speed: 0 | 1 | 2; help: "try" | "turns" }
const KEY = "exa:cube";
interface Saved { prefs?: Partial<Prefs>; cube?: string; when?: number }
function load(): Saved {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Saved; } catch { return {}; }
}
function store(patch: Saved): void {
  try { localStorage.setItem(KEY, JSON.stringify({ ...load(), ...patch })); } catch { /* A window that keeps nothing still works. */ }
}
export function prefs(): Prefs {
  const p = load().prefs ?? {};
  return { press: ["1", "2", "3", "all"].includes(p.press as string) ? p.press! : "1", speed: [0, 1, 2].includes(p.speed as number) ? p.speed! : 1, help: p.help === "turns" ? "turns" : "try" };
}
export const savePrefs = (p: Prefs): void => store({ prefs: p });
/** The learner's own cube, as they last left it, so a second lesson needn't scan again. */
export const saveCube = (cube: string): void => store({ cube, when: Date.now() });
/** They've turned it on their own since, so it isn't that any more. */
export const forgetCube = (): void => store({ cube: "", when: 0 });
const FRESH = 3 * 3600e3;
export function lastCube(): string | undefined {
  const { cube, when = 0 } = load();
  return cube?.length === 54 && Date.now() - when < FRESH ? cube : undefined;
}
