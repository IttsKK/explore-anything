# Kit spec: Flow

## 1. Why this kit exists

Many "how does it work?" questions are about a **system**: parts joined by
connections, with something moving between them. A web request goes to DNS and
back, then to a server. Packets hop between routers. Refrigerant goes round a
fridge. A program moves from one state to the next. Commits branch and merge.
No kit can teach these today. `diagram.scene` draws groups of identical items
with patterned links: it has no named boxes, no automatic layout for an
arbitrary graph, and nothing that travels along a link. `math` has no boxes at
all. `sketch` could draw boxes, but the AI would have to place every box in
pixels and animate every move by hand. That's slow, brittle at 420px, and
can't reroute. Flow adds three new things: **automatic, stable graph layout**,
**tokens that travel along routes and are driven by a number**, and
**least-cost routing that recomputes live** when a link is cut or its cost
changes. A second, smaller component adds **time**: a sequence of messages
whose slant shows how long each one takes.

## 2. Topics it unlocks

1. "When I go to a website, what actually happens?" (DNS, then the request, then the page coming back)
2. "How does the internet route a message? What happens if a cable is cut?"
3. "Why does a far-away website feel slow? What's a round trip?" (TCP handshake, latency)
4. "How does a refrigerator keep food cold?" (a cycle that moves heat)
5. "How does the water cycle work?"
6. "How does git branching and merging work?"
7. "What is a state machine?" (a traffic light, a turnstile, a vending machine)
8. "How does a bill become law?" (any process or flowchart with decisions)
9. "How does a card payment get from the shop to my bank?" (money moving between parties)
10. "How does a compiler turn my code into something that runs?" (a pipeline of stages)
11. "How does public-key encryption let two strangers talk privately?" (a message exchange)
12. "How does a heart pump blood round the body?" (two loops through one pump)

## 3. The memorable moment

**You press play, and your request leaves the browser as a small glowing
packet.** It runs along the arrow to the DNS server carrying "Where's
example.com?", and the box lights up as it arrives. It comes back carrying
"93.184.216.34", then races to the web server with "GET /" and returns with
"the page", leaving a lit trail behind it. In the routing lesson the same
packets stream across a mesh of routers. **You click a cable to cut it, and the
very next packet swerves round the gap by another path.**

Everything else serves this: tokens that visibly travel, boxes that light up
when reached, words that change hop by hop, and routes that react.

## 4. Components

### `flow.chart`

- **Draws:** named boxes (nodes) and arrows (edges), laid out automatically,
  plus tokens: small things that travel along routes through the graph. Node
  shapes: `box` (a step or system), `pill` (start/end or a state), `diamond`
  (a decision), `circle` (a router, a commit, a state), `store` (a cylinder:
  a database or tank). The label goes inside, with an optional sub-label (a
  few words) below it, plus an optional live number.

