import { z } from "zod";

/** The layout grid is always 4 logical columns wide; rows grow as needed. */
export const GRID_COLUMNS = 4;

/** A rectangle on the logical grid. Columns and rows are 1-based. */
export const Region = z.object({
  col: z.number().int().min(1).max(GRID_COLUMNS).describe("Leftmost column, 1–4"),
  row: z.number().int().min(1).describe("Top row, 1 or more"),
  cols: z.number().int().min(1).max(GRID_COLUMNS).describe("Width in columns, 1–4"),
  rows: z.number().int().min(1).max(8).describe("Height in rows"),
});
export type Region = z.infer<typeof Region>;

/** What the AI may send: any subset; the layout engine fills in the rest. */
export const RegionRequest = Region.partial();
export type RegionRequest = z.infer<typeof RegionRequest>;

export interface Size {
  cols: number;
  rows: number;
}
