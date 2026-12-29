# Composing an Explore Anything visual

Start with what the learner needs to notice. A single live visual can be enough. Use the existing kit or recipe when it already models the subject.

1. Ask `list_kits({component:"Market"})` for a compact example. Plot, Market, Flow and Distribution support composition. The full kind names work too.
2. Send a single JSX string as `visual` on a new `write_step`. Keep the lesson's explanation in `text`. The server parses syntax and builds ordinary scene data. Neither the browser nor the remote agent runs the string.
3. On later steps, reuse the existing scene. Include the control names and readouts you still want. Use `list_kits({authoring:true})` for detailed update and task syntax.

For a venue with 50 seats, let buyers respond to price and hold capacity constant.

```jsx
<Market id="tickets" demand="100-p" supply="50" xRange={[0,100]}
  yRange={[0,100]} xLabel="Tickets" yLabel="Price ($)" ceiling={cap}>
  <Slider name="cap" label="Maximum price" min={10} max={90} value={70} format="$0"/>
  <Output name="gap" property="shortage" label="Fans left out"/>
</Market>
```

A follow-up could start with a binding cap. Ask what happens to the number of fans who want a ticket as the cap rises. Don't predict the gap while showing its value.

```json
{"step":"s2","text":"Raise the cap. What changes first, the number of seats or the number of buyers?","changes":[{"do":"set","values":{"cap":30}}],"controls":["cap"],"readouts":[{"of":"gap","label":"Fans left out"}]}
```

## Authoring boundaries

Each tag maps to a reviewed kit component or part. The kit owns typography, spacing, colors and responsive layout. No event handlers, DOM elements, arbitrary JavaScript, imported code or style overrides. Use literal strings for formulas in Curve and Output. Live numeric attributes accept names and arithmetic with +, -, *, / or **. Literal arrays hold names or numbers.

Keep `visual`, `scene` and `recipe` mutually exclusive. The ordinary scene and changes APIs remain available for advanced features. Revisions can use `revise:true` with changed fields. A revision with visual replaces the full scene definition for that step. To swap a previous step’s component, put `replace="tickets"` on the next root. This removes the previous component and its bindings, keeping its ID unless you specify a new one. Saved workspaces use the same data format as before.

## Extending the vocabulary

In server/src/composition.ts, register a component's supported attributes, allowed child tags, target state arrays and a runnable example. Keep examples independent of learner topics. Exercise the example through the engine and verify that a changed input drives visible state. Prefer kit-owned behavior over more compiler logic. Add a compact guide only when it saves the agent real work.
