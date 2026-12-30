// exa.input: the learner's own words or number, put through the picture.
__EXA_KIT__((exa, { over, fit, safely, post, fields, walking }) => {
  /**
   * exa.input({x, y, w, value, label}, text => …) calls back on every change. With min and max it
   * takes a number: fn gets one inside them, and nothing while what's typed isn't one yet.
   */
  exa.input = ({ x, y, w = 220, value = "", label = "", min, max, length = 80 } = {}, fn) => {
    if (typeof fn !== "function") throw new Error("exa.input needs a function: what the picture does with what they typed");
    if (!label) throw new Error("exa.input needs label: what to type, e.g. \"Your own sentence\"");
    const number = min !== undefined || max !== undefined;
    const box = document.createElement("label");
    box.className = "own";
    box.style.width = `${w}px`;
    Object.assign(box.dataset, { x, y, w });
    const name = document.createElement("span");
    name.textContent = label;
    const field = document.createElement("input");
    Object.assign(field, { type: "text", value: String(value), autocomplete: "off", spellcheck: false });
    if (number) field.inputMode = "decimal"; else field.maxLength = length;
    box.append(name, field);
    over.append(box);
    fit();
    let said = false;
    /** The last number that counted: what the picture is showing. */
    let used = number && Number.isFinite(Number(value)) && value !== "" ? Number(value) : undefined;
    const read = () => {
      if (!number) return field.value;
      const n = Number(field.value.replace(/[,$€£%\s]/g, ""));
      return field.value.trim() && Number.isFinite(n) ? Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n)) : undefined;
    };
    // What isn't a number yet is marked, not quietly passed over.
    const tell = safely(() => { const v = read(); field.setAttribute("aria-invalid", String(v === undefined && !!field.value.trim())); if (v !== undefined) { used = v; fn(v); } });
    field.addEventListener("input", () => {
      tell();
      // That they typed, not what: it may be private.
      if (!said) post({ type: "record", text: `Typed their own into "${label}"` });
      said = true;
    });
    // A number outside the limits shows what was used once they leave it.
    field.addEventListener("blur", () => { const v = read(); if (!number) return; if (v === undefined && used !== undefined) { field.value = String(used); field.setAttribute("aria-invalid", "false"); } else if (v !== undefined) field.value = String((used = v)); });
    const handle = {
      get value() { return read(); },
      set(v) { field.value = String(v); tell(); return handle; },
      show(on = true) { box.hidden = !on; fit(); return handle; },
      at(nx, ny) { Object.assign(box.dataset, { x: nx, y: ny }); fit(); return handle; },
    };
    // Made while a walkthrough has the picture: its first call comes when that hands over, so there always is one.
    let owed = walking();
    fields.push({ first: () => { if (owed) { owed = false; tell(); } }, label, field, tries: number ? [min ?? 0, max ?? 1e6, ""] : ["", "a", "The quick brown fox, 42 times! ".repeat(6).slice(0, length)], set: (v) => { field.value = String(v); field.dispatchEvent(new Event("input")); } });
    if (!owed) tell();
    return handle;
  };
});
