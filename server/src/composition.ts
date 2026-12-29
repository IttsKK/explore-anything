import { parseExpression } from "@babel/parser";
import { Name, StepInput } from "@explore/protocol";
import { expandScene, Scene } from "./scene.ts";

// Parse syntax only. No eval, transpilation, imports, callbacks or DOM access.
// Live expressions are data for Explore Anything's existing bounded expression evaluator.
type Element = Pick<Extract<ReturnType<typeof parseExpression>, { type: "JSXElement" }>, "openingElement">;
type Props = Record<string, unknown>;
const components = {
  Counts: {
    kind: "diagram.scene",
    props: "",
    children: { Group: ["groups", "id count layout columns shape tone label filled"] },
    example:
      '<Counts><Slider name="people" min={10} max={50} value={30} step={1} label="Applicants"/><Group shape="person" count={people} filled={10} label="10 places"/><Output name="waiting" expr="people-10" label="Waiting"/></Counts>',
  },
  Plot: {
    kind: "math.plot",
    props: "xRange yRange xLabel yLabel xCategories yCategories",
    children: {
      Curve: ["functions", "expr label tone dashed domain"],
      Point: ["points", "id label x y on draggable trace tone"],
      Guide: ["guides", "x y label"],
      Area: ["areas", "fn between from to label tone showValue"],
      Note: ["notes", "x y text tone"],
    },
    example:
      '<Plot xRange={[0,10]} yRange={[0,20]}><Slider name="rate" label="Rate" min={1} max={2}/><Curve expr="rate*x" label="Cost"/><Point x={5} on={0} label="Five units"/></Plot>',
  },
  Market: {
    kind: "math.market",
    props: "demand supply ceiling xRange yRange xLabel yLabel ceilingLabel",
    children: {},
    example:
      '<Market demand="100-10*p" supply="10*p" xRange={[0,100]} yRange={[0,10]} ceiling={cap}><Slider name="cap" min={1} max={9} value={7} label="Price cap"/><Output name="gap" property="shortage" label="Shortage"/></Market>',
  },
  Distribution: {
    kind: "flow.distribution",
    props: "pool label at rounds spend",
    children: {
      Recipient: ["recipients", "id label share spend earns tone"],
    },
    example:
      '<Distribution pool={100} label="Budget"><Slider name="a" min={0} max={100} value={60} label="Today"/><Recipient label="Today" share={a}/><Recipient label="Later" share={100-a}/></Distribution>',
  },
  Flow: {
    kind: "flow.chart",
    props: "layout",
    children: {
      Node: ["nodes", "id label icon sub shape tone value format"],
      Edge: ["edges", "id from to label style tone"],
      Token: ["tokens", "id route at label tone"],
    },
    example:
      '<Flow><Node id="a" label="Source"/><Node id="b" label="Receiver"/><Edge from="a" to="b"/><Token route={["a","b"]}/></Flow>',
  },
} as const;

export const componentNames = Object.keys(components);
export function componentHelp(name: string) {
  const entry = Object.entries(components).find(([tag, c]) => name === tag || name === c.kind);
  if (!entry) return;
  const [tag, c] = entry;
  return {
    tag,
    kind: c.kind,
    example: c.example,
    props: ("id replace " + c.props).trim(),
    children: Object.fromEntries(Object.entries(c.children).map(([key, pair]) => [key, pair[1]])),
    use: "write_step visual string. One root. Children are self-closing. Slider(name min max value? label? step? format?), Choice(name choices value? label?), Play(name max seconds? loop?), Output(name label expr or property format?). Use strings for formulas in expr. Use {name} or {2*name} for live numbers. Arrays use literal JSX syntax. No JS calls or styling. Later steps inherit this visual. To swap it, use replace='oldId' on the next root.",
    defaults:
      tag === "Counts"
        ? "1–4 groups of up to 60 items each. Filled items are solid. Shapes: person, card, coin, square, star, dot. For larger quantities state the scale and use whole groups. Use a count for who is affected, a plot for how quantities relate."
        : tag === "Flow"
        ? "Tokens without at share an automatic playback clock. Declare edges for each hop."
        : tag === "Plot"
          ? "Curve index starts at 0. For named bands omit ranges, use index + 0.5 for centers. yCategories starts at bottom."
          : tag === "Market"
            ? "Demand and supply are quantities in p. For fixed capacity use a constant supply, e.g. supply='50'. Set both ranges. Output properties: equilibrium.price, equilibrium.quantity, price, traded, demanded, supplied, shortage. A ceiling above equilibrium has no effect."
            : "Shares are relative weights. With two use complementary shares. For animated rounds add Play and bind at to it.",
  };
}

