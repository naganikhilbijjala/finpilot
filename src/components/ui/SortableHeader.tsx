"use client";

import { useState, type ReactNode } from "react";

export type SortDir = "asc" | "desc";
export type SortValue = number | string | null | undefined;
export interface SortState {
  key: string;
  dir: SortDir;
}

/** Empty values sort last in either direction; ties keep their original order. */
export function sortRows<T>(rows: T[], value: (r: T) => SortValue, dir: SortDir): T[] {
  return rows
    .map((r, i) => ({ r, i, v: value(r) ?? null }))
    .sort((a, b) => {
      if (a.v === null || b.v === null) return a.v === b.v ? a.i - b.i : a.v === null ? 1 : -1;
      const cmp =
        typeof a.v === "string" ? a.v.localeCompare(String(b.v), undefined, { numeric: true }) : a.v - (b.v as number);
      return (dir === "asc" ? cmp : -cmp) || a.i - b.i;
    })
    .map((x) => x.r);
}

/**
 * Click-to-sort for a table. Clicking a column sorts by it (numbers biggest
 * first, text A-Z), clicking again reverses, and a third click goes back to
 * the table's own order.
 */
export function useSort<T>(rows: T[], columns: Record<string, (r: T) => SortValue>, initial: SortState | null = null) {
  const [sort, setSort] = useState<SortState | null>(initial);
  const value = sort ? columns[sort.key] : undefined;
  const sorted = sort && value ? sortRows(rows, value, sort.dir) : rows;

  function toggle(key: string, firstDir: SortDir) {
    setSort((s) => {
      if (s?.key !== key) return { key, dir: firstDir };
      if (s.dir === firstDir) return { key, dir: firstDir === "asc" ? "desc" : "asc" };
      return initial;
    });
  }
  return { sorted, sort, toggle };
}

export function SortableTh({
  label,
  sortKey,
  sort,
  onSort,
  firstDir = "desc",
  className = "",
  title,
}: {
  label: ReactNode;
  sortKey: string;
  sort: SortState | null;
  onSort: (key: string, firstDir: SortDir) => void;
  /** Direction of the first click: "desc" for numbers (biggest first), "asc" for names. */
  firstDir?: SortDir;
  className?: string;
  title?: string;
}) {
  const active = sort?.key === sortKey;
  return (
    <th
      className={className}
      title={title}
      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey, firstDir)}
        className={`inline-flex items-center gap-1 uppercase tracking-wider hover:text-gray-900 ${active ? "text-gray-900" : ""}`}
      >
        {label}
        <span className="w-2 text-[10px] leading-none" aria-hidden>
          {active ? (sort.dir === "asc" ? "▲" : "▼") : ""}
        </span>
      </button>
    </th>
  );
}
