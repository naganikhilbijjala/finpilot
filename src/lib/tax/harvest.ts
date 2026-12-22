// The tax-loss finder: holdings in taxable accounts that are worth less than
// you paid, how much of each loss is short or long term, and whether a recent
// purchase would trip the wash-sale rule. Plus a federal tax estimate.

import { optionHistories, optionLabel } from "@/lib/options/history";
import type { AccountView, ActivityView, OptionPositionView, PositionView } from "@/lib/snaptrade/types";
import { fifoLots, isLongTerm, reconcileLots } from "./lots";

/** Account types where gains and losses aren't taxed year by year. */
const SHELTERED =
  /\b(IRA|ROTH|401\s?\(?K\)?|403\s?\(?B\)?|457|HSA|SEP|SIMPLE|KEOGH|529|ESA|TFSA|RRSP|RRIF|RESP|PENSION|RETIREMENT|CUSTODIAL IRA)\b/i;

export function isTaxSheltered(account: Pick<AccountView, "name" | "rawType">): boolean {
  return SHELTERED.test(account.rawType ?? "") || SHELTERED.test(account.name);
}

export const WASH_DAYS = 30;
/** Losses smaller than this aren't worth listing. */
const MIN_LOSS = 1;

export interface RecentBuy {
  date: string;
  accountName: string;
  units: number;
  sheltered: boolean;
  /** Set when the purchase was an option, e.g. "NVDA $150 Call" (buying calls can also trigger the rule). */
  what?: string;
}

export interface HarvestCandidate {
  accountId: string;
  accountName: string;
  /** Stock ticker, or the option contract's label ("NVDA $150 Call · Jan 16, 2026"). */
  ticker: string;
  kind: "stock" | "option";
  description: string | null;
  /** Shares, or contracts for options (negative when written). */
  units: number;
  value: number;
  costBasis: number;
  /** Negative: the loss you'd realize by selling everything now. */
  loss: number;
  /** Split by holding period from the rebuilt lots; null when the history doesn't reconcile. */
  shortTerm: number | null;
  longTerm: number | null;
  /** Lots worth more than they cost, included in `loss` (selling everything nets them). */
  lotsAtGain: number;
  /** Purchases of the same ticker in the last 30 days, in any account (IRAs count too). */
  recentBuys: RecentBuy[];
}

export interface RealizedThisYear {
  short: number;
  long: number;
  /** False if some sale couldn't be matched to purchases (history starts too late). */
  complete: boolean;
}

export interface HarvestScan {
  candidates: HarvestCandidate[];
  realized: RealizedThisYear;
  shelteredAccounts: string[];
  taxableAccounts: string[];
}

export interface AccountInput {
  account: AccountView;
  positions: PositionView[];
  options?: OptionPositionView[];
  activities: ActivityView[];
}

const daysBefore = (iso: string, days: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);

export function scanForLosses(accounts: AccountInput[], today: string): HarvestScan {
  const year = today.slice(0, 4);
  const windowStart = daysBefore(today, WASH_DAYS);
  const candidates: HarvestCandidate[] = [];
  const realized: RealizedThisYear = { short: 0, long: 0, complete: true };

  // Every recent purchase, across all accounts, for wash-sale checks.
  const recent = new Map<string, RecentBuy[]>();
  const add = (key: string, buy: RecentBuy) => recent.set(key, [...(recent.get(key) ?? []), buy]);
  for (const { account, activities } of accounts) {
    for (const a of activities) {
      const date = a.date.slice(0, 10);
      if (a.option) {
        // Bought options: the same contract, and calls also count against their stock.
        const bought = a.option.action ? a.option.action.startsWith("BUY") : a.type === "BUY";
        if (!bought || date < windowStart || date > today) continue;
        const buy = {
          date,
          accountName: account.name,
          units: Math.abs(a.units ?? 0),
          sheltered: isTaxSheltered(account),
          what: optionLabel(a.option).split(" · ")[0],
        };
        add(a.option.symbol, buy);
        if (a.option.optionType === "CALL" && a.option.underlying) add(a.option.underlying, buy);
        continue;
      }
      if ((a.type !== "BUY" && a.type !== "REI") || !a.ticker || a.isOption || date < windowStart || date > today)
        continue;
      add(a.ticker, {
        date,
        accountName: account.name,
        units: Math.abs(a.units ?? 0),
        sheltered: isTaxSheltered(account),
      });
    }
  }

  for (const { account, positions, options, activities } of accounts) {
    if (isTaxSheltered(account)) continue;

    // Closed option trades count too.
    const optionHistory = optionHistories(activities);
    for (const h of optionHistory.values()) {
      if (h.unmatched) realized.complete = false;
      for (const c of h.closes) if (c.date.startsWith(year)) realized[c.term] += c.gain;
    }

    // Open options worth less than paid (or costing more to buy back than the premium received).
    for (const o of options ?? []) {
      if (o.price === null || o.unrealizedPnl === null || o.marketValue === null || o.costBasis === null) continue;
      if (o.unrealizedPnl > -MIN_LOSS) continue;
      let shortTerm: number | null = null;
      let longTerm: number | null = null;
      let lotsAtGain = 0;
      const open = optionHistory.get(o.symbol)?.open ?? [];
      const held = open.reduce((s, l) => s + l.contracts, 0);
      if (open.length > 0 && Math.abs(held - o.contracts) < 1e-6) {
        shortTerm = 0;
        longTerm = 0;
        for (const lot of open) {
          const pnl = lot.contracts * o.multiplier * o.price + lot.cash;
          if (pnl > 0) lotsAtGain++;
          // Written options are always short term.
          if (lot.contracts > 0 && isLongTerm(lot.date, today)) longTerm += pnl;
          else shortTerm += pnl;
        }
      }
      candidates.push({
        accountId: account.id,
        accountName: account.name,
        ticker: optionLabel(o),
        kind: "option",
        description: null,
        units: o.contracts,
        value: o.marketValue,
        costBasis: o.costBasis,
        loss: o.unrealizedPnl,
        shortTerm,
        longTerm,
        lotsAtGain,
        recentBuys: (recent.get(o.symbol) ?? []).sort((a, b) => b.date.localeCompare(a.date)),
      });
    }

    // Gains and losses already realized this year, from every ticker sold.
    const sold = new Set(activities.filter((a) => a.type === "SELL" && a.ticker && !a.isOption).map((a) => a.ticker!));
    for (const ticker of sold) {
      const history = fifoLots(activities, ticker);
      if (!history.complete && history.realized.some((r) => r.date.startsWith(year))) realized.complete = false;
      for (const r of history.realized) {
        if (!r.date.startsWith(year)) continue;
        realized[r.term] += r.proceeds - r.cost;
      }
    }

    for (const p of positions) {
      if (p.cashEquivalent || p.kind === "option" || p.price === null || p.averageCost === null || p.units <= 0)
        continue;
      const value = p.marketValue ?? p.units * p.price;
      const costBasis = p.averageCost * p.units;
      const loss = value - costBasis;
      if (loss > -MIN_LOSS) continue;

      let shortTerm: number | null = null;
      let longTerm: number | null = null;
      let lotsAtGain = 0;
      const lots = reconcileLots(fifoLots(activities, p.ticker).lots, p.units, costBasis);
      if (lots) {
        shortTerm = 0;
        longTerm = 0;
        for (const lot of lots) {
          const pnl = lot.units * p.price - lot.cost;
          if (pnl > 0) lotsAtGain++;
          // Sold today, would this lot count as long term?
          if (isLongTerm(lot.date, today)) longTerm += pnl;
          else shortTerm += pnl;
        }
      }

      candidates.push({
        accountId: account.id,
        accountName: account.name,
        ticker: p.ticker,
        kind: "stock",
        description: p.description,
        units: p.units,
        value,
        costBasis,
        loss,
        shortTerm,
        longTerm,
        lotsAtGain,
        recentBuys: (recent.get(p.ticker) ?? []).sort((a, b) => b.date.localeCompare(a.date)),
      });
    }
  }

  candidates.sort((a, b) => a.loss - b.loss);
  const taxable = accounts.filter((a) => !isTaxSheltered(a.account)).map((a) => a.account.name);
  const sheltered = accounts.filter((a) => isTaxSheltered(a.account)).map((a) => a.account.name);
  return { candidates, realized, shelteredAccounts: sheltered, taxableAccounts: taxable };
}

