export interface Group { moves: string[]; times: number; start: number }

/** A long row of turns the way people learn it: the same few turns over and over told once, with how many times. */
export function groups(moves: readonly string[]): Group[] {
  const out: Group[] = [];
  let loose: string[] = [];
  const flush = (end: number) => { if (loose.length) out.push({ moves: loose, times: 1, start: end - loose.length }); loose = []; };
  for (let i = 0; i < moves.length; ) {
    let best = { size: 0, times: 1 };
    for (const size of [2, 3, 4, 6, 8]) {
      const one = moves.slice(i, i + size).join();
      let times = 1;
      while (i + size * (times + 1) <= moves.length && moves.slice(i + size * times, i + size * (times + 1)).join() === one) times++;
      if (times > 1 && size * times > best.size * best.times) best = { size, times };
    }
    // Twice two turns is easier read as it is.
    if (best.size * best.times >= 6) { flush(i); out.push({ moves: moves.slice(i, i + best.size), times: best.times, start: i }); i += best.size * best.times; }
    else loose.push(moves[i++]!);
  }
  flush(moves.length);
  return out;
}
