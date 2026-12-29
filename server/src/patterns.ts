// Advice describes what a learner could notice. No component IDs or prescribed steps.
const patterns = [
  ["Collective motion", /\b(traffic|jams?|waves?|ripples?|propagat(?:e|es|ion|ing)|crowd movement)\b/i,
    "Can you track one individual while a pattern travels through the group? Make both directions visible in the same view. Let time pause or rewind. If motion is scripted, explain what the illustration assumes and avoid claiming it predicts the result."],
  ["Limited capacity", /\b(tickets?|seats?|waiting lists?|rationing|shortages?|sold out|sell out|oversubscribed|queues?)\b/i,
    "Can the learner see who gets served and who misses out? A count of people or objects can show the consequence before a graph explains it. Keep capacity fixed when appropriate. State how scarce places are allocated."],
  ["Separate dimensions", /\b(compare|versus|vs|difference|mixing up|distinguish|ownership|economic systems|mixed economy|capitalism)\b/i,
    "Look for two cases that differ in just one respect. A side-by-side comparison or a map with independent axes can make a surprising combination obvious. Keep earlier cases visible if their contrast matters."],
  ["Whole from parts", /\b(aggregate|economy|economies|network|crowd|inflation|spread|scale|pair|pairs|handshakes)\b/i,
    "What disappears in an average? Follow one recognizable unit, then let the learner see it among many. Preserve identity across scales. Show variation rather than inventing a single score."],
  ["Where the advantage reverses", /\b(gpu|cpu|parallel|faster|tradeoff|throughput|bottleneck|efficiency)\b/i,
    "A useful comparison can change winners. Keep work equal and let the dependency or overhead become visible. Show what waits and why. Distinguish time for one result from total throughput."],
  ["Follow the cause", /\b(fly|flight|lift|airplane|planes?|wing|engine|pump|fridge|refrigerator|mechanism|hvac|turbine)\b/i,
    "Find the invisible transfer that explains motion. Show where it happens on the actual object. A change that eventually stops helping can reveal the mechanism. Keep cause and effect synchronized."],
  ["Trace a journey", /\b(packet|encryption|ssh|cycle|circulates?|flows?|routes?|message|transaction)\b/i,
    "Keep one thing identifiable as it moves or changes hands. Make clear what each participant can observe. A path alone rarely explains what changed."],
  ["Test an intuition", /\b(probability|random|odds|chance|statistics|intuition|paradox)\b/i,
    "Expose the competing intuitions. A single outcome can mislead. Show what persists over repeated trials and let the learner inspect the contributing cases."],
] as const;

const boundaries = [
  [/\b(communism|socialism|capitalism|mixed economy|economic systems)\b/i,
    "These are categories. Percentages or a midpoint for socialism would invent facts. Compare actual rights and decisions. Social ownership includes cooperatives selling at market prices. Distinguish common ownership in communist theory from historical state planning. Sector evidence cannot classify a whole country."],
  [/\b(planes?|flight|airplane|airfoil|wing|stall)\b/i,
    "For a prediction, hide the result until reveal. Pressure forces and downward momentum describe the same interaction. Avoid equal-transit explanations. Stall depends on angle of attack. Force imbalance changes velocity, not position directly."],
  [/\b(gpu|cpu)\b/i, "Keep core counts and timings consistent across steps or explicitly introduce a new model. Label toy timings. Parallel capacity helps independent work. Dependencies, transfer costs and divergent work can leave capacity idle."],
] as const;

export function subjectCaution(question: string) {
  return boundaries.find(([match]) => match.test(question))?.[1];
}

export function teachingIdeas(question: string) {
  const ideas = patterns.filter(([, match]) => match.test(question)).slice(0, 2)
    .map(([name, , idea]) => ({ name, idea }));
  const caution = subjectCaution(question);
  return {
    caution,
    design: "What would make this learner change their mind? Decide what they should notice before choosing tools. Use or discard these ideas. A direct explanation can beat an invented scenario. Search query for the visual capabilities you need.",
    ideas,
  };
}
