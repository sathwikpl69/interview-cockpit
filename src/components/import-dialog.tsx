"use client";
import { useMemo, useState } from "react";
import { EXPERIENCED_FIELDS, STUDENT_FIELDS, type CandidateFields } from "@/lib/candidate";
import { buildCandidates, guessHeaderRow, guessMapping, isBlocked, type Mapping, type SheetData } from "@/lib/excel";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { NativeSelect } from "@/components/bits";

const candidateKey = (c: { usn?: string; name: string }) => (c.usn || c.name).trim().toLowerCase();

/** Preview of HR's file: pick the sheet and header row, check each column's mapping, then import. Contact columns stay locked out. */
export function ImportDialog({ sheets, fileName, kind, existing, onClose, onImport }: {
  sheets: SheetData[]; fileName: string; kind: CandidateFields["kind"]; existing: { usn?: string; name: string }[];
  onClose: () => void; onImport: (rows: CandidateFields[]) => Promise<void>;
}) {
  const fields: [keyof CandidateFields, string][] = [["name", "Name"], ...(kind === "student" ? STUDENT_FIELDS : EXPERIENCED_FIELDS)];
  const pick = (i: number) => { const rows = sheets[i].rows, h = guessHeaderRow(rows); return { sheet: i, header: h, mapping: guessMapping(rows[h] ?? []) }; };
  const firstWithName = Math.max(0, sheets.findIndex((s) => guessMapping(s.rows[guessHeaderRow(s.rows)] ?? []).includes("name")));
  const [state, setState] = useState(() => pick(firstWithName));
  const [busy, setBusy] = useState(false);
  const rows = sheets[state.sheet].rows, headers = rows[state.header] ?? [];

  const preview = useMemo(() => {
    const all = buildCandidates(rows, state.header, state.mapping, kind);
    const seen = new Set(existing.map(candidateKey)), fresh: CandidateFields[] = [];
    for (const c of all) { const k = candidateKey(c); if (!seen.has(k)) { seen.add(k); fresh.push(c); } } // also drops repeats inside the file
    return { all, fresh };
  }, [rows, state, kind, existing]);

  const setField = (col: number, f: Mapping[number]) =>
    setState((s) => ({ ...s, mapping: headers.map((_, i) => (i === col ? f : f && s.mapping[i] === f ? "" : s.mapping[i] ?? "")) })); // a field maps to one column only
  const hasName = state.mapping.includes("name");

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Import {fileName}</DialogTitle>
          <DialogDescription>Check which column goes where. Phone, email, address and other contact columns are never imported.</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3">
          {sheets.length > 1 && (
            <div className="space-y-1.5"><Label htmlFor="imp-sheet">Sheet</Label>
              <NativeSelect id="imp-sheet" value={state.sheet} onChange={(e) => setState(pick(Number(e.target.value)))}>
                {sheets.map((s, i) => <option key={i} value={i}>{s.name}</option>)}
              </NativeSelect></div>
          )}
          <div className="space-y-1.5"><Label htmlFor="imp-header">Header row (column names)</Label>
            <NativeSelect id="imp-header" value={state.header} onChange={(e) => { const h = Number(e.target.value); setState((s) => ({ ...s, header: h, mapping: guessMapping(rows[h] ?? []) })); }}>
              {rows.slice(0, 10).map((r, i) => <option key={i} value={i}>Row {i + 1}: {r.filter(Boolean).slice(0, 3).join(", ").slice(0, 50) || "(empty)"}</option>)}
            </NativeSelect></div>
        </div>

        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/50 text-left text-muted-foreground"><tr><th className="px-3 py-2 font-medium">Column in the file</th><th className="px-3 py-2 font-medium">Example</th><th className="px-3 py-2 font-medium">Goes to</th></tr></thead>
            <tbody>
              {headers.map((h, col) => {
                if (!h && !rows.slice(state.header + 1).some((r) => r[col])) return null; // fully empty column
                const blocked = isBlocked(h);
                return (
                  <tr key={col} className="border-b last:border-0">
                    <td className="px-3 py-1.5 font-medium">{h || <span className="text-muted-foreground">(no name)</span>}</td>
                    <td className="max-w-40 truncate px-3 py-1.5 text-muted-foreground">{blocked ? "hidden" : rows[state.header + 1]?.[col]}</td>
                    <td className="px-3 py-1.5">
                      {blocked ? <span className="text-muted-foreground">Never imported (contact data)</span> : (
                        <NativeSelect aria-label={`Field for column ${h || col + 1}`} className="h-8" value={state.mapping[col] ?? ""} onChange={(e) => setField(col, e.target.value as Mapping[number])}>
                          <option value="">Not imported</option>
                          {fields.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                        </NativeSelect>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <p role="status" className="text-sm">
          {!hasName ? <span className="text-destructive">Pick which column holds the candidate&apos;s name.</span>
            : <>Will add <b>{preview.fresh.length}</b> candidate(s){preview.all.length > preview.fresh.length && <>, skipping {preview.all.length - preview.fresh.length} already in this round or repeated</>}
              {preview.fresh.length > 0 && <span className="text-muted-foreground">: {preview.fresh.slice(0, 3).map((c) => c.name).join(", ")}{preview.fresh.length > 3 ? "…" : ""}</span>}.</>}
        </p>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button disabled={!hasName || !preview.fresh.length || busy} onClick={async () => { setBusy(true); try { await onImport(preview.fresh); } finally { setBusy(false); } }}>
            {busy ? "Importing…" : `Import ${preview.fresh.length || ""}`.trim()}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
