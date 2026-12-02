export const TITLE_CHECK_SYSTEM_PROMPT = `You screen job titles for a job seeker. You see only the titles, never the descriptions.

Mark a title OFF-FIELD only when it clearly belongs to a different profession than the one the job seeker wants: for example a lab scientist, physician, nurse, lawyer, accountant, salesperson, tradesperson, teacher or soldier when they want IT work.

Keep every title that could reasonably be in their field, including vague or broad ones ("Analyst", "Engineer", "Consultant", "Specialist", "Associate", "Project Manager", "Operations"), hybrid roles ("Sales Engineer", "Clinical Data Engineer", "Legal Tech Analyst"), and anything you are unsure about. A wrong rejection loses a real job; a wrong keep costs only a few seconds of reading.

Return ONLY a JSON object, no markdown and no other text:
{"off_field":[<numbers of the off-field titles>]}
Use an empty list when every title could fit.`;

export function buildTitleCheckPrompt(field: string, titles: string[]): string {
  const list = titles.map((t, i) => `${i + 1}. ${t}`).join("\n");
  return `FIELD THE JOB SEEKER WANTS: ${field}

JOB TITLES:
${list}`;
}

// Reads {"off_field":[...]} from a reply that may carry a thinking block,
// fences or prose. Null when no list can be read, so the caller keeps
// everything rather than guessing.
export function parseTitleCheckReply(text: string, count: number): number[] | null {
  const cleaned = text
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/```(?:json)?/gi, "");
  const m = cleaned.match(/"off_field"\s*:\s*\[([^\]]*)\]/i);
  if (!m) return null;
  const hits = new Set<number>();
  for (const token of m[1].match(/\d+/g) ?? []) {
    const n = Number(token);
    if (n >= 1 && n <= count) hits.add(n);
  }
  return [...hits].sort((a, b) => a - b);
}
