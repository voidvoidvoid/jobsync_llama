// Bump when the instructions change, so cached verdicts from older wording
// are not reused.
export const TITLE_CHECK_PROMPT_VERSION = 2;

const EXAMPLES: Array<[string, boolean, "both" | "strict"]> = [
  ["Senior DevOps Engineer", false, "both"],
  ["Dermatology MD - AI Evaluation Specialist", true, "both"],
  ["Economics Specialist – AI Trainer", true, "both"],
  ["Python Coding Expert - AI Trainer", false, "both"],
  ["Electrical Engineering Expert", true, "both"],
  ["Real Estate, Rental and Leasing Specialist - Freelance AI Trainer Project", true, "both"],
  ["Operations Manager", true, "strict"],
  ["IT Operations Manager", false, "both"],
  ["Litigation Attorney", true, "both"],
  ["Cloud Infrastructure Analyst", false, "both"],
];

export function buildTitleCheckSystemPrompt(strict: boolean): string {
  const examples = EXAMPLES.filter(([, , mode]) => strict || mode === "both");
  const lines = examples
    .map(([title, off], i) => `${i + 1}. ${title} -> ${off ? "off" : "fits"}`)
    .join("\n");
  const answer = examples
    .map(([, off], i) => (off ? i + 1 : null))
    .filter((n): n is number => n !== null)
    .join(",");

  const generic = strict
    ? `- Generic titles that name no field ("Operations Manager", "Specialist", "Associate", "Coordinator", "Project Manager", "Consultant") are OFF-FIELD unless they carry a sign of the field ("IT Operations Manager", "Technical Project Manager").
- Keep a title only when it clearly fits the field or is a recognized role within it.`
    : `- Keep generic titles that name no field ("Analyst", "Consultant", "Project Manager", "Operations Manager") and anything you are unsure about; mark only titles that clearly belong to another profession.`;

  return `You screen job titles for a job seeker. You see only the titles, never the descriptions.

For each title, decide what the person in that job mainly does and what expertise it requires. Mark it OFF-FIELD when that work belongs to a different profession than the field the job seeker wants.

RULES
- Judge the profession, not buzzwords. Words like "AI", "data", "digital", "tech", "platform" or "software" in a title that names another profession do not make it fit.
- AI training, rating, annotation and evaluation gigs ("<domain> Specialist - AI Trainer", "<domain> Expert - AI Evaluation", "Freelance AI Trainer Project") hire experts in the named domain to grade an AI's answers. Judge them by that domain, even if the job seeker's field mentions AI: an economics or medical AI trainer is economics or medical work; a coding or software AI trainer fits an IT field.
- Engineering in another discipline (electrical, mechanical, civil, chemical, biomedical) is a different profession from software or IT, unless the title also says software, IT, network, systems, cloud, data or similar.
${generic}

EXAMPLE, for the field "IT: software development, DevOps, cloud":
${lines}
Answer: {"off_field":[${answer}]}

OUTPUT
Return ONLY a JSON object, no markdown and no other text:
{"off_field":[<numbers of the off-field titles>]}
Use an empty list when every title fits.`;
}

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
