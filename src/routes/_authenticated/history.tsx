import { useState } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { myRoleQuery } from "@/lib/jobs";
import { activityLines, activityQuery, activityTitle } from "@/lib/history";

const TITLE = "Change History — Apex Bleu";
const DESC = "Administrator audit trail for jobs, vehicles, files, stock, catalogue entries and user permissions.";
const AREAS = ["All activity", "Jobs", "My Garage", "Files", "Parts", "ECU Database", "Users"];

export const Route = createFileRoute("/_authenticated/history")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: async ({ context }) => {
    const role = await context.queryClient.ensureQueryData(myRoleQuery(context.user.id));
    if (role !== "admin") throw redirect({ to: "/garage" });
    await context.queryClient.ensureQueryData(activityQuery());
  },
  component: HistoryPage,
});

function HistoryPage() {
  const { data: activities } = useSuspenseQuery(activityQuery());
  const [area, setArea] = useState("All activity");
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const filtered = activities.filter((activity) => {
    if (area !== "All activity" && activity.area !== area) return false;
    if (!term) return true;
    return [activity.entity, activity.actorEmail, activityTitle(activity), ...activityLines(activity)]
      .some((value) => value?.toLowerCase().includes(term));
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-5xl">History</h1>
        <p className="text-sm text-muted-foreground">Changes across the application, with date and responsible user.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Search vehicle, file, part, user or change" value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
        <Select value={area} onValueChange={setArea}>
          <SelectTrigger aria-label="Filter history by area"><SelectValue /></SelectTrigger>
          <SelectContent>{AREAS.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}</SelectContent>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <p className="border-y py-10 text-center text-sm text-muted-foreground">
          {activities.length === 0 ? "No changes recorded yet." : "No changes match these filters."}
        </p>
      ) : (
        <ul className="divide-y border-y">
          {filtered.map((activity) => {
            const lines = activityLines(activity);
            return (
              <li key={activity.id} className="space-y-1.5 py-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary">{activity.area}</Badge>
                  <p className="font-semibold">{activityTitle(activity)}</p>
                </div>
                <p className="break-words text-sm">{activity.entity}</p>
                {lines.length > 0 && (
                  <ul className="space-y-0.5 text-xs text-muted-foreground">
                    {lines.map((line, index) => <li key={`${index}-${line}`} className="break-words">{line}</li>)}
                  </ul>
                )}
                <p className="text-xs text-muted-foreground">
                  {new Date(activity.createdAt).toLocaleString("en-GB")} · {activity.actorEmail ?? "Unknown user"}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
