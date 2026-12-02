"use client";
import { useState } from "react";
import Link from "next/link";
import { Loader2, ListFilter } from "lucide-react";
import { Button } from "../../ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../ui/dialog";
import { toastError, toastSuccess } from "@/lib/toast";
import {
  deleteOffFieldJobs,
  findOffFieldJobs,
  type OffFieldJob,
} from "@/actions/job/titleCheck";

type Phase =
  | { kind: "checking" }
  | { kind: "needs-field"; message: string }
  | { kind: "error"; message: string }
  | {
      kind: "results";
      field: string;
      checkedJobs: number;
      jobs: OffFieldJob[];
      warning?: string;
    };

// My Jobs toolbar button: runs every New job's title through the AI field
// check, then deletes the ones the user confirms.
export function TitleCheckDialog({
  disabled,
  onDeleted,
}: {
  disabled?: boolean;
  onDeleted: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: "checking" });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);

  const run = async () => {
    setPhase({ kind: "checking" });
    try {
      const r = await findOffFieldJobs();
      if (!r.success) {
        setPhase(r.needsField ? { kind: "needs-field", message: r.message } : { kind: "error", message: r.message });
        return;
      }
      setSelected(new Set(r.offField.map((j) => j.id)));
      setPhase({
        kind: "results",
        field: r.field,
        checkedJobs: r.checkedJobs,
        jobs: r.offField,
        warning: r.warning,
      });
    } catch {
      setPhase({ kind: "error", message: "The title check failed." });
    }
  };

  const openDialog = () => {
    setOpen(true);
    void run();
  };

  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const remove = async () => {
    setDeleting(true);
    try {
      const r = await deleteOffFieldJobs([...selected]);
      if (r.success) {
        toastSuccess(`Deleted ${r.deleted} job${r.deleted === 1 ? "" : "s"} outside your field.`);
        setOpen(false);
        onDeleted();
      } else {
        toastError(r.message);
      }
    } finally {
      setDeleting(false);
    }
  };

  const results = phase.kind === "results" ? phase : null;
  const allSelected = !!results && results.jobs.length > 0 && selected.size === results.jobs.length;

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        className="h-8 gap-1"
        disabled={disabled}
        title="Find and delete jobs outside your field, by title"
        onClick={openDialog}
      >
        <ListFilter className="h-3.5 w-3.5" />
        <span className="sr-only sm:not-sr-only">Check titles</span>
      </Button>
      <Dialog open={open} onOpenChange={(o) => !deleting && setOpen(o)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Check job titles</DialogTitle>
            <DialogDescription>
              Your AI reads the title of every job still in New and lists the
              ones clearly outside your field. Nothing is deleted until you
              confirm.
            </DialogDescription>
          </DialogHeader>

          {phase.kind === "checking" && (
            <div className="flex items-center gap-2 py-6 text-sm">
              <Loader2 className="h-4 w-4 animate-spin" />
              Checking titles... a local model can take a minute for a long list.
            </div>
          )}

          {phase.kind === "needs-field" && (
            <p className="py-4 text-sm">
              {phase.message}{" "}
              <Link href="/dashboard/settings?section=job-field" className="underline">
                Open Job Field settings
              </Link>
            </p>
          )}

          {phase.kind === "error" && (
            <p className="py-4 text-sm text-destructive">{phase.message}</p>
          )}

          {results && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Field: <span className="font-medium text-foreground">{results.field}</span>.{" "}
                {results.jobs.length === 0
                  ? `All ${results.checkedJobs} New job${results.checkedJobs === 1 ? "" : "s"} fit.`
                  : `${results.jobs.length} of ${results.checkedJobs} New jobs look outside it.`}
              </p>
              {results.warning && (
                <p className="text-sm text-amber-600">{results.warning}</p>
              )}
              {results.jobs.length > 0 && (
                <>
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={() =>
                        setSelected(allSelected ? new Set() : new Set(results.jobs.map((j) => j.id)))
                      }
                    />
                    Select all
                  </label>
                  <ul className="max-h-[50vh] space-y-1 overflow-y-auto rounded-md border p-2">
                    {results.jobs.map((j) => (
                      <li key={j.id}>
                        <label className="flex items-start gap-2 rounded px-1 py-0.5 text-sm hover:bg-muted">
                          <input
                            type="checkbox"
                            className="mt-1"
                            checked={selected.has(j.id)}
                            onChange={() => toggle(j.id)}
                            aria-label={`${j.title}${j.company ? ` at ${j.company}` : ""}`}
                          />
                          <span>
                            {j.title}
                            {j.company && <span className="text-muted-foreground"> · {j.company}</span>}
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={deleting}>
              Close
            </Button>
            {results && results.jobs.length > 0 && (
              <Button variant="destructive" onClick={remove} disabled={deleting || selected.size === 0}>
                {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Delete {selected.size} job{selected.size === 1 ? "" : "s"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
