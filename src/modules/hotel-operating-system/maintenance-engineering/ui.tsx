"use client";

import type { ReactNode } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Priority } from "./shared";

export const FIELD = "border-input bg-background h-9 min-w-0 rounded-md border px-3 text-sm";
export const TONE: Record<Priority, string> = {
  critical: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200", high: "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200",
  medium: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200", low: "bg-muted text-muted-foreground",
};
export const Chip = ({ tone = "bg-muted", children }: { tone?: string; children: ReactNode }) =>
  <span className={`inline-block rounded px-2 py-0.5 text-xs font-semibold ${tone}`}>{children}</span>;

export function Grid({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <Card className="overflow-x-auto p-0">
      <Table>
        <TableHeader><TableRow>{head.map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
        <TableBody>
          {rows.length === 0 && <TableRow><TableCell colSpan={head.length} className="text-muted-foreground py-8 text-center">Nothing here yet.</TableCell></TableRow>}
          {rows.map((r, i) => <TableRow key={i}>{r.map((c, j) => <TableCell key={j}>{c}</TableCell>)}</TableRow>)}
        </TableBody>
      </Table>
    </Card>
  );
}

function csv(name: string, head: string[], rows: string[][]) {
  const esc = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  const url = URL.createObjectURL(new Blob(["\ufeff" + [head, ...rows].map((r) => r.map(esc).join(",")).join("\n")], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url; a.download = `${name}.csv`; a.click();
  URL.revokeObjectURL(url);
}

function pdf(name: string, head: string[], rows: string[][]) {
  const doc = new jsPDF({ orientation: "landscape" });
  doc.text(name.replace(/-/g, " "), 14, 14);
  autoTable(doc, { head: [head], body: rows, startY: 20, styles: { fontSize: 8 } });
  doc.save(`${name}.pdf`);
}

export function Report({ title, name, head, rows }: { title: string; name: string; head: string[]; rows: string[][] }) {
  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold">{title}</h3>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => csv(name, head, rows)}>CSV</Button>
          <Button size="sm" variant="outline" onClick={() => pdf(name, head, rows)}>PDF</Button>
        </div>
      </div>
      <Grid head={head} rows={rows} />
    </section>
  );
}

export function Bars({ title, data }: { title: string; data: [string, number][] }) {
  const max = Math.max(1, ...data.map((d) => d[1]));
  return (
    <Card className="gap-2 p-4">
      <h3 className="font-bold">{title}</h3>
      {data.length === 0 && <p className="text-muted-foreground text-sm">No data yet.</p>}
      {data.map(([name, value]) => (
        <div key={name} className="flex items-center gap-2 text-xs">
          <span className="w-32 shrink-0 truncate">{name}</span>
          <span className="h-3 rounded bg-blue-500" style={{ width: `${(value / max) * 60}%` }} />
          <b>{value}</b>
        </div>
      ))}
    </Card>
  );
}
