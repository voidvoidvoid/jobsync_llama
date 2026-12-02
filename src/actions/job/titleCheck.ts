"use server";
import prisma from "@/lib/db";
import { revalidatePath } from "next/cache";
import { requireUser } from "../shared";
import { checkTitles, getUserJobField, isOffField } from "@/lib/jobs/titleCheck";

// Only jobs the user has not acted on are checked or deleted
const CHECKABLE_STATUS = "new";
const MAX_JOBS = 5000;

export interface OffFieldJob {
  id: string;
  title: string;
  company: string;
}

export type TitleCheckOutcome =
  | {
      success: true;
      field: string;
      checkedJobs: number;
      checkedTitles: number;
      offField: OffFieldJob[];
      warning?: string;
    }
  | { success: false; message: string; needsField?: boolean };

// Runs every New job's title through the AI check and lists the ones outside
// the user's field. Deletes nothing: the user confirms a list first.
export async function findOffFieldJobs(): Promise<TitleCheckOutcome> {
  const user = await requireUser();
  const field = await getUserJobField(user.id);
  if (!field.description) {
    return {
      success: false,
      needsField: true,
      message: "Set the field you are looking for under Settings → Job Field first.",
    };
  }

  const jobs = await prisma.job.findMany({
    where: { userId: user.id, Status: { value: CHECKABLE_STATUS } },
    select: {
      id: true,
      JobTitle: { select: { label: true } },
      Company: { select: { label: true } },
    },
    orderBy: { createdAt: "desc" },
    take: MAX_JOBS,
  });
  const titled = jobs.filter((j) => j.JobTitle?.label);
  if (titled.length === 0) {
    return { success: true, field: field.description, checkedJobs: 0, checkedTitles: 0, offField: [] };
  }

  try {
    const result = await checkTitles(
      user.id,
      field.description,
      titled.map((j) => j.JobTitle!.label),
      { strict: field.strict },
    );
    return {
      success: true,
      field: field.description,
      checkedJobs: titled.length,
      checkedTitles: result.checked,
      offField: titled
        .filter((j) => isOffField(result, j.JobTitle!.label))
        .map((j) => ({ id: j.id, title: j.JobTitle!.label, company: j.Company?.label ?? "" })),
      ...(result.error ? { warning: result.error } : {}),
    };
  } catch (error) {
    return {
      success: false,
      message: `The title check failed: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

// Deletes the confirmed jobs, but only ones still New and owned by the user
export async function deleteOffFieldJobs(
  ids: string[],
): Promise<{ success: true; deleted: number } | { success: false; message: string }> {
  const user = await requireUser();
  const unique = [...new Set(ids.filter((id) => typeof id === "string" && id))].slice(0, MAX_JOBS);
  if (unique.length === 0) return { success: true, deleted: 0 };
  try {
    const res = await prisma.job.deleteMany({
      where: {
        userId: user.id,
        id: { in: unique },
        Status: { value: CHECKABLE_STATUS },
      },
    });
    revalidatePath("/dashboard");
    return { success: true, deleted: res.count };
  } catch {
    return { success: false, message: "Failed to delete jobs." };
  }
}
