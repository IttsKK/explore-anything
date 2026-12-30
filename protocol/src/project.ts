import raw from "./project.json" with { type: "json" };

/**
 * Where Explore Anything lives in public, in one place (project.json; scripts read the same file).
 * `published`: the site and repo are up, so links to them work. Until then nothing offers a link that goes nowhere.
 * `macApp`: a signed Mac app is attached to releases, so setup downloads it. Without it, lessons open in the browser there too.
 */
export const project = {
  ...raw,
  github: `https://github.com/${raw.repo}`,
  install: `npx ${raw.npm} setup`,
};

/** The link that opens a shared lesson in any browser. The lesson is the part after #, which browsers don't send to the site. */
export const playLink = (packed: string): string => `${raw.site}/play/#${packed}`;

/** The packed lesson in a link (or in the text someone pasted around it), if there is one. */
export const packedIn = (text: string): string | undefined => /\/play\/?#([\w-]{20,})/.exec(text)?.[1];
