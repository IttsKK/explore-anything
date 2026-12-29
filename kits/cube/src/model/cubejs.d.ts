declare module "cubejs" {
  export default class Cube {
    static initSolver(): void;
    static fromString(facelets: string): Cube;
    static random(): Cube;
    solve(maxDepth?: number): string;
    asString(): string;
  }
}
