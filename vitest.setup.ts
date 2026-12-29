import { afterAll } from "vitest";
import { cleanScratch } from "./test/scratch.ts";

// Temp folders tests make are removed once each test file is done.
afterAll(cleanScratch);
