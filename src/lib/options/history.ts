// Option trades rebuilt from transaction history: every contract opened and
// closed (sold, bought back, expired, assigned or exercised), matched first
// in, first out within an account. Handles long and short (written) positions.

import { isLongTerm } from "@/lib/tax/lots";
import type { ActivityView, OptionActivityInfo } from "@/lib/snaptrade/types";

export interface OptionLot {
  /** Opening date, YYYY-MM-DD. */
  date: string;
  /** Signed: positive long, negative short. */
  contracts: number;
  /** Cash from opening these contracts: negative when bought, positive when written. */
  cash: number;
}

export interface OptionClose {
  date: string;
  /** Opening cash plus closing cash of the matched contracts. */
  gain: number;
  term: "short" | "long";
  how: "trade" | "expired" | "assigned" | "exercised";
}

export interface OptionContractHistory {
  info: OptionActivityInfo;
  closes: OptionClose[];
  /** Contracts still open after the last activity. */
  open: OptionLot[];
  /** A closing trade had no opening trade in the history (history starts too late). */
  unmatched: boolean;
}

const EPS = 1e-9;
const sign = (x: number) => (x > 0 ? 1 : x < 0 ? -1 : 0);

const CLOSING_EVENTS: Record<string, OptionClose["how"]> = {
  OPTIONEXPIRATION: "expired",
  OPTIONASSIGNMENT: "assigned",
  OPTIONEXERCISE: "exercised",
};

/** +1 for a buy, -1 for a sale, 0 when the activity isn't an option trade. */
function tradeDirection(a: ActivityView): number {
  const action = a.option?.action ?? "";
  if (action.startsWith("BUY")) return 1;
  if (action.startsWith("SELL")) return -1;
  if (a.type === "BUY") return 1;
  if (a.type === "SELL") return -1;
  return 0;
}

/** Same-day order: opening trades, then closing trades, then expirations and assignments. */
function sameDayRank(a: ActivityView): number {
  if (CLOSING_EVENTS[a.type]) return 2;
  return a.option?.action?.endsWith("TO_CLOSE") ? 1 : 0;
}

/**
 * Every option contract traded in one account. For tax purposes the premium
 * of an exercised or assigned contract moves into the stock's cost; here it's
 * closed at $0 so the option's own result is visible (the total is the same
 * once the stock is sold).
 */
export function optionHistories(activities: ActivityView[]): Map<string, OptionContractHistory> {
  const out = new Map<string, OptionContractHistory>();
  const rows = activities
    .filter((a) => a.option)
    .sort((a, b) => a.date.localeCompare(b.date) || sameDayRank(a) - sameDayRank(b));

  for (const a of rows) {
    const info = a.option!;
    let h = out.get(info.symbol);
    if (!h) out.set(info.symbol, (h = { info, closes: [], open: [], unmatched: false }));
    const date = a.date.slice(0, 10);
    const held = h.open.reduce((s, l) => s + l.contracts, 0);
    const contracts = Math.abs(a.units ?? 0);

    const event = CLOSING_EVENTS[a.type];
    if (event) {
      // Closes what's open (all of it when the broker doesn't say how many), at $0 for the option itself.
      const qty = Math.min(contracts || Math.abs(held), Math.abs(held));
      if (qty > EPS) close(h, date, -sign(held) * qty, 0, event);
      continue;
    }

    const dir = tradeDirection(a);
    if (dir === 0 || contracts < EPS) continue;
    const signed = dir * contracts;
    const gross = Math.abs(a.amount ?? 0) || contracts * info.multiplier * Math.abs(a.price ?? 0);
    const cash = -dir * gross; // buying costs money, writing or selling brings it in
    const closesExisting = held !== 0 && sign(held) !== dir;

    if (!closesExisting) {
      if (info.action?.endsWith("TO_CLOSE")) {
        h.unmatched = true; // closing something opened before the history starts
        continue;
      }
      h.open.push({ date, contracts: signed, cash });
      continue;
    }
    const closing = Math.min(contracts, Math.abs(held));
    close(h, date, dir * closing, (cash * closing) / contracts, "trade");
    const rest = contracts - closing;
    if (rest > EPS) h.open.push({ date, contracts: dir * rest, cash: (cash * rest) / contracts });
  }
  return out;
}

/** Matches `signedQty` (opposite to the open position) against the oldest lots. */
function close(h: OptionContractHistory, date: string, signedQty: number, closeCash: number, how: OptionClose["how"]) {
  let left = Math.abs(signedQty);
  const total = left;
  while (left > EPS && h.open.length > 0) {
    const lot = h.open[0];
    const take = Math.min(left, Math.abs(lot.contracts));
    const lotCash = (lot.cash * take) / Math.abs(lot.contracts);
    const gain = lotCash + (closeCash * take) / total;
    // A written option's gain is short term however long it was open.
    const term = lot.contracts > 0 && isLongTerm(lot.date, date) ? "long" : "short";
    h.closes.push({ date, gain, term, how });
    lot.contracts -= sign(lot.contracts) * take;
    lot.cash -= lotCash;
    left -= take;
    if (Math.abs(lot.contracts) <= EPS) h.open.shift();
  }
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "NVDA $150 Call · Jan 16, 2026" */
export function optionLabel(o: {
  underlying: string | null;
  optionType: "CALL" | "PUT" | null;
  strike: number | null;
  expiration: string | null;
}): string {
  const strike = o.strike === null ? "" : ` $${Number(o.strike.toFixed(2))}`;
  const type = o.optionType ? ` ${o.optionType === "CALL" ? "Call" : "Put"}` : "";
  const exp = o.expiration
    ? ` · ${MONTHS[Number(o.expiration.slice(5, 7)) - 1]} ${Number(o.expiration.slice(8, 10))}, ${o.expiration.slice(0, 4)}`
    : "";
  return `${o.underlying ?? "Option"}${strike}${type}${exp}`;
}
