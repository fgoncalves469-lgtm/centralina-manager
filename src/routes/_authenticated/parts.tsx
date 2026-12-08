import { useState } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery, useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, History, Pencil, Plus, Search, SlidersHorizontal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { myRoleQuery } from "@/lib/jobs";
import { stockAfter, PART_VEHICLES, PART_CATEGORIES, NO_CATEGORY, categoryOptions, modelsForPartBrand, partVehicle } from "@/lib/parts";

type Part = Tables<"parts">;
type MoveType = "in" | "out" | "adjust";

const TITLE = "Parts — Apex Bleu";
const DESC = "Workshop parts stock with entries, exits, adjustments and movement history.";

const partsQuery = () =>
  queryOptions({
    queryKey: ["parts"],
    queryFn: async () => {
      const { data, error } = await supabase.from("parts").select("*").order("name");
      if (error) throw error;
      return data;
    },
  });

const movementsQuery = (partId: string | null) =>
  queryOptions({
    queryKey: ["part-movements", partId],
    queryFn: async () => {
      let q = supabase.from("part_movements").select("*").order("created_at", { ascending: false }).limit(100);
      if (partId) q = q.eq("part_id", partId);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },
  });

export const Route = createFileRoute("/_authenticated/parts")({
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
    await context.queryClient.ensureQueryData(partsQuery());
  },
  component: PartsPage,
});

const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString() : "—");
const TYPE_LABEL: Record<string, string> = { in: "In", out: "Out", adjust: "Adjust", delete: "Deleted" };

