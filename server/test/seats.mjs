/** A small scene with a slider, a button and a measurement, for tests and scripts/live-check.mjs. */
export const seats = {
    text: "Press **Send** and count who is served.",
    live: {
      code: `const seats = 6, people = [];
for (let i = 0; i < seats; i++) exa.rect({x: 60 + i*66, y: 70, w: 44, h: 44, r: 10, fill: "surface", stroke: "axis", width: 1.5});
const crowd = exa.group({});
function reset() {
  people.splice(0).forEach(p => p.remove());
  for (let i = 0; i < exa.v.fans; i++) people.push(exa.circle({in: crowd, x: 60 + (i%12)*34, y: 240 + Math.floor(i/12)*34, r: 10, fill: "muted"}));
  exa.out({left: 0});
  exa.status("");
}
exa.on("fans", reset);
exa.button("Send", async () => {
  const from = people.map(p => ({...p.props}));
  await exa.tween(0.8, k => people.slice(0, seats).forEach((p, i) => p.set({x: exa.lerp(from[i].x, 82 + i*66, k), y: exa.lerp(from[i].y, 92, k), fill: "accent"})));
  const left = Math.max(0, people.length - seats);
  exa.out({left});
  exa.status(left ? left + " had to turn back" : "Everyone got in");
}, {primary: true});`,
      vary: { fans: { value: 14, min: 2, max: 36, step: 1, label: "Fans" } },
      measure: { left: { label: "Turned away", format: "0" } },
    },
  };
