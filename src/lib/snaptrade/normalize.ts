import type {
  AccountPosition,
  Balance,
  BrokerageAuthorization,
  ConnectionAccount,
  InvestmentAccount,
} from "snaptrade-typescript-sdk";
import type { AccountUniversalActivity } from "snaptrade-typescript-sdk";
import type { AccountView, ActivityView, OptionActivityInfo, OptionPositionView, PositionView } from "./types";

/** Accepts numbers or numeric strings (the positions API returns strings). */
const num = (v: number | string | null | undefined): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

// Contract multipliers aren't reported, so value/P&L stay unknown for these.
const DERIVATIVE_KINDS = new Set(["option", "future", "future_option", "cfd"]);

export function maskAccountNumber(value: string | null | undefined): string {
  const v = (value ?? "").trim();
  return v ? `••••${v.slice(-4)}` : "••••";
}

/** Connection id -> institution name ("Robinhood"), for labelling accounts. */
export function institutionNames(connections: BrokerageAuthorization[] | null | undefined): Map<string, string> {
  const out = new Map<string, string>();
  for (const c of connections ?? []) {
    const name = c.brokerage?.display_name?.trim() || c.brokerage?.name?.trim() || c.name?.trim();
    if (c.id && name) out.set(c.id, name);
  }
  return out;
}

/**
 * Investment accounts only: the other kinds listAllUserAccounts can return
 * (bank deposits, lines of credit, annuities) hold no positions.
 */
export const isInvestmentAccount = (a: ConnectionAccount): a is InvestmentAccount => a.kind === "investment";

/** An account from listAllUserAccounts (the replacement for the deprecated listUserAccounts). */
export function normalizeInvestmentAccount(
  account: InvestmentAccount,
  institution: string,
  balances?: Balance[] | null
): AccountView {
  const balance = balances?.[0];
  return {
    id: account.id,
    name: account.display_name?.trim() || institution,
    institution,
    maskedNumber: maskAccountNumber(account.masked_account_number),
    rawType: account.raw_type?.trim() || null,
    totalValue: num(account.net_value?.amount),
    cash: num(balance?.cash),
    currency: account.net_value?.currency ?? balance?.currency?.code ?? null,
    holdingsSyncedAt: account.sync_status?.positions ?? null,
    initialSyncCompleted: account.sync_status?.transactions?.initial_sync_completed ?? null,
  };
}

/** Returns null for rows without a usable ticker or unit count. */
export function normalizePosition(position: AccountPosition): PositionView | null {
  const instrument = position.instrument;
  const ticker = instrument?.symbol?.trim();
  const units = num(position.units);
  if (!ticker || units === null || units === 0) return null;

  const derivative = DERIVATIVE_KINDS.has(instrument.kind);
  const price = num(position.price);
  // cost_basis is the average purchase price per share.
  const averageCost = num(position.cost_basis);

  const marketValue = !derivative && price !== null ? units * price : null;
  const unrealizedPnl = !derivative && price !== null && averageCost !== null ? (price - averageCost) * units : null;
  const costBasis = averageCost !== null ? averageCost * units : null;
  const unrealizedPct =
    unrealizedPnl !== null && costBasis !== null && costBasis !== 0
      ? (unrealizedPnl / Math.abs(costBasis)) * 100
      : null;

  return {
    ticker,
    description:
      "description" in instrument && typeof instrument.description === "string" ? instrument.description : null,
    kind: instrument.kind ? String(instrument.kind).toLowerCase() : null,
    units,
    price,
    averageCost,
    marketValue,
    unrealizedPnl,
    unrealizedPct,
    currency: position.currency ?? null,
    cashEquivalent: position.cash_equivalent === true,
  };
}

export function normalizePositions(positions: AccountPosition[] | null | undefined): PositionView[] {
  return (positions ?? [])
    .filter((p) => p.instrument?.kind !== "option") // see normalizeOptionPositions
    .map(normalizePosition)
    .filter((p): p is PositionView => p !== null)
    .sort((a, b) => (b.marketValue ?? 0) - (a.marketValue ?? 0));
}

const dateOnly = (v: unknown): string | null => (typeof v === "string" && v.length >= 10 ? v.slice(0, 10) : null);
const optionTypeOf = (v: unknown): "CALL" | "PUT" | null => {
  const t = typeof v === "string" ? v.toUpperCase() : "";
  return t === "CALL" || t === "PUT" ? t : null;
};

/** An open option contract from the positions endpoint; null if it isn't a usable option row. */
export function normalizeOptionPosition(position: AccountPosition): OptionPositionView | null {
  const inst = position.instrument as Record<string, unknown> & {
    kind?: string;
  };
  if (inst?.kind !== "option") return null;
  const symbol = typeof inst.symbol === "string" ? inst.symbol.trim() : "";
  const contracts = num(position.units);
  const optionType = optionTypeOf(inst.option_type);
  const expiration = dateOnly(inst.expiration_date);
  if (!symbol || contracts === null || contracts === 0 || !optionType || !expiration) return null;

  const underlyingInst = inst.underlying as { symbol?: unknown } | undefined;
  const underlying =
    typeof underlyingInst?.symbol === "string" ? underlyingInst.symbol.trim() : symbol.split(/\s|\d/)[0];
  const multiplier = num(inst.multiplier as string) ?? 100;
  const price = num(position.price);
  const averageCost = num(position.cost_basis); // per share for options
  const marketValue = price !== null ? contracts * multiplier * price : null;
  const costBasis = averageCost !== null ? contracts * multiplier * averageCost : null;
  return {
    symbol,
    underlying,
    optionType,
    strike: num(inst.strike_price as string) ?? 0,
    expiration,
    multiplier,
    contracts,
    price,
    averageCost,
    marketValue,
    costBasis,
    unrealizedPnl: marketValue !== null && costBasis !== null ? marketValue - costBasis : null,
    currency: position.currency ?? null,
  };
}

export function normalizeOptionPositions(positions: AccountPosition[] | null | undefined): OptionPositionView[] {
  return (positions ?? [])
    .map(normalizeOptionPosition)
    .filter((p): p is OptionPositionView => p !== null)
    .sort((a, b) => a.expiration.localeCompare(b.expiration) || a.underlying.localeCompare(b.underlying));
}

function optionInfo(activity: AccountUniversalActivity): OptionActivityInfo | null {
  const o = activity.option_symbol;
  if (!o?.ticker) return null;
  return {
    symbol: o.ticker.trim(),
    underlying: o.underlying_symbol?.symbol?.trim() || null,
    optionType: optionTypeOf(o.option_type),
    strike: num(o.strike_price),
    expiration: dateOnly(o.expiration_date),
    multiplier: o.is_mini_option ? 10 : 100,
    action: activity.option_type?.trim().toUpperCase() || null,
  };
}

/** Returns null when the activity has no usable date or type. */
export function normalizeActivity(activity: AccountUniversalActivity): ActivityView | null {
  const date = activity.trade_date ?? null;
  const type = activity.type?.trim().toUpperCase();
  if (!date || !type || isNaN(new Date(date).getTime())) return null;

  return {
    id: activity.id ?? null,
    date,
    type,
    ticker: activity.symbol?.symbol?.trim() || null,
    units: num(activity.units),
    price: num(activity.price),
    amount: num(activity.amount),
    isOption: Boolean(activity.option_symbol),
    option: optionInfo(activity),
  };
}
