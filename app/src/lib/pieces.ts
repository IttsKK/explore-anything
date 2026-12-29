/** A recording can be tens of megabytes: sent a few at a time, and written in order. */
export async function inPieces(data: Blob, send: (piece: Blob, first: boolean) => Promise<string>): Promise<string> {
  const size = 3_000_000;
  let path = "";
  for (let at = 0; at < data.size; at += size) path = await send(data.slice(at, at + size), at === 0);
  return path;
}
