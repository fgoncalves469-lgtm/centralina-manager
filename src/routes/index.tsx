import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Apex Bleu — ECU tuning manager" },
      { name: "description", content: "Sign in to manage ECU reads, maps, notes and logs." },
      { property: "og:title", content: "Apex Bleu — ECU tuning manager" },
      { property: "og:description", content: "Sign in to manage ECU reads, maps, notes and logs." },
    ],
  }),
  beforeLoad: () => {
    throw redirect({ to: "/auth" });
  },
});
