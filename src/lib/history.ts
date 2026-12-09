import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { partHistoryLines, partHistoryTitle } from "@/lib/parts";

export type Activity = {
  id: string;
  area: string;
  entity: string;
  action: string;
  actorEmail: string | null;
  createdAt: string;
  details: unknown;
};

export type ChangedField = { field: string; from: unknown; to: unknown };

const IGNORED_FIELDS = new Set([
  "id", "created_at", "created_by", "updated_at", "actor_id", "actor_email",
  "uploaded_by", "uploaded_by_email", "last_movement_at",
]);

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

/** Returns only values that actually changed; create/delete snapshots are not diffs. */
export function changedFields(details: unknown): ChangedField[] {
  const data = record(details);
  const before = record(data?.["before"]);
  const after = record(data?.["after"]);
  if (!before || !after) return [];
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((field) => !IGNORED_FIELDS.has(field) && !Object.is(before[field], after[field]))
    .map((field) => ({ field, from: before[field] ?? null, to: after[field] ?? null }));
}

const ACTION_LABELS: Record<string, string> = {
  jobs_insert: "Job created",
  jobs_update: "Job updated",
  jobs_delete: "Job deleted",
  job_progress_insert: "Public progress created",
  job_progress_update: "Public progress updated",
  job_reports_insert: "Report created",
  job_reports_update: "Report updated",
  job_files_insert: "File uploaded",
  job_files_update: "File details updated",
  job_files_delete: "File deleted",
  job_assignees_insert: "User assigned to job",
  job_assignees_delete: "User removed from job",
  file_logs_insert: "Log uploaded",
  file_logs_update: "Log updated",
  file_logs_delete: "Log deleted",
  test_sessions_insert: "Test session added",
  test_sessions_update: "Test session updated",
  test_sessions_delete: "Test session deleted",
  cars_insert: "Vehicle created",
  cars_update: "Vehicle updated",
  cars_delete: "Vehicle deleted",
  vehicles_insert: "ECU entry created",
  vehicles_update: "ECU entry updated",
  vehicles_delete: "ECU entry deleted",
  user_roles_insert: "Permission assigned",
  user_roles_update: "Permission changed",
  user_roles_delete: "Permission removed",
  private_observation: "Private observation",
};

export function activityTitle(activity: Pick<Activity, "area" | "action">): string {
  if (activity.area === "Parts") return partHistoryTitle(activity.action);
  return ACTION_LABELS[activity.action] ?? "Change recorded";
}

function valueLabel(value: unknown): string {
  if (value === null || value === undefined || value === "") return "None";
  if (Array.isArray(value)) return value.length ? value.join(", ") : "None";
  if (typeof value === "object") return JSON.stringify(value);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

function fieldLabel(field: string): string {
  return field.split("_").map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
}

export function activityLines(activity: Pick<Activity, "area" | "action" | "details">): string[] {
  if (activity.area === "Parts") return partHistoryLines(activity.action, activity.details);
  const data = record(activity.details);
  if (activity.action === "private_observation" && typeof data?.["note"] === "string") {
    return [`Note: ${data["note"]}`];
  }

  const snapshot = record(data?.["after"]) ?? record(data?.["before"]);
  if (activity.action.startsWith("user_roles_") && typeof snapshot?.["role"] === "string") {
    const role = snapshot["role"] === "viewer" || snapshot["role"] === "contributor" ? "Client" : "Admin";
    return [`Access level: ${role}`];
  }
  if (activity.action.startsWith("job_assignees_") && typeof snapshot?.["user_id"] === "string") {
    return [`User ID: ${snapshot["user_id"]}`];
  }

  return changedFields(activity.details).map(({ field, from, to }) =>
    `${fieldLabel(field)}: ${valueLabel(from)} → ${valueLabel(to)}`,
  );
}

export const activityQuery = () => queryOptions({
  queryKey: ["application-history"],
  queryFn: async (): Promise<Activity[]> => {
    const [jobHistory, fileHistory, partHistory, appHistory, jobs, files] = await Promise.all([
      supabase.from("job_history").select("*").order("created_at", { ascending: false }).limit(200),
      supabase.from("file_history").select("*").order("created_at", { ascending: false }).limit(200),
      supabase.from("part_history").select("*").order("created_at", { ascending: false }).limit(200),
      supabase.from("app_history").select("*").order("created_at", { ascending: false }).limit(200),
      supabase.from("jobs").select("id, brand, model, plate, client_name"),
      supabase.from("job_files").select("id, file_name"),
    ]);
    const error = [jobHistory.error, fileHistory.error, partHistory.error, appHistory.error, jobs.error, files.error].find(Boolean);
    if (error) throw error;

    const jobNames = new Map((jobs.data ?? []).map((job) => [
      job.id,
      [job.brand, job.model, job.plate, job.client_name].filter(Boolean).join(" · ") || "Job",
    ]));
    const fileNames = new Map((files.data ?? []).map((file) => [file.id, file.file_name]));

    const activities: Activity[] = [
      ...(jobHistory.data ?? []).map((entry) => ({
        id: `job-${entry.id}`,
        area: "Jobs",
        entity: jobNames.get(entry.job_id) ?? `Job ${entry.job_id.slice(0, 8)}`,
        action: entry.event,
        actorEmail: entry.actor_email,
        createdAt: entry.created_at,
        details: entry.details,
      })),
      ...(fileHistory.data ?? []).map((entry) => ({
        id: `file-${entry.id}`,
        area: "Files",
        entity: fileNames.get(entry.file_id) ?? `File ${entry.file_id.slice(0, 8)}`,
        action: record(entry.details)?.["before"] ? "job_files_update" : "job_files_insert",
        actorEmail: entry.actor_email,
        createdAt: entry.created_at,
        details: entry.details,
      })),
      ...(partHistory.data ?? []).map((entry) => ({
        id: `part-${entry.id}`,
        area: "Parts",
        entity: entry.part_name,
        action: entry.action,
        actorEmail: entry.actor_email,
        createdAt: entry.created_at,
        details: entry.details,
      })),
      ...(appHistory.data ?? []).map((entry) => ({
        id: `app-${entry.id}`,
        area: entry.area,
        entity: entry.entity_name,
        action: entry.action,
        actorEmail: entry.actor_email,
        createdAt: entry.created_at,
        details: entry.details,
      })),
    ];
    return activities.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 500);
  },
});