- **State, sketched:**

  ```jsonc
  {
    "nodes": [                             // 1–14
      { "id": "browser", "label": "Your browser",
        "sub": "laptop",                   // optional, hidden first at small sizes
        "shape": "box",                    // box | pill | diamond | circle | store
        "tone": "ink",                     // ink | accent | muted | ok | warn
        "lit": 0,                          // LIVE 0/1: glow, e.g. {"=": "s == 2"}
        "up": 1,                           // LIVE 0/1: 0 = down: dashed, routes avoid it
        "value": 120, "format": "$0" }     // LIVE number shown in the box (optional)
    ],
    "edges": [                             // 0–24
      { "from": "browser", "to": "dns",
        "id": "b-dns",                     // defaults to "<from>-<to>"
        "label": "asks",                   // optional, a few words
        "style": "arrow",                  // arrow | both | line | dashed
        "tone": "muted",
        "lit": 0,                          // LIVE 0/1: highlight (a decision branch taken)
        "up": 1,                           // LIVE 0/1: 0 = cut: a gap, warn tone, routes avoid it
        "cost": 1 }                        // LIVE: for least-cost routes; shown when display.costs
    ],
    "tokens": [                            // 0–6
      { "id": "req",
        "route": ["browser", "dns", "browser", "server", "browser"],
        // OR "from": "a", "to": "f": the least-cost path over working links, recomputed live
        "at": 0,                           // LIVE: hops travelled. 2.5 = halfway along hop 3
        "label": "packet",                 // constant words, or…
        "labels": ["Where's example.com?", "93.184.216.34", "GET /", "the page"],  // one per hop
        "shape": "packet",                 // dot | packet (pill with words) | tag (flag beside a node)
        "tone": "accent",
        "count": 1, "gap": 0.5,            // a stream: count tokens, gap hops apart (1–8)
        "repeat": false,                   // keep sending: closed routes circulate, open ones resend
        "trail": true }                    // edges already travelled stay lit
    ],
    "shown": 3,                            // LIVE: how many nodes are drawn, in list order
    "layout": "flow",                      // flow (layered) | ring (a cycle, in list order)
    "direction": "auto"                    // auto | right | down
  }
  ```

  Three fields make a good picture: `nodes` with `id` and `label`, `edges`
  with `from` and `to`. Add one token with a `route` and a live `at` and it
  comes alive.

