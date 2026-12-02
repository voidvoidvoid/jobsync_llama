import { generateText } from "ai";
import db from "@/lib/db";
import { getModel } from "@/lib/ai";
import {
  TITLE_CHECK_PROMPT_VERSION,
  buildTitleCheckSystemPrompt,
  buildTitleCheckPrompt,
  parseTitleCheckReply,
} from "@/lib/ai/prompts/title-check";
import { startAiCall } from "@/lib/aiUsage/tracker";
import {
  getDefaultModelForProvider,
  getUserAiSettings,
} from "@/lib/scraper/automation-run/aiSettings";
import { log } from "@/lib/telemetry";
import {
  normalizeJobField,
  type JobFieldSettings,
} from "@/models/userSettings.model";

// Server-only. Decides from the title alone whether a job is in the user's
// field. Conservative by design: on any doubt or error, a job is kept.

// Small batches: a local model keeps count better over a short list
const BATCH = 25;
const CACHE_LIMIT = 20000;

// Verdicts survive between runs of this server process, so a board that
// keeps listing the same off-field jobs is not re-asked every run.
const cache = new Map<string, boolean>();

export function normalizeTitle(title: string): string {
  return title.toLowerCase().replace(/\s+/g, " ").trim();
}

function cacheKey(userId: string, field: string, strict: boolean, title: string): string {
  return [userId, TITLE_CHECK_PROMPT_VERSION, strict ? "strict" : "lenient", field.toLowerCase(), title].join("\u0000");
}

export function clearTitleCheckCache(): void {
  cache.clear();
}

export async function getUserJobField(userId: string): Promise<JobFieldSettings> {
  const row = await db.userSettings.findUnique({ where: { userId } });
  if (!row) return normalizeJobField(undefined);
  try {
    return normalizeJobField(JSON.parse(row.settings).jobField);
  } catch {
    return normalizeJobField(undefined);
  }
}

export type TitleGenerate = (input: {
  userId: string;
  system: string;
  prompt: string;
  signal?: AbortSignal;
}) => Promise<string>;

const defaultGenerate: TitleGenerate = async ({ userId, system, prompt, signal }) => {
  const ai = await getUserAiSettings(userId);
  const modelName = ai.model || getDefaultModelForProvider(ai.provider);
  const model = await getModel(ai.provider, modelName, userId);
  const tracker = startAiCall({ userId, feature: "title_check", provider: ai.provider, model: modelName });
  try {
    const result = await generateText({
      model,
      instructions: system,
      prompt,
      temperature: 0,
      abortSignal: signal,
    });
    void tracker.finish({ usage: result.usage, finishReason: result.finishReason });
    return result.text;
  } catch (error) {
    void tracker.finish({ error });
    throw error;
  }
};

export interface TitleCheckResult {
  // Normalized titles judged off-field
  offField: Set<string>;
  checked: number;
  // Set when some titles could not be checked; those were kept
  error?: string;
}

export async function checkTitles(
  userId: string,
  field: string,
  titles: string[],
  opts: { signal?: AbortSignal; generate?: TitleGenerate; strict?: boolean } = {},
): Promise<TitleCheckResult> {
  const generate = opts.generate ?? defaultGenerate;
  const strict = opts.strict ?? true;
  const system = buildTitleCheckSystemPrompt(strict);
  const offField = new Set<string>();
  const unique = [...new Set(titles.map(normalizeTitle).filter(Boolean))];
  const pending: string[] = [];
  for (const t of unique) {
    const hit = cache.get(cacheKey(userId, field, strict, t));
    if (hit === undefined) pending.push(t);
    else if (hit) offField.add(t);
  }

  let error: string | undefined;
  for (let i = 0; i < pending.length; i += BATCH) {
    if (opts.signal?.aborted) {
      error = "Stopped before every title was checked.";
      break;
    }
    const batch = pending.slice(i, i + BATCH);
    let hits: number[] | null;
    try {
      const reply = await generate({
        userId,
        system,
        prompt: buildTitleCheckPrompt(field, batch),
        signal: opts.signal,
      });
      hits = parseTitleCheckReply(reply, batch.length);
    } catch (e) {
      log.error("[TitleCheck] AI request failed", { error: String(e) });
      error = `The AI request failed: ${e instanceof Error ? e.message : String(e)}`;
      break;
    }
    if (!hits) {
      error = "The AI reply could not be read; those titles were kept.";
      continue;
    }
    const hitSet = new Set(hits);
    if (cache.size > CACHE_LIMIT) cache.clear();
    batch.forEach((t, idx) => {
      const off = hitSet.has(idx + 1);
      cache.set(cacheKey(userId, field, strict, t), off);
      if (off) offField.add(t);
    });
  }

  return { offField, checked: unique.length, ...(error ? { error } : {}) };
}

export function isOffField(result: TitleCheckResult, title: string): boolean {
  return result.offField.has(normalizeTitle(title));
}
