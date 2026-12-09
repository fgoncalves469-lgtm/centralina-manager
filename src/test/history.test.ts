import { describe, expect, it } from "vitest";
import { changedFields } from "@/lib/history";
import { tabsFor } from "@/lib/jobs";

describe("Application history", () => {
  it("returns only fields whose values changed", () => {
    expect(changedFields({
      before: { status: "read", client_name: "Fabio", notes: null },
      after: { status: "done", client_name: "Fabio", notes: "Ready" },
    })).toEqual([
      { field: "status", from: "read", to: "done" },
      { field: "notes", from: null, to: "Ready" },
    ]);
  });

  it("does not treat a creation snapshot as a list of edits", () => {
    expect(changedFields({ before: null, after: { name: "New vehicle" } })).toEqual([]);
  });

  it("exposes application history only to administrators", () => {
    expect(tabsFor("admin").some((tab) => tab.to === "/history")).toBe(true);
    expect(tabsFor("viewer").some((tab) => tab.to === "/history")).toBe(false);
    expect(tabsFor("contributor").some((tab) => tab.to === "/history")).toBe(false);
  });
});