- **Live:** numbers only, so everything that should move is a number:
  - `tokens.*.at` renders straight from state every frame. The token sits on
    the actual edge curve, at that fraction of the hop, measured by arc length.
    It is the main animation: a played value (`play`, fine `step` such as
    0.01) makes it travel. A negative `at` means not sent yet: the token isn't
    drawn, so a lesson can hold a second token back until a reveal or an
    answer sends it. Past the end, it waits at the last node (or wraps if
    `repeat`).
  - `labels` is how words change with a number: the words shown are
    `labels[floor(at)]`. They cross-fade at each hop boundary (about 150ms,
    CSS) rather than popping.
  - Reaching a node lights it. The glow is full while the token is there,
    and fades as the token travels the next hop. With `trail`, every edge
    already travelled stays accent-tinted, and the newest hop is the
    strongest. All of this is worked out from `at` each frame. No timers, so
    it stays exact while scrubbing and never moves on its own.
  - `shown` is a whole count. Each new node lands (`land`) in accent, and
    its incoming edges draw in after it. The view pans so the visible part
    stays centred, and earlier boxes glide to make room (the handshake
    benchmark). Edges draw only once both their ends are shown. Tokens and
    trails are hidden on hops whose ends aren't shown yet. `shown` below 1
    still draws the first node, so the chart is never empty.
  - `lit` and `up` are on/off: 0.5 or more counts as on. Formulas with
    comparisons make them follow a value, e.g. `{"=": "state == 2"}`. A change
    transitions by CSS (glow fades in, a cut edge's gap opens over 300ms),
    never pops.
  - `value` renders each frame in `--exa-f-num`, tabular, formatted by `format`.
  - `cost`: a change that alters a least-cost route is structural. Tokens
    already on a hop that left the route fade out where they are (lost in
    transit, a short warn flash). The next token sent takes the new path.
    Nothing teleports.

- **Learner can:**
  - **Drag a token** along its route when its `at` is a bare value name
    (`{"=": "t"}`). The pointer is projected onto the route, and
    `ctx.change({ "tokens.req.at": … })` is called every frame. On release
    the summary reads, e.g., "Moved the request to the DNS server (hop 1 of 4)".
    It looks draggable: a ring on hover, `grab` cursor.
  - **Click an edge or node to toggle `up`** when its `up` is a bare value
    name. It's marked clickable: a small ringed handle at the edge's midpoint
    (or the node's corner), pointer cursor, and a thicker edge on hover. The
    summary reads "Cut the cable between R2 and R4; packets now go via R3
    (cost 5)". Every toggle is also reachable from the keyboard: Tab focuses
    it, Enter toggles it.
  - Every one of these inputs can equally be driven by the lesson.

- **Publishes:** `shown`; `nodes.*.reached` (1 once a token has arrived
  there); `nodes.*.up`; `edges.*.up`; `tokens.*.hop` (whole hops done);
  `tokens.*.hops` (route length); `tokens.*.arrived` (0/1);
  `tokens.*.routed` (1 if a from/to route exists, 0 if every path is cut);
  `tokens.*.cost` (the route's total cost, or null).
  **Inputs:** `shown`, `tokens.*.at`, `nodes.*.lit`, `nodes.*.up`,
  `nodes.*.value`, `edges.*.lit`, `edges.*.up`, `edges.*.cost`.

- **Layout and motion (the hard part):**
  - **Engine.** `flow` runs dagre's layered layout on the **whole declared
    graph**, including nodes not yet `shown`. Revealing nodes never reorders
    anything. Only the camera pan and spacing glide. `ring` places nodes
    round an ellipse that fits the panel, in list order, starting at the top
    and going clockwise. Edges between neighbours follow the ring as arcs, and
    others cut across as chords.
  - **Direction.** `auto` lays out both left-to-right and top-to-bottom, then
    keeps the one with the larger fit scale. Hysteresis keeps the current one
    unless the other fits at least 15% better, so a later update doesn't flip
    it for a marginal gain. In practice: wide panels go right, tall narrow
    ones go down.
  - **Fit, in order of preference:** (1) full size, with spacing stretched to
    use spare room up to a cap; (2) compact: sub-labels and edge labels on
    non-lit edges hidden, padding tightened, labels wrapped to two lines;
    (3) scale down, but never below 0.85, so 13px labels stay at 11px or
    more. Whatever it picks, nothing leaves the frame. (Wrapping a long chain
    onto a second band is out of scope for v1. The 420px case relies on
    `direction: auto` choosing `down`.)
  - **Stable identity.** Nodes, edges and tokens are keyed by id, never by
    position in the array. Updates replace arrays whole (patches merge
    shallowly), so a resent array with one new node relays out. Then every
    node that stays glides to its new place (about 480ms, the diagram
    `Glide` pattern). Edge paths are resampled to a fixed number of points so
    they glide with their boxes. New nodes land after the glide. Removed ones
    shrink and fade. Nothing redraws.
  - **First draw:** boxes land in list order, then edges draw in, then labels
    fade in, then tokens appear (offsets from `ctx.enterDelay`, `BEAT`).
  - **Labels:** node labels are inside their box (sized to the text, min 56
    px, max 150px). Edge labels sit in the space dagre reserves for them. A
    token's words ride just above it with a `--exa-stock` halo, and flip to
    below when that would cover a node label.
  - **Edge drawing:** smooth curves through dagre's bend points, round caps.
    A two-way pair (a→b and b→a) is drawn as two parallel curves offset apart.
    `both` draws one line with two heads. A self-loop (state machines) is a
    small arc on the side away from the flow.

- **Honesty (model statement):** "Boxes and arrows show what connects to what,
  not distances or sizes. A token moves one hop per unit of its value, the
  same pace for every hop; real links differ in speed and delay. Least-cost
  routes are the cheapest path over working links, the way routers inside one
  network choose (link-state routing such as OSPF). Routing between networks
  on the real internet (BGP) also follows business policy, and real traffic
  queues, drops and retries in ways this doesn't show."

### `flow.sequence`

- **Draws:** two to five actors as columns, each with a name at the top and a
  thin lifeline down. Messages run between the actors as arrows, top to
  bottom in order. An arrow's **downward slant shows how long it takes**, so
  a far server makes steep arrows. A message to itself is a short loop (local
  work, "renders the page"). A playhead line marks "now", with the elapsed
  time beside it. Optional marks are dashed time lines, such as "Your guess"
  or "Timeout".

- **State, sketched:**

  ```jsonc
  {
    "actors": [{ "id": "you", "label": "Browser", "tone": "ink" }],     // 2–5
    "messages": [                                                         // 1–12
      { "from": "you", "to": "server", "label": "SYN",
        "id": "syn",                       // optional, for inputs
        "style": "arrow",                  // arrow | reply (dashed, for answers)
        "takes": 50,                       // LIVE: how long it takes, in `unit`s (default 1)
        "tone": "ink" }
    ],
    "at": 2.5,                             // LIVE: playhead, in messages. 2.5 = message 3 halfway
    "unit": "ms",                          // words for the time scale
    "marks": [{ "time": 300, "label": "Your guess" }]  // LIVE time, dashed line across
  }
  ```

- **Live:**
  - `at` renders each frame. Delivered messages are solid. The one in flight
    draws from its sender up to a packet at its tip. Later ones aren't drawn.
    A played `at` is the whole exchange happening, and the clock beside the
    playhead counts up.
  - `takes`: the arrows re-slant every frame as it changes. The time scale
    fits the total (and every mark) to the height and follows the change
    smoothly. Dragging a "distance" slider visibly tilts every arrow and
    pushes the last one down.
  - `marks.*.time` slides along the time axis as its value changes. A guess
    slider moves the "Your guess" line live.

- **Learner can:** drag the playhead up and down to scrub `at` when it's a
  bare value name. Summary: "Moved to message 3 of 6 (SYN-ACK), 150 ms".
  Keyboard: arrow keys step one message.

- **Publishes:** `at`; `delivered` (whole messages done); `elapsed` (time up
  to the playhead); `total`. **Inputs:** `at`, `messages.*.takes`,
  `marks.*.time`.

- **Layout:** columns are evenly spaced across the width, and each name wraps
  to two lines within its column. Time runs down at a scale that fits the
  total. Each message keeps at least 24px of vertical room for its label, so
  zero-time messages don't stack. Where that forces it, the model statement
  says so. Labels sit above the middle of their arrow, with a halo, and may
  run past short spans.

- **Honesty:** "Messages happen one after another. Each arrow's slant is the
  time it takes to arrive. Real exchanges often overlap, and real delays vary
  from one message to the next; this shows a typical case."

### `flow.distribution`

- **Draws:** a pool as a bar along the top, split into one slice per
  recipient, and a column per recipient below. With `rounds`, a hub ("Shops")
  sits between them. Dots carry money: from each slice to its column (the
  hand-out), then in each round from every column, through the hub, to the
  columns that earn it. Each column fills with "new" money (accent) and what
  it keeps (its tone). All columns share one scale.
- **State:** `pool`, `label`, `recipients[]` (`id`, `label`, `share` weight,
  optional `spend` 0–1, `earns` weight, `tone`), `rounds` 0–10, `spend`
  (default 0.8), `at` (hops: 0 = all in the pool, 1 = handed out, 1 + k =
  after round k; omit for the end), `via`, `kept`, `format`.
- **Live:** every number. `at` renders straight from state; its pure model
  (`distribution/model.ts`) conserves the pool in every frame: pool left +
  held + in transit = pool. Amounts leave a source as their dot sets off and
  land as it arrives. Fields that a step sets (not live) glide over 520ms,
  so a step that jumps `at` plays the flights out.
- **Learner can:** drag a divider on the pool bar (shown where a share is a
  bare value, or p beside 100 − p) to change the split. Arrow keys move it
  by 5%. Summary: "Set the split: Low-income 70%, High-income 30%; $412
  received in all after 4 rounds".
- **Publishes:** `at`, `round`, `left`, `total`, `spent`, `multiplier`,
  `end`, `limit` (pool + spend·a ÷ (1 − spend·earns); null if nothing
  leaks), and `recipients.<id>.share|holds|received`.
- **Not shown:** rates that change from round to round, prices, taxes,
  imports, or lags that differ between recipients.

### Manifest

`goodFor`: "how a system works: parts and what flows between them",
"websites, networks and routing", "cycles (a fridge, the water cycle)",
"processes, flowcharts and decisions", "state machines", "git branches",
"message exchanges and round trips".
`teaching`: "For how a system works, use a flow chart (flow.chart): name the
parts, join them, and send tokens along routes with one played value (fine
step, e.g. 0.01) so the learner watches things travel. Give a token `labels`,
one per hop, so its words change on the way." Then, because a
lesson about a fridge once opened on two boxes of six, three frozen dots and a
prediction that hid the play button, and explained nothing:
"The chart must make sense standing still … draw the whole system from the
first step, with what the learner reasons from on it … keep the answer off
it: the token or lit edge that settles the question goes in the reveal. Use
`shown` only to add a part the step's text introduces." "Move everything that
flows together on one played value." "Keep each step to one idea in a sentence
or two (about 35 words), so the text, the question and its options fit
without scrolling." Use
flow.sequence when timing matters (round trips, handshakes).

## 5. Example lessons (the acceptance tests)

Written as JSON in `kits/flow/examples/` during the build, and checked with
`pnpm lesson check`.

1. **`website.json`: "What happens when you open a website"** (chart + sequence)
   - The chart is browser, DNS resolver and web server, with a `req` token
     whose `labels` are the four messages; `shown` steps 1 → 3 as the step
     opens.
   - **Predict:** "Before it can ask for the page, who does your browser talk
     to first?"
     - Wrong pick ("The web server"): its `shows` sends a held-back warn
       token (`at` from −1 to 1) straight to the server, carrying
       "example.com?". It arrives, the server has no answer, and its label
       becomes "?".
     - Right pick: the reveal plays `at` 0 → 4. **This is the memorable
       moment.**
   - Next step, the sequence: browser and server, with TCP SYN / SYN-ACK /
     ACK, then GET and the page. Each `takes` is `{"=": "d"}`, the one-way
     delay.
   - **Estimate:** "The server is 80 ms away. How long until the page
     arrives?" The guess slider drives `marks[0].time`. The reveal plays `at`
     to the end, and the arrows run past or short of the learner's line.
   - Then they drag `d` from 10 to 150, and every arrow tilts (a visible move,
     not a swap).
2. **`internet-route.json`: "How the internet routes a message"** (chart, `from`/`to`)
   - Six routers between Home and Server. Each edge has a `cost`, and a
     cuttable `up` bound to values `c1`…`c3`.
   - A packet stream (`count: 3`, `repeat`) driven by a looping played value.
   - **Predict:** "Which one cable could you cut to stop the messages
     getting through?" Each option's `shows` cuts that cable.
     - Wrong picks: the packets visibly reroute and keep arriving.
     - The right pick (the only bridge): they stop, `routed` = 0, "No route".
   - **Goal:** "Make the packets go through R5 by changing the cost of the
     R2–R4 link." The path swings over when the cost passes the alternative.
3. **`fridge.json`: "How a fridge keeps food cold"** (chart, `ring`)
   - Compressor → condenser → expansion valve → evaporator, as a ring.
   - A stream of 6 tokens circulates (closed route, `repeat`), with
     per-hop `labels`: "hot gas", "warm liquid", "cold spray", "cool gas".
   - The evaporator has `sub` "inside the fridge" and a live `value`
     temperature.
   - **Choice:** "Where does the heat from your food leave?" Wrong answers
     `lit` the box they named, in warn, with feedback.
   - A later step adds the "food" and "kitchen air" nodes, resending the
     array. The ring glides to make room, and the new nodes land.

Between them: both components, `flow` and `ring`, routes and least-cost
paths, `shown`, `labels`, `repeat`, `up`, `cost`, `marks`, a predict and an
estimate whose wrong answers show on the visual, and a glide between steps.
Git branching and a state machine are covered by gallery states and tests (see
section 6). The builder may swap the fridge lesson for git if it plays better.

## 6. Edge cases (each becomes a unit test or a gallery/play-test state)

- **Routes:**
  - A route hop with no edge between its two nodes (in either direction) is
    rejected: "No edge between dns and server; add one, or change the route".
  - Unknown ids are rejected with the list of node ids.
  - `route` and `from`/`to` together, or neither, are rejected with what to
    do.
- **No path:** every route from `from` to `to` is cut. The token waits at
  `from` in warn with "No route". It publishes `routed: 0` and
  `cost: null`, and it lands again when a link comes back.
- **Ties** in least cost are broken by edge list order, deterministically,
  so the route doesn't flicker between equal paths.
- **A route changes mid-flight** (cost or cut). In-flight tokens on dropped
  hops fade out as lost. No token jumps.
- **`at` extremes:** negative means hidden. Exactly an integer means sitting
  on a node. Past the end, the token sits at the last node, or wraps if
  `repeat`. A huge value with `repeat` is reduced modulo the route length.
- **A played `at` with a coarse `step`** (1) teleports the token from node to
  node. The `at` description tells the AI to use a fine step. `pnpm lesson
  check` should warn about it (see the report).
- **`shown`:**
  - 0 still draws node 1.
  - Above the node count, it draws everything.
  - A token or trail on a hop whose ends aren't shown is hidden.
  - An edge appears only with both ends shown.
- **Graph shapes:**
  - Cycles in `flow` (dagre reverses back edges, which then curve round the
    outside).
  - Self-loops, two-way pairs and parallel duplicate edges (rejected:
    "Two edges from a to b; give one 'both' or a different label").
  - Disconnected parts sit side by side.
  - A single node.
  - Fourteen nodes in one chain at 420 wide (goes `down`, compact).
  - A wide fan-out (one node to 8).
- **Labels:**
  - 24-character labels (the max) wrap to two lines.
  - Long token words on a short hop.
  - Edge labels on crossing edges.
  - At compact sizes, sub-labels hide first, then edge labels on edges that
    aren't lit.
- **Tokens:**
  - Six tokens with streams of eight crowd one edge, so tokens on the same
    spot offset slightly and never stack exactly.
  - A `tag` token (a git branch pointer) moves between commits, and its flag
    glides with it.
- **Git state:** circle commits laid out right, a feature branch, a merge
  commit with two parents, and `main` and `feature` tags whose `at` move.
  It should read as a straight main line with the branch beside it.
- **State machine:** pill states in a ring, labelled transitions including
  a self-loop, and the current state `lit` by `{"=": "s == k"}`.
- **Sequence:**
  - All `takes` 0 (evenly spaced, untimed).
  - One huge `takes` (the others are squeezed, but labels keep 24px).
  - A mark beyond the total (the axis extends to show it).
  - A self-message mid-flight.
  - Five actors at 420 wide with two-line names.
  - `at` past the end.
- **Window:** resizing flips the direction at once with no animation. Check
  880×620 and 420×720, light and dark, and reduced motion (tokens still
  follow values; layout changes land at once).

## 7. Not in scope

Build order (spec review): `flow.chart` first, with all three example lessons
passing every gate; then `flow.sequence`. Quality over breadth: a feature that
can't be made clean in every state is cut and listed in the report, not
shipped rough.

- Placing boxes by hand, or freeform shapes and icons: that's `sketch`.
- The learner drawing or editing the graph (adding nodes or edges).
- Graphs above 14 nodes, nested groups or swimlanes, and UML or BPMN notation.
- Physical flow quantities (pressure, current, flow rate): that's `circuit` or
  `physics`. Flow shows what goes where, not how much.
- Network simulation: congestion, queues, packet loss rates, TCP windows,
  BGP policy.
- Messages that overlap in time in `flow.sequence`, and more than one
  playhead.
- Geographic placement: that's `map`.

## 8. Library

- **[@dagrejs/dagre](https://github.com/dagrejs/dagre)** (MIT, small,
  synchronous, maintained by the dagrejs org) for the layered layout. It
  gives:
  - ranks and crossing-minimised order;
  - coordinates that straighten long chains (Brandes–Köpf), which is what
    makes a git main line straight;
  - bend points for edges that span ranks;
  - space reserved for edge labels.

  We restyle its output and own the motion.
- **`@dagrejs/graphlib`** (dagre's own graph library, MIT) provides
  `alg.dijkstra` for least-cost routes. We don't hand-roll shortest paths.
- **Why not elkjs:**
  - Its model-order option would help stability.
  - But it's EPL-2.0, about 1.5 MB, and asynchronous.
  - We get stability another way: lay out the whole declared graph once,
    reveal with `shown`, and glide on relayout.
  - Fallback: if dagre's ordering proves unstable on resent arrays in
    testing, switch to elkjs with `considerModelOrder`.
- **No library for:**
  - the `ring` layout and `flow.sequence` layout (plain geometry);
  - point-at-arc-length on the sampled edge polylines. This is pure
    TypeScript, so a token's position is unit-tested without a DOM.

## 9. Changes made during the build

Small changes where the spec as written didn't work, or left something open.

- **Who can click and drag.** Cutting a link, downing a node, dragging a token
  and dragging the playhead are allowed when the field is live *and* a bare
  lesson value (`ctx.isLive(path) && ctx.writable(path)`), not "whenever it's
  a bare value name" checked by the kit itself.
- **`labels` may hold one extra entry**, shown once the token arrives (the
  blind request's "?" in website.json).
- **An open repeating token is a steady stream**, one packet every `gap` hops,
  and `count` is ignored for it. A closed repeating route (`route` starting
  and ending at the same node) wraps round instead, `count` tokens spread
  evenly.
- **Tokens pass under the boxes.** Between one hop and the next a token is
  hidden for 14% of a hop while it crosses the node, so it never sits on top
  of a name.
- **A stream's words ride on its first token only**, so six packets don't
  carry six copies of the same chip.
- **Ring satellites.** In a `ring`, a node with a single link (food beside
  the evaporator) sits just outside the ring by its node, rather than taking
  a place on the circle.
- **Scale can go below 0.85** when nothing else fits a narrow window (a
  14-node graph at 420px). The gates don't catch scaled-down SVG text.
- **A from/to token with no route** sits beside its start node, in warn,
  saying "No route".
- **Short edge words** (a cost of 3 characters or fewer) sit beside the line,
  and the layered layout doesn't reserve room for them; longer words get
  room of their own.
- **Sequence: room for words comes above an arrow.** A message's arrow falls
  by exactly its time. When that is less than the 24px each message keeps,
  the rest of the room sits above the arrow, for its words, and no time
  passes there; the model statement says so. The packet waits at the sender
  while the playhead crosses that room. This keeps zero-time messages flat (untimed
  sequences read as a classic diagram) and keeps a short delay visibly
  shallower than a long one.
- **Sequence: the time axis has hysteresis.** It fits the total and every
  mark, grows at once, and eases back in only once the exchange is under
  half of it. Without this, refitting to the total every frame made every
  delay look identical, and "drag d and every arrow tilts" couldn't happen.
  website.json's last step adds a "One second" mark so the axis stays put
  while d moves from 10 to 150.
- **Sequence: actor names may take three lines at 11.5px** when two lines
  at 13px don't fit the column (five actors at 420px). The clock sits left
  of the first lifeline rather than in a fixed strip, so columns get that
  width back.
- **Sequence: mark words pick a clear spot**: at either end of the line,
  above or below it, whichever crosses the fewest arrows and words.
- **website.json: ACK and GET are one arrow** ("ACK, GET /"). Messages here
  can't overlap, and in practice the request goes right behind the ACK, so
  two separate arrows would double count a one-way trip: the page arrives
  after four one-way trips, 320 ms at 80 ms.
