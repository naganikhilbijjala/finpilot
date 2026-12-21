// Fund expense ratios from the SEC. Since mid-2024 every mutual fund and ETF
// files a "tailored shareholder report" (N-CSR annual, N-CSRS semi-annual)
// with machine-readable XBRL, which includes each share class's expense ratio
// (oef:ExpenseRatioPct, annualised, as a fraction: 0.0003 = 0.03%).

/** Share class ids ("C000007773") a filing covers, from its index-headers page. */
export function classIdsInHeader(header: string): Set<string> {
  return new Set([...header.matchAll(/<CLASS-CONTRACT-ID>\s*(C\d{9})/g)].map((m) => m[1]));
}

export interface ClassExpense {
  /** Annual expense ratio as a fraction (0.0003 = 0.03%). */
  ratio: number;
  /** End of the reporting period it describes. */
  periodEnd: string;
}

// Anything above this is a parsing mistake, not a real fund fee.
const MAX_PLAUSIBLE = 0.1;

/** Expense ratio per share class from a report's XBRL instance. */
export function parseExpenseRatios(xml: string): Map<string, ClassExpense> {
  const contexts = new Map<string, { classId: string; end: string }>();
  for (const m of xml.matchAll(/<(?:xbrli:)?context\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/(?:xbrli:)?context>/g)) {
    const classId = m[2].match(/ClassAxis"\s*>\s*[\w-]*:?(C\d{9})Member\s*</)?.[1];
    const end = m[2].match(/<(?:xbrli:)?(?:endDate|instant)>\s*(\d{4}-\d{2}-\d{2})/)?.[1];
    if (classId && end) contexts.set(m[1], { classId, end });
  }

  const out = new Map<string, ClassExpense>();
  for (const m of xml.matchAll(/<oef:ExpenseRatioPct\b([^>]*)>\s*([^<]+?)\s*</g)) {
    const ref = m[1].match(/contextRef="([^"]+)"/)?.[1];
    const ctx = ref ? contexts.get(ref) : undefined;
    const ratio = Number(m[2]);
    if (!ctx || !Number.isFinite(ratio) || ratio < 0 || ratio > MAX_PLAUSIBLE) continue;
    const prev = out.get(ctx.classId);
    if (!prev || ctx.end > prev.periodEnd) out.set(ctx.classId, { ratio, periodEnd: ctx.end });
  }
  return out;
}