function read(el: Element, allowed: string): Props {
  const props: Props = Object.create(null);
  for (const attr of el.openingElement.attributes) {
    if (attr.type !== "JSXAttribute" || attr.name.type !== "JSXIdentifier") throw Error("Use plain named props.");
    const key = attr.name.name;
    if (!allowed.split(" ").includes(key) || Object.hasOwn(props, key))
      throw Error("Unknown or repeated prop: " + key + ". Allowed: " + allowed);
    const v = attr.value;
    if (!v) props[key] = true;
    else if (v.type === "StringLiteral") props[key] = v.value;
    else if (v.type === "JSXExpressionContainer") props[key] = literal(v.expression);
    else throw Error("Nested elements belong inside the tag.");
  }
  return props;
}

type Expression = Extract<
  NonNullable<Extract<Element["openingElement"]["attributes"][number], { type: "JSXAttribute" }>["value"]>,
  { type: "JSXExpressionContainer" }
>["expression"];
function literal(node: Expression, depth = 0): unknown {
  if (depth > 16) throw Error("Simplify the expression.");
  switch (node.type) {
    case "BooleanLiteral":
    case "StringLiteral":
      return node.value;
    case "NumericLiteral":
      if (Number.isFinite(node.value)) return node.value;
      break;
    case "ArrayExpression":
      return node.elements.map((item) => {
        if (!item || item.type === "SpreadElement") throw Error("Use literal array items.");
        const value = literal(item, depth + 1);
        if (typeof value !== "number" && typeof value !== "string") throw Error("Arrays take numbers or strings.");
        return value;
      });
    case "UnaryExpression":
      if (node.operator === "-" && node.argument.type === "NumericLiteral") return -node.argument.value;
      break;
    case "Identifier":
      return { "=": Name.parse(node.name) };
    case "BinaryExpression": {
      if (!["+", "-", "*", "/", "**"].includes(node.operator) || node.left.type === "PrivateName") break;
      const part = (v: unknown) => {
        if (typeof v === "number") return v;
        if (v && typeof v === "object" && "=" in v) return v["="];
        throw Error("Use numbers or live names in arithmetic.");
      };
      return {
        "=": `(${part(literal(node.left, depth + 1))}${node.operator === "**" ? "^" : node.operator}${part(literal(node.right, depth + 1))})`,
      };
    }
  }
  throw Error("Use literal props or arithmetic on live names. JavaScript is not executed.");
}

const shared = new Map([
  ["Slider", "name min max value label step format"],
  ["Choice", "name choices value label"],
  ["Play", "name max seconds loop label"],
  ["Output", "name label expr property format"],
]);

