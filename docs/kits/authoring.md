# Add a strong lesson or kit

## Choose the smallest useful addition

If a component already fits but search misses it, add learner vocabulary to its manifest’s `aliases`. For a reusable interaction made with existing components, ship a recipe. Add a kit when the interaction needs new rendering, state or a trusted model, such as a cube solver. Keep device access in a host adapter.

## Author a scene through MCP

Use one `write_step` call to describe the model, the inputs learners can vary and the results they should see. Here the kit computes the market price and shortage. The second step can change the ceiling without rebuilding the graph.

```json
{
  "step": "s1",
  "text": "Coffee normally sells for $4. A price ceiling limits what a shop can charge. Lower the cap below $4 and watch the gap between orders and available cups.",
  "scene": {
    "id": "coffee",
    "kind": "math.market",
    "state": {
      "demand": {"q": "14 - 2*p"},
      "supply": {"q": "2*p - 2"},
      "ceiling": {"=": "cap"},
      "xRange": [0, 14],
      "yRange": [1, 7],
      "xLabel": "Cups per hour"
    },
    "vary": {"cap": {"label": "Price ceiling", "value": 5, "min": 1, "max": 6, "format": "$0.00"}},
    "measure": {
      "actual": {"property": "price", "label": "Price", "format": "$0.00"},
      "gap": {"property": "shortage", "label": "Unfilled orders", "format": "0.0 cups"}
    }
  }
}
```

- `vary` accepts ordinary lesson values. For named alternatives such as `{"choices":["Air","Vacuum"]}`, the default is a zero-based toggle for two options or a selector for more.
- `measure` accepts a numeric property published by the scene or a formula such as `{"expr":"3*p","label":"Total","format":"$0.00"}`. Use component predicates to check kit outputs, since they arrive after the visual loads.
- Use a separate step for each trial. With a played value named `t`, pass `run:"t"` and set the changed condition in `changes`. Explore Anything starts at the minimum with the play control available. Use `controls` explicitly to add other inputs.
- A goal can inherit relevant controls and the target measurement from the preceding step in the same chapter. Empty lists suppress inference. Estimates get a control for the guess.
- For copy edits send `revise:true`, the step ID and updated text. Omitted fields stay intact. Supplied lists replace the whole list. A normal write still replaces a step.
- `scene` expands in the MCP server. For multiple components, portable recipe files or direct engine calls, continue using `changes`. The engine saves expanded steps so a replay needs no agent.

## Install a local recipe

A recipe directory contains `step.json`, one standalone step draft, and `recipe.json`, its search metadata. For example, extract the first step from the linked motion example with the following commands from the repo root.

```sh
dir=$(mktemp -d)
node -p 'JSON.stringify(require("./kits/sketch/examples/linked-motion.json").steps[0])' > "$dir/step.json"
cat > "$dir/recipe.json" <<'JSON'
{
  "id": "linkage-demo",
  "version": "1.0.0",
  "use": "Show two parts moving together under one control.",
  "terms": ["linkage", "mechanism"],
  "requires": ["sketch.drawing"]
}
JSON
pnpm --filter @explore/server build
node server/dist/server.mjs install-recipe "$dir"
```

Use a temporary `EXPLORE_HOME` for experiments. The default is `~/.explore-anything`. Installation checks dependencies and engine warnings, then writes a versioned body and replaces the index. Change the version when the body changes. Restart the MCP server to refresh search. The installer accepts local JSON only. Review accuracy and playtest the scene before distribution.

Search with `list_kits({query: "How does a linkage work?"})`. Inspect `list_kits({recipe: "linkage-demo"})` for control ranges and item IDs. Pass `recipe` alongside `step` and fresh `text` to `write_step`. Supplied changes append, other supplied fields replace defaults. Apply the recipe once, then reuse its IDs. Saving preserves expanded data. Reopening still requires the component kits.

## Improve a question

1. Ask what the learner should see change. For a heating loop, show the exchanger and the hot and cool paths. Use a graph when its relationship matters.
2. Start with a short lesson in the appropriate kit's `examples/` directory. Use the [Sketch examples](../../kits/sketch/examples/) as templates. Each JSON file contains a title, plan and one draft per step. Keep grades and readouts tied to the same state.
3. Run `pnpm lesson check kits/sketch/examples/your-lesson.json`. Then run `pnpm playtest --lesson kits/sketch/examples/your-lesson.json --narrow` with the dev app running. Review initial and changed states in Studio and try a plausible wrong action. Add `--dark` for a separate dark run.
4. Add one independent expectation. For example, the boiler exercise accepts one whole-degree setting. Its [test](../../test/kits/lesson-outcomes.test.ts) checks every setting using the actual lesson runtime.
5. Add the learner's question and a stable ID to [coverage.json](coverage.json). Run a targeted fresh trial with `TAG=before MAX_RUNS=1 node scripts/coverage.mjs question-id`. Repeat with a different tag after a change. Reports and contact sheets go to `.coverage/`. A report counts generation and rendering, while the review below records lesson quality.

Use `list_kits({ kinds: ["sketch.drawing"], topic: "path" })` for one shape schema. Agents discover reusable moves through `list_kits({ technique: "connected-parts" })` and `list_kits({ technique: "linked-motion" })`. If an example demonstrates a transferable technique, link its smallest complete step in [techniques.ts](../../server/src/techniques.ts). Keep polished domain examples in the kit's own folder.

## Review a change

Run `pnpm kit:check sketch` for a complete kit report. The fast variant skips lesson playtests and shows a partial result. Reports become stale as soon as relevant input files change. Use saved examples for renderer changes and reserve fresh generation for changes that affect authorship.

For a matched generation comparison, use the same named model and question IDs. Judge contact sheets and exercise any key interaction. Save one JSON review alongside each report, with the report filename relative to the review and the fingerprint copied from that report.

```json
{
  "report": "candidate-report.json",
  "fingerprint": "copy the run fingerprint here",
  "scores": {
    "question-id": {
      "relevance": 2,
      "legibility": 2,
      "truth": 2,
      "interaction": 1,
      "teaching": 2,
      "note": "The cutaway shows the return path. Crossing the threshold changes the droplets. The slider needs a clearer label."
    }
  }
}
```

Score each dimension from 0 (failed) to 2 (strong). Run `node scripts/coverage-compare.mjs .coverage/before-review.json .coverage/after-review.json` to flag previously passing questions that now fail. Incomplete generations count as failures. Keep approved review files with a stable baseline and preserve their original reports.
