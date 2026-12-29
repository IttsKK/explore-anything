// The prototype page's side of proto.frame (served at /__studio/proto.js).
// Include it with <script src="/__studio/proto.js"></script>, then:
//
//   exa.on((values, info) => draw(values))   // on load and whenever a value changes
//                                            // info: { writable, live, theme }
//   exa.set({ f: 5.6 })                      // the learner dragged something (mid-drag)
//   exa.set({ f: 5.6 }, "set the aperture to f/5.6")   // ... and let go: recorded for the AI
//   exa.publish({ filled: 0.8 })             // a number goals and readouts can check (out.filled)
//   exa.record("pressed the shutter")        // an action that isn't a value
//   exa.signal("fire")                       // tell the other pages on the stage (they act together)
//   exa.onSignal((name) => ...)              // ... and hear theirs
//
// The page gets the lesson window's styles and tokens (var(--exa-accent), fonts, light/dark),
// so it can look like Explore Anything with no setup. Only set values whose info.writable[name] is true:
// the others are driven by a formula, or held until the learner answers a prediction.
(() => {
  const handlers = [], signals = [];
  const up = (msg) => parent.postMessage(msg, location.origin);
  const exa = {
    values: {},
    info: { writable: {}, live: {}, theme: undefined },
    on(fn) {
      handlers.push(fn);
      if (Object.keys(exa.values).length) fn(exa.values, exa.info);
    },
    set: (values, summary) => up({ exa: "set", values, summary }),
    publish: (values) => up({ exa: "publish", values }),
    record: (summary) => up({ exa: "record", summary }),
    signal: (name) => up({ exa: "signal", name }),
    onSignal: (fn) => signals.push(fn),
  };
  window.exa = exa;

  // Borrow the lesson window's styles: same origin, so its tokens and fonts come along.
  try {
    for (const el of parent.document.querySelectorAll('style, link[rel="stylesheet"]')) document.head.prepend(el.cloneNode(true));
  } catch {
    // Opened on its own: no lesson around it.
  }
  const root = document.documentElement;
  root.classList.add("exa");
  const base = document.createElement("style");
  base.textContent = "html,body,html.exa{margin:0;height:100%;background:transparent !important;color:var(--exa-text);font-family:var(--exa-f-ui)}";
  document.head.append(base);

  addEventListener("message", (e) => {
    if (e.origin !== location.origin) return;
    if (e.data?.exa === "signal") return signals.forEach((fn) => fn(e.data.name));
    if (e.data?.exa !== "values") return;
    exa.values = e.data.values;
    exa.info = { writable: e.data.writable ?? {}, live: e.data.live ?? {}, theme: e.data.theme };
    if (e.data.theme) root.dataset.theme = e.data.theme;
    for (const fn of handlers) fn(exa.values, exa.info);
  });
  up({ exa: "ready" });
})();
