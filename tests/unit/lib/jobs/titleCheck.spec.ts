import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/db", () => ({ default: { userSettings: { findUnique: vi.fn() } } }));
vi.mock("@/lib/ai", () => ({ getModel: vi.fn() }));
vi.mock("@/lib/aiUsage/tracker", () => ({ startAiCall: vi.fn() }));
vi.mock("@/lib/scraper/automation-run/aiSettings", () => ({
  getUserAiSettings: vi.fn(),
  getDefaultModelForProvider: vi.fn(),
}));

import db from "@/lib/db";
import {
  checkTitles,
  clearTitleCheckCache,
  getUserJobField,
  isOffField,
} from "@/lib/jobs/titleCheck";
import {
  buildTitleCheckPrompt,
  buildTitleCheckSystemPrompt,
  parseTitleCheckReply,
} from "@/lib/ai/prompts/title-check";
import { normalizeJobField } from "@/models/userSettings.model";

// Marks as off-field every title in the prompt that contains one of the words
function fakeModel(offWords: string[]) {
  return vi.fn(async ({ prompt }: { prompt: string }) => {
    const lines = prompt.split("\n").filter((l) => /^\d+\. /.test(l));
    const off = lines
      .filter((l) => offWords.some((w) => l.toLowerCase().includes(w)))
      .map((l) => Number(l.split(".")[0]));
    return `<think>ok</think>{"off_field":[${off.join(",")}]}`;
  });
}

describe("title check prompt", () => {
  it("numbers the titles under the field", () => {
    expect(buildTitleCheckPrompt("IT", ["Dev", "Nurse"])).toContain("FIELD THE JOB SEEKER WANTS: IT\n\nJOB TITLES:\n1. Dev\n2. Nurse");
  });

  it("judges AI trainer gigs by their domain, with a consistent worked example", () => {
    const strict = buildTitleCheckSystemPrompt(true);
    expect(strict).toContain("Judge them by that domain, even if the job seeker's field mentions AI");
    expect(strict).toContain("2. Dermatology MD - AI Evaluation Specialist -> off");
    expect(strict).toContain("7. Operations Manager -> off");
    expect(strict).toContain('Answer: {"off_field":[2,3,5,6,7,9]}');
    expect(strict).toContain("are OFF-FIELD unless they carry a sign of the field");

    const lenient = buildTitleCheckSystemPrompt(false);
    expect(lenient).not.toContain("7. Operations Manager");
    expect(lenient).toContain('Answer: {"off_field":[2,3,5,6,8]}');
    expect(lenient).toContain("Keep generic titles");
  });

  it("reads the list and ignores out-of-range numbers", () => {
    expect(parseTitleCheckReply('```json\n{"off_field": [3, 1, 9]}\n```', 3)).toEqual([1, 3]);
    expect(parseTitleCheckReply('{"off_field": []}', 3)).toEqual([]);
    expect(parseTitleCheckReply("I think 2 is off", 3)).toBeNull();
  });
});

describe("checkTitles", () => {
  beforeEach(() => clearTitleCheckCache());

  it("flags only the off-field titles, once per distinct title", async () => {
    const generate = fakeModel(["dermatolog", "attorney"]);
    const r = await checkTitles(
      "u1",
      "IT",
      ["Senior DevOps Engineer", "Dermatology MD", "dermatology md ", "Litigation Attorney", "Analyst"],
      { generate },
    );
    expect(r.checked).toBe(4);
    expect(isOffField(r, "Dermatology MD")).toBe(true);
    expect(isOffField(r, "Litigation Attorney")).toBe(true);
    expect(isOffField(r, "Senior DevOps Engineer")).toBe(false);
    expect(r.error).toBeUndefined();
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("asks in batches and remembers verdicts per user and field", async () => {
    const titles = Array.from({ length: 120 }, (_, i) => `Role ${i}`);
    const generate = fakeModel(["role 7"]);
    const r = await checkTitles("u1", "IT", titles, { generate });
    expect(generate).toHaveBeenCalledTimes(5);
    expect(isOffField(r, "Role 7")).toBe(true);
    expect(isOffField(r, "Role 70")).toBe(true);
    expect(isOffField(r, "Role 8")).toBe(false);

    const again = vi.fn();
    const r2 = await checkTitles("u1", "IT", titles, { generate: again });
    expect(again).not.toHaveBeenCalled();
    expect(r2.offField.size).toBe(r.offField.size);

    await checkTitles("u1", "Healthcare", ["Role 7"], { generate: again.mockResolvedValue('{"off_field":[]}') });
    expect(again).toHaveBeenCalledTimes(1);
    // Strict and lenient verdicts are kept apart
    await checkTitles("u1", "IT", ["Role 7"], { generate: again, strict: false });
    expect(again).toHaveBeenCalledTimes(2);
    expect(again.mock.calls[1][0].system).toContain("Keep generic titles");
  });

  it("keeps everything it could not check", async () => {
    const failing = vi.fn(async () => {
      throw new Error("model offline");
    });
    const r = await checkTitles("u1", "IT", ["Biologist"], { generate: failing });
    expect(r.offField.size).toBe(0);
    expect(r.error).toMatch(/model offline/);

    const garbled = vi.fn(async () => "Sure! Biologist is not IT.");
    const r2 = await checkTitles("u1", "IT", ["Biologist"], { generate: garbled });
    expect(r2.offField.size).toBe(0);
    expect(r2.error).toMatch(/could not be read/);
    // Unreadable replies are not cached
    const r3 = await checkTitles("u1", "IT", ["Biologist"], { generate: fakeModel(["biolog"]) });
    expect(isOffField(r3, "Biologist")).toBe(true);
  });
});

describe("job field settings", () => {
  it("normalizes and defaults the search check on", () => {
    expect(normalizeJobField(undefined)).toEqual({ description: "", checkSearches: true, strict: true });
    expect(normalizeJobField({ description: "  IT \n support ", checkSearches: false, strict: false })).toEqual({
      description: "IT support",
      checkSearches: false,
      strict: false,
    });
    expect(normalizeJobField({ description: "x".repeat(900) }).description).toHaveLength(500);
  });

  it("reads the saved field", async () => {
    vi.mocked((db as any).userSettings.findUnique).mockResolvedValue({
      settings: JSON.stringify({ jobField: { description: "IT" } }),
    });
    expect(await getUserJobField("u1")).toEqual({ description: "IT", checkSearches: true, strict: true });
  });
});
