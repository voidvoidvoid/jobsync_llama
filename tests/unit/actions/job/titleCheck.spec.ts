import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/db", () => ({
  default: { job: { findMany: vi.fn(), deleteMany: vi.fn() } },
}));
vi.mock("@/actions/shared", () => ({ requireUser: vi.fn(async () => ({ id: "u1" })) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/jobs/titleCheck", async (orig) => ({
  ...(await (orig() as Promise<Record<string, unknown>>)),
  getUserJobField: vi.fn(),
  checkTitles: vi.fn(),
}));

import prisma from "@/lib/db";
import { checkTitles, getUserJobField } from "@/lib/jobs/titleCheck";
import { deleteOffFieldJobs, findOffFieldJobs } from "@/actions/job/titleCheck";

const mdb = prisma as any;

describe("findOffFieldJobs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getUserJobField).mockResolvedValue({ description: "IT", checkSearches: true, strict: true });
  });

  it("asks for a field first", async () => {
    vi.mocked(getUserJobField).mockResolvedValue({ description: "", checkSearches: true, strict: true });
    expect(await findOffFieldJobs()).toMatchObject({ success: false, needsField: true });
    expect(mdb.job.findMany).not.toHaveBeenCalled();
  });

  it("checks only the user's New jobs and lists the off-field ones", async () => {
    mdb.job.findMany.mockResolvedValue([
      { id: "j1", JobTitle: { label: "DevOps Engineer" }, Company: { label: "Acme" } },
      { id: "j2", JobTitle: { label: "Biologist" }, Company: { label: "Labs" } },
      { id: "j3", JobTitle: { label: "biologist" }, Company: null },
    ]);
    vi.mocked(checkTitles).mockResolvedValue({ offField: new Set(["biologist"]), checked: 2 });

    const r = await findOffFieldJobs();

    expect(mdb.job.findMany.mock.calls[0][0].where).toEqual({ userId: "u1", Status: { value: "new" } });
    expect(vi.mocked(checkTitles).mock.calls[0][3]).toEqual({ strict: true });
    expect(r).toEqual({
      success: true,
      field: "IT",
      checkedJobs: 3,
      checkedTitles: 2,
      offField: [
        { id: "j2", title: "Biologist", company: "Labs" },
        { id: "j3", title: "biologist", company: "" },
      ],
    });
  });

  it("passes on a partial check as a warning", async () => {
    mdb.job.findMany.mockResolvedValue([{ id: "j1", JobTitle: { label: "Dev" }, Company: null }]);
    vi.mocked(checkTitles).mockResolvedValue({ offField: new Set(), checked: 1, error: "The AI request failed: x" });
    expect(await findOffFieldJobs()).toMatchObject({ success: true, warning: "The AI request failed: x" });
  });
});

describe("deleteOffFieldJobs", () => {
  beforeEach(() => vi.clearAllMocks());

  it("deletes only the user's jobs that are still New", async () => {
    mdb.job.deleteMany.mockResolvedValue({ count: 2 });
    expect(await deleteOffFieldJobs(["j1", "j2", "j1", ""])).toEqual({ success: true, deleted: 2 });
    expect(mdb.job.deleteMany).toHaveBeenCalledWith({
      where: { userId: "u1", id: { in: ["j1", "j2"] }, Status: { value: "new" } },
    });
  });

  it("does nothing for an empty list", async () => {
    expect(await deleteOffFieldJobs([])).toEqual({ success: true, deleted: 0 });
    expect(mdb.job.deleteMany).not.toHaveBeenCalled();
  });
});