function PartsPage() {
  const { data: parts } = useSuspenseQuery(partsQuery());
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Part | "new" | null>(null);
  const [moving, setMoving] = useState<{ part: Part; type: MoveType } | null>(null);
  const [historyFor, setHistoryFor] = useState<Part | "all" | null>(null);

  const s = search.trim().toLowerCase();
  const list = parts.filter((p) =>
    !s || [p.name, p.model, p.category, p.location].some((v) => v?.toLowerCase().includes(s)),
  );
  const total = parts.reduce((a, p) => a + p.quantity, 0);
  const empty = parts.filter((p) => p.quantity === 0).length;
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["parts"] });
    qc.invalidateQueries({ queryKey: ["part-movements"] });
  };

  async function remove(p: Part) {
    if (!confirm(`Delete "${p.name}"? The movement history is kept.`)) return;
    const { error } = await supabase.from("parts").delete().eq("id", p.id);
    if (error) { toast.error("Could not delete the part."); return; }
    toast.success("Part deleted");
    refresh();
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-5xl">Parts</h1>
          <p className="text-sm text-muted-foreground">
            {parts.length} parts · {total} units in stock · {empty} out of stock
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setHistoryFor("all")}><History /> <span className="hidden sm:inline">History</span></Button>
          <Button onClick={() => setEditing("new")}><Plus /> <span className="hidden sm:inline">New part</span></Button>
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="Search name, model, category or location" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {list.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          {parts.length === 0 ? "No parts yet. Add the first one with New part." : "No parts match your search."}
        </p>
      ) : (
        <ul className="divide-y border-y">
          {list.map((p) => (
            <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-3 sm:flex sm:items-center">
              <div className="min-w-0 sm:flex-1">
                <p className="truncate font-semibold">{p.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {[p.model, p.category, p.location && `📍 ${p.location}`].filter(Boolean).join(" · ") || "—"}
                  {" · last move "}{fmt(p.last_movement_at)}
                </p>
              </div>
              <span className={`stat-num shrink-0 text-right text-2xl ${p.quantity === 0 ? "text-destructive" : ""}`}>{p.quantity}</span>
              <div className="col-span-2 flex flex-wrap gap-1 sm:col-span-1">
                <Button size="sm" variant="outline" onClick={() => setMoving({ part: p, type: "in" })} aria-label={`Stock in ${p.name}`}><ArrowDown /> In</Button>
                <Button size="sm" variant="outline" onClick={() => setMoving({ part: p, type: "out" })} disabled={p.quantity === 0} aria-label={`Stock out ${p.name}`}><ArrowUp /> Out</Button>
                <Button size="icon" variant="ghost" onClick={() => setMoving({ part: p, type: "adjust" })} aria-label={`Adjust ${p.name}`}><SlidersHorizontal /></Button>
                <Button size="icon" variant="ghost" onClick={() => setHistoryFor(p)} aria-label={`History of ${p.name}`}><History /></Button>
                <Button size="icon" variant="ghost" onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`}><Pencil /></Button>
                <Button size="icon" variant="ghost" onClick={() => remove(p)} aria-label={`Delete ${p.name}`}><Trash2 /></Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing && <PartDialog part={editing === "new" ? null : editing} parts={parts} onClose={() => setEditing(null)} onSaved={refresh} />}
      {moving && <MoveDialog {...moving} onClose={() => setMoving(null)} onSaved={refresh} />}
      {historyFor && <HistoryDialog part={historyFor === "all" ? null : historyFor} onClose={() => setHistoryFor(null)} />}
    </div>
  );
}

function PartDialog({ part, parts, onClose, onSaved }: { part: Part | null; parts: Part[]; onClose: () => void; onSaved: () => void }) {
  const initialVehicle = partVehicle(part?.model ?? null);
  const [brand, setBrand] = useState(initialVehicle.brand);
  const [f, setF] = useState({
    name: part?.name ?? "", model: initialVehicle.model, category: part?.category ?? "",
    location: part?.location ?? "", notes: part?.notes ?? "", quantity: "0",
  });
  const [busy, setBusy] = useState(false);
  const uniq = (k: "location") => [...new Set(parts.map((p) => p[k]).filter((v): v is string => !!v))];
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!f.name.trim()) { toast.error("Name is required"); return; }
    const qty = Number(f.quantity);
    if (!part && (!Number.isInteger(qty) || qty < 0)) { toast.error("Quantity must be a whole number, 0 or more"); return; }
    setBusy(true);
    const fields = {
      name: f.name.trim(), model: f.model.trim() || null, category: f.category.trim() || null,
      location: f.location.trim() || null, notes: f.notes.trim() || null,
    };
    let error;
    if (part) {
      ({ error } = await supabase.from("parts").update(fields).eq("id", part.id));
    } else {
      const res = await supabase.from("parts").insert(fields).select("id").single();
      error = res.error;
      if (!error && res.data && qty > 0) {
        ({ error } = await supabase.rpc("register_part_movement", { _part_id: res.data.id, _type: "in", _quantity: qty, _note: "Initial stock" }));
      }
    }
    setBusy(false);
    if (error) { onSaved(); toast.error("Could not save the part or initial stock. Check the list before retrying."); return; }
    toast.success(part ? "Part updated" : "Part added");
    onSaved();
    onClose();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{part ? "Edit part" : "New part"}</DialogTitle></DialogHeader>
        <form onSubmit={save} className="space-y-3">
          <div><Label htmlFor="p-name">Name</Label><Input id="p-name" value={f.name} onChange={set("name")} required /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label htmlFor="p-brand">Brand</Label>
              <Select value={brand} onValueChange={value => { setBrand(value); setF({ ...f, model: "" }); }}>
                <SelectTrigger id="p-brand"><SelectValue placeholder="Select brand" /></SelectTrigger>
                <SelectContent>{PART_VEHICLES.map(v => <SelectItem key={v.brand} value={v.brand}>{v.brand}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label htmlFor="p-model">Model</Label>
              <Select value={brand ? f.model : ""} disabled={!brand} onValueChange={value => setF({ ...f, model: value })}>
                <SelectTrigger id="p-model"><SelectValue placeholder={f.model || "Select model"} /></SelectTrigger>
                <SelectContent>{modelsForPartBrand(brand).map(model => <SelectItem key={model} value={`${brand} ${model}`}>{model}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label htmlFor="p-cat">Category</Label>
              <Select value={f.category || NO_CATEGORY} onValueChange={value => setF({ ...f, category: value === NO_CATEGORY ? "" : value })}>
                <SelectTrigger id="p-cat"><SelectValue placeholder="Select category" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_CATEGORY}>No category</SelectItem>
                  {categoryOptions(f.category || null).map(cat => <SelectItem key={cat} value={cat}>{cat}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div><Label htmlFor="p-loc">Location</Label><Input id="p-loc" list="l-loc" value={f.location} onChange={set("location")} /></div>
            {!part && <div><Label htmlFor="p-qty">Initial quantity</Label><Input id="p-qty" type="number" min={0} step={1} value={f.quantity} onChange={set("quantity")} /></div>}
          </div>
          <div><Label htmlFor="p-notes">Notes</Label><Textarea id="p-notes" value={f.notes} onChange={set("notes")} /></div>
          <datalist id="l-loc">{uniq("location").map((v) => <option key={v} value={v} />)}</datalist>
          {part && <p className="text-xs text-muted-foreground">To change the quantity use In, Out or Adjust, so it stays in the history.</p>}
          <Button type="submit" disabled={busy} className="w-full">{busy ? "Saving…" : "Save"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function MoveDialog({ part, type, onClose, onSaved }: { part: Part; type: MoveType; onClose: () => void; onSaved: () => void }) {
  const [qty, setQty] = useState(type === "adjust" ? String(part.quantity) : "1");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const title = { in: "Stock in", out: "Stock out", adjust: "Adjust stock" }[type];

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(qty);
    try { stockAfter(part.quantity, type, n); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Invalid quantity"); return; }
    setBusy(true);
    const { error } = await supabase.rpc("register_part_movement", { _part_id: part.id, _type: type, _quantity: n, _note: note });
    setBusy(false);
    if (error) { toast.error(error.message.includes("Not enough") ? "Not enough stock" : "Could not save the movement."); return; }
    toast.success("Stock updated");
    onSaved();
    onClose();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{title} — {part.name}</DialogTitle></DialogHeader>
        <form onSubmit={save} className="space-y-3">
          <p className="text-sm text-muted-foreground">Current stock: {part.quantity}</p>
          <div><Label htmlFor="m-qty">{type === "adjust" ? "New stock" : "Quantity"}</Label>
            <Input id="m-qty" type="number" min={type === "adjust" ? 0 : 1} step={1} value={qty} onChange={(e) => setQty(e.target.value)} autoFocus /></div>
          <div><Label htmlFor="m-note">Note</Label><Input id="m-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional, e.g. used on job or supplier" /></div>
          <Button type="submit" disabled={busy} className="w-full">{busy ? "Saving…" : "Confirm"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function HistoryDialog({ part, onClose }: { part: Part | null; onClose: () => void }) {
  const { data, isLoading } = useQuery(movementsQuery(part?.id ?? null));
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{part ? `History — ${part.name}` : "Stock history"}</DialogTitle></DialogHeader>
        {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : !data?.length ? (
          <p className="text-sm text-muted-foreground">No movements yet.</p>
        ) : (
          <ul className="divide-y text-sm">
            {data.map((m) => (
              <li key={m.id} className="py-2">
                <div className="flex justify-between gap-2">
                  <span className="font-semibold">{TYPE_LABEL[m.type]} {m.type === "adjust" ? `→ ${m.quantity}` : m.type === "delete" ? "" : m.quantity}{!part && ` · ${m.part_name}`}</span>
                  <span className="shrink-0 text-muted-foreground">stock {m.stock_after}</span>
                </div>
                <p className="text-xs text-muted-foreground">{new Date(m.created_at).toLocaleString()} · {m.user_email ?? "—"}{m.note && ` · ${m.note}`}</p>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