export function compose(source: string, draft: StepInput): StepInput {
  if (source.length > 8000) throw Error("Visual exceeds 8000 characters.");
  const root = parseExpression(source, { plugins: ["jsx"] });
  if (root.type !== "JSXElement" || root.openingElement.name.type !== "JSXIdentifier")
    throw Error("Expected one component.");
  const tag = root.openingElement.name.name;
  const spec = Object.entries(components).find(([key]) => key === tag)?.[1];
  if (!spec) throw Error("Choose " + componentNames.join(", "));
  const { id, replace, ...state } = read(root, "id replace " + spec.props);
  if (replace !== undefined && typeof replace !== "string") throw Error('Use replace="existingId".');
  const vary: Record<string, Props> = Object.create(null);
  const measure: Record<string, Props> = Object.create(null);
  const groups: Record<string, Props[]> = {};
  let hops = 0;
  for (const child of root.children) {
    if (child.type === "JSXText" && !child.value.trim()) continue;
    if (child.type !== "JSXElement" || child.openingElement.name.type !== "JSXIdentifier" || child.children.length)
      throw Error("Use only self-closing children. Keep explanations in text.");
    const key = child.openingElement.name.name;
    const fields = shared.get(key);
    if (fields) {
      const { name: raw, ...props } = read(child, fields);
      const name = Name.parse(raw);
      if (name in vary || name in measure || name in Object.prototype) throw Error("Choose a distinct name: " + name);
      if (key === "Output") {
        if ("expr" in props === "property" in props) throw Error("Output needs either expr or property.");
        measure[name] = props;
      } else if (key === "Play") {
        const { seconds, loop, ...rest } = props;
        vary[name] = { ...rest, min: 0, value: 0, step: 0.01, play: { seconds, loop } };
      } else {
        if (key === "Choice" && !Array.isArray(props.choices)) throw Error("Choice needs choices.");
        vary[name] = { value: props.min ?? 0, ...props };
      }
      continue;
    }
    const entry = Object.entries(spec.children).find(([k]) => k === key);
    if (!entry) throw Error(`Unexpected ${key} inside ${tag}.`);
    const [group, allowed] = entry[1];
    const item = read(child, allowed);
    const rows = (groups[group] ??= []);
    if (["Point", "Recipient", "Token", "Group"].includes(key) && !item.id) item.id = key + (rows.length + 1);
    if (key === "Point" && item.label === undefined && item.id === "Point" + (rows.length + 1)) item.label = "";
    if (key === "Group") item.layout ??= "grid";
    if (key === "Token" && item.at === undefined) {
      if (!Array.isArray(item.route) || item.route.length < 2)
        throw Error("Token needs a route of at least two node IDs.");
      hops = Math.max(hops, item.route.length - 1);
      item.at = { "=": "travel" };
    }
    rows.push(item);
  }
  if (hops) {
    if ("travel" in vary || "travel" in measure) throw Error("Set Token at explicitly when defining travel.");
    vary.travel = {
      min: 0,
      max: hops,
      value: 0,
      step: 0.01,
      label: "Journey",
      play: { seconds: Math.min(12, hops * 2) },
    };
  }
  if (tag === "Market") {
    for (const side of ["demand", "supply"]) state[side] = { q: state[side] };
  }
  if (tag === "Plot") {
    for (const axis of ["x", "y"]) {
      const categories = state[axis + "Categories"];
      if (Array.isArray(categories)) state[axis + "Range"] ??= [0, categories.length];
    }
    const params: Props = {};
    for (const [name, control] of Object.entries(vary)) {
      if (!groups.functions?.some((f) => typeof f.expr === "string" && f.expr.split(/[^\w]+/).includes(name))) continue;
      const choices = control.choices;
      params[name] = {
        value: { "=": name },
        min: control.min ?? 0,
        max: Array.isArray(choices) ? choices.length - 1 : control.max,
      };
    }
    if (Object.keys(params).length) state.params = params;
  }
  const result = expandScene(
    Scene.parse({
      id: id ?? replace ?? tag.toLowerCase(),
      kind: spec.kind,
      state: { ...state, ...groups },
      vary,
      measure,
    }),
    draft,
  );
  if (replace !== undefined) {
    result.changes = [{ do: "remove", ids: [replace] }, ...(result.changes ?? [])];
  }
  // A revised visual replaces its own controls and readouts too. Otherwise
  // reviseDraft would retain dangling references from the previous visual.
  if (draft.revise) {
    result.controls ??= [];
    result.readouts ??= [];
  }
  return StepInput.parse(result);
}
