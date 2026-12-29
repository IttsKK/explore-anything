/** A side as the camera picture shows it: like a mirror, its left on the right. */
export const mirror = (squares: string): string => [2, 1, 0, 5, 4, 3, 8, 7, 6].map((i) => squares[i]!).join("");
