export const advancedGuide = `Writes one step of the lesson (or rewrites one: it's marked "Updated" for the learner). Write sequentially. Wait for each success before the next step. For edits send revise:true, text and any other changed fields. Omit recipe on edits.

For one new component, use scene:{kind,state,vary?,measure?}. Define each input or measurement once. Use {"=":"p"} inside state to link it to p. Explore Anything builds controls and readouts. Later steps reuse the scene by id.
- text: the explanation, in one or two short paragraphs, at most 420 characters. This is where you teach; keep chat for a line or two. {name} quotes a lesson value live ("buyers want {qd}"); **bold** for emphasis.
- changes: how the visual changes as the step starts, applied in order, all or nothing:
  {do:"define", values:{p:{value:5, min:1, max:8, label:"Price", format:"$0.00"}}, formulas:{qd:"100 + s - 10*p"}}: numbers the learner can move, and numbers worked out from them.
    A value with play:{} (or play:{seconds, loop}) gets a play button that runs it from min to max over time; anything driven by it becomes a simulation: t:{value:0, min:0, max:6, label:"Time", format:"0.00 s", play:{}} runs in real seconds; an angle with play:{seconds:4, loop:true} turns forever.
  {do:"set", values:{p:6}}: where values start this step. A value may also be an expression over the values before: {t:"flight"}.
  {do:"add", items:[{id, kind, state, display?}]}: components (see list_kits). Any number in their state may be {"=": "formula"} to follow lesson values live: {x: {"=": "qd"}, y: {"=": "p"}}. A field written {"=": "p"} also moves p when the learner drags it.
  {do:"update", patches:[{id, state?, display?}]}, {do:"remove", ids}, {do:"bind", binding}, {do:"unbind", id}.
  The visual at a step is every step's changes up to it, so later steps build on earlier ones by id.
- controls: values to give sliders this step, e.g. ["p"]. readouts: live numbers above the visual, e.g. [{label:"Buyers want", of:"qd", tone:"accent"}].
- task (optional: a try or check where doing it teaches; a step without one is watched):
  {type:"predict", prompt, options:[{label, correct?, feedback, shows?: [overlay]}], reveal: [overlay]}: they commit before seeing; the controls wait until they lock it in. Right: reveal plays. Wrong: that option's shows stays with its feedback until they press "See what happens", then reveal plays.
  {type:"goal", prompt, reach:{of:"qs - qd", to:0, within:2}, snap?:{p:"eqP"}, feedback?}: they work the controls until it holds (or use when:"test over values"). snap settles manual input on the answer. Omit controls for one clear input. For simulated outcomes use when:{component:"id",property:"published.path",op:"gte",value:1} directly. Never guess a threshold on an input. Named goal measurements carry over. [] opts out.
  {type:"choice", prompt, options:[{label, correct?, feedback, shows?: [overlay]}]}: exactly one correct; they retry until right. shows puts a wrong answer's meaning on the visual.
  {type:"estimate", prompt, guess:"d", answer:"range", within:4, reveal?: [overlay], feedback?}: they set a value as their guess (give it a control, and show it on the visual, e.g. a guide at {"=":"d"}), then check; the other controls wait until they do. reveal then plays out the truth beside their guess: {do:"set", values:{t:"flight"}} runs a played value to the end in real time.
  An overlay is {do:"set", values} or {do:"update", patches}. Values an overlay or snap sets glide there, so the visual moves rather than jumps.
- notes: live remarks under the step. For simulation results reuse the goal predicate as the first note’s when, then an unconditional fallback. Never approximate results from slider settings. Example for formulas only, the first whose when holds shows: [{when:"qs > qd", tag:"Surplus", tone:"warn", text:"{qs - qd} unsold"}, {text:"Balanced."}].

For a check, start at a revealing state with set. Use shows to contrast plausible wrong answers with the actual state. Every step should change what's on the visual; a step that only talks belongs in a paragraph of another. If something can't be shown as written you get the exact problems back and nothing changes; warnings say what would teach better. The result lists the components, values and formulas the step leaves, to build on.`;