// ---- Federal tax estimate -------------------------------------------------

export const ORDINARY_LOSS_LIMIT = 3000;

/** Long-term capital gains rate that goes with an ordinary bracket (single filer, roughly). */
export function longTermRate(bracket: number): number {
  return bracket <= 0.12 ? 0 : bracket >= 0.37 ? 0.2 : 0.15;
}

export interface NetResult {
  /** Federal tax on the year's net capital gains; negative when a net loss reduces tax on income. */
  tax: number;
  /** Net loss deducted from ordinary income (up to $3,000). */
  deduction: number;
  /** Net loss left over for next year. */
  carryforward: number;
  /** Net gains left after netting, by type. */
  shortGain: number;
  longGain: number;
}

/**
 * Nets short and long-term results the way Schedule D does: each side nets
 * within itself, then a loss on one side offsets a gain on the other. A net
 * loss reduces ordinary income by up to $3,000; the rest carries forward.
 */
export function netCapitalGains(short: number, long: number, bracket: number): NetResult {
  let s = short;
  let l = long;
  if (s < 0 && l > 0) {
    l += s;
    s = 0;
    if (l < 0) ((s = l), (l = 0));
  } else if (l < 0 && s > 0) {
    s += l;
    l = 0;
    if (s < 0) ((l = s), (s = 0));
  }
  if (s >= 0 && l >= 0) {
    return { tax: s * bracket + l * longTermRate(bracket), deduction: 0, carryforward: 0, shortGain: s, longGain: l };
  }
  const net = -(Math.min(s, 0) + Math.min(l, 0));
  const deduction = Math.min(ORDINARY_LOSS_LIMIT, net);
  return { tax: -deduction * bracket, deduction, carryforward: net - deduction, shortGain: 0, longGain: 0 };
}

export interface HarvestEstimate {
  before: NetResult;
  after: NetResult;
  /** Federal tax saved this year. */
  saved: number;
  harvested: number;
  /** Of the harvested loss: cancelling gains, against income, carried forward. */
  offsetsGains: number;
  againstIncome: number;
  carriedForward: number;
}

export function estimateHarvest(
  realized: { short: number; long: number },
  harvest: { short: number; long: number },
  bracket: number,
): HarvestEstimate {
  const before = netCapitalGains(realized.short, realized.long, bracket);
  const after = netCapitalGains(realized.short + harvest.short, realized.long + harvest.long, bracket);
  const harvested =
    -(Math.min(harvest.short, 0) + Math.min(harvest.long, 0)) - Math.max(harvest.short, 0) - Math.max(harvest.long, 0);
  const gainsBefore = before.shortGain + before.longGain;
  const gainsAfter = after.shortGain + after.longGain;
  return {
    before,
    after,
    saved: before.tax - after.tax,
    harvested,
    offsetsGains: gainsBefore - gainsAfter,
    againstIncome: after.deduction - before.deduction,
    carriedForward: after.carryforward - before.carryforward,
  };
}
