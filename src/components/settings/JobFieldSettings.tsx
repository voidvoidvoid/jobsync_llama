"use client";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "../ui/button";
import { Label } from "../ui/label";
import { Switch } from "../ui/switch";
import { Textarea } from "../ui/textarea";
import { toastError, toastSuccess } from "@/lib/toast";
import {
  getUserSettings,
  updateJobFieldSettings,
} from "@/actions/userSettings.actions";
import {
  JOB_FIELD_MAX_LENGTH,
  normalizeJobField,
  type JobFieldSettings as JobFieldValues,
} from "@/models/userSettings.model";

function JobFieldSettings() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [values, setValues] = useState<JobFieldValues>(normalizeJobField(undefined));

  useEffect(() => {
    let cancelled = false;
    getUserSettings()
      .then((r) => {
        if (!cancelled && r?.success) setValues(normalizeJobField(r.data?.settings?.jobField));
      })
      .catch(() => toastError("Could not load your settings."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      const r = await updateJobFieldSettings(normalizeJobField(values));
      if (r?.success) {
        setValues(normalizeJobField(r.data?.settings?.jobField));
        toastSuccess("Your job field has been saved.");
      } else {
        toastError(r?.message || "Failed to save your job field.");
      }
    } catch {
      toastError("Failed to save your job field.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h3 className="text-lg font-medium">Job Field</h3>
        <p className="text-sm text-muted-foreground">
          The line of work you are looking for. Your AI provider checks job
          titles against it and drops jobs that are clearly in another
          profession, before reading any description.
        </p>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading settings...
        </div>
      ) : (
        <>
          <div className="space-y-2">
            <Label htmlFor="job-field">Field you are looking for</Label>
            <Textarea
              id="job-field"
              rows={3}
              maxLength={JOB_FIELD_MAX_LENGTH}
              placeholder="e.g. IT: software development, DevOps, cloud and infrastructure, data engineering, IT support, cybersecurity"
              value={values.description}
              onChange={(e) => setValues((v) => ({ ...v, description: e.target.value }))}
            />
            <p className="text-xs text-muted-foreground">
              Name the kinds of roles you want; listing a few helps the AI
              judge edge cases. AI trainer and evaluator gigs are judged by
              the expertise they ask for, so an economics AI trainer counts
              as economics. Leave this empty to turn the check off.
            </p>
          </div>

          <div className="flex items-start gap-3 rounded-md border p-3">
            <Switch
              id="job-field-strict"
              checked={values.strict}
              onCheckedChange={(strict) => setValues((v) => ({ ...v, strict }))}
            />
            <div className="space-y-1">
              <Label htmlFor="job-field-strict">Strict: keep only titles that clearly fit</Label>
              <p className="text-xs text-muted-foreground">
                On: generic titles that name no field, such as &ldquo;Operations
                Manager&rdquo; or &ldquo;Specialist&rdquo;, are dropped too.
                Off: only titles clearly in another profession are dropped.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-md border p-3">
            <Switch
              id="job-field-searches"
              checked={values.checkSearches}
              onCheckedChange={(checkSearches) => setValues((v) => ({ ...v, checkSearches }))}
            />
            <div className="space-y-1">
              <Label htmlFor="job-field-searches">Check titles in search automations</Label>
              <p className="text-xs text-muted-foreground">
                Jobs outside your field are skipped instead of saved or
                analyzed, and the run log lists them. To clean up jobs you
                already have, use <strong>Check titles</strong> on My Jobs.
              </p>
            </div>
          </div>

          <Button type="button" onClick={save} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save job field
          </Button>
        </>
      )}
    </div>
  );
}

export default JobFieldSettings;
