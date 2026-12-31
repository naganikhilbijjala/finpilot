// View models: the only SnapTrade-derived shapes that leave the server.

export interface AccountView {
  id: string;
  name: string;
  institution: string;
  /** Last 4 characters only. */
  maskedNumber: string;
  /** The broker's account type, e.g. "Individual", "Roth IRA"; null when not reported. */
  rawType?: string | null;
  totalValue: number | null;
  cash: number | null;
  currency: string | null;
  holdingsSyncedAt: string | null;
  initialSyncCompleted: boolean | null;
  /** True when SnapTrade has lost access to the brokerage, so these amounts no longer update. */
  disconnected?: boolean;
}

export interface PositionView {
  ticker: string;
  description: string | null;
  /** SnapTrade instrument kind (stock, etf, option, ...), lowercase. */
  kind: string | null;
  units: number;
  price: number | null;
  averageCost: number | null;
  marketValue: number | null;
  unrealizedPnl: number | null;
  unrealizedPct: number | null;
  currency: string | null;
  cashEquivalent: boolean;
}

/** An open option contract position. Prices are per share; one contract covers `multiplier` shares. */
export interface OptionPositionView {
  /** OCC symbol, unique per contract. */
  symbol: string;
  underlying: string;
  optionType: "CALL" | "PUT";
  strike: number;
  /** YYYY-MM-DD. */
  expiration: string;
  multiplier: number;
  /** Positive long, negative short (written). */
  contracts: number;
  price: number | null;
  averageCost: number | null;
  /** contracts × multiplier × price; negative for short positions (what it would cost to close). */
  marketValue: number | null;
  costBasis: number | null;
  unrealizedPnl: number | null;
  currency: string | null;
}

export interface AccountSnapshot {
  account: AccountView;
  /** Stocks, ETFs, funds, crypto... Options are in `options`. */
  positions: PositionView[];
  options?: OptionPositionView[];
}

export interface SnapshotFailure {
  accountId: string;
  accountName: string;
  message: string;
}

export interface SnapshotResult {
  /** When this app retrieved the data (not a brokerage sync time). */
  fetchedAt: string;
  accounts: AccountSnapshot[];
  failures: SnapshotFailure[];
}

/** A brokerage activity reduced to the fields return calculations need. */
export interface ActivityView {
  id: string | null;
  /** ISO timestamp of the transaction. */
  date: string;
  /** SnapTrade's normalized type: BUY, SELL, DIVIDEND, REI, CONTRIBUTION, ... */
  type: string;
  ticker: string | null;
  units: number | null;
  price: number | null;
  /** Signed from the account's view: buys/withdrawals negative, sells/deposits positive. */
  amount: number | null;
  isOption: boolean;
  /** Contract details for option trades and expiration/assignment/exercise events. */
  option?: OptionActivityInfo | null;
}

export interface OptionActivityInfo {
  /** OCC symbol. */
  symbol: string;
  underlying: string | null;
  optionType: "CALL" | "PUT" | null;
  strike: number | null;
  /** YYYY-MM-DD. */
  expiration: string | null;
  multiplier: number;
  /** BUY_TO_OPEN, BUY_TO_CLOSE, SELL_TO_OPEN, SELL_TO_CLOSE when the broker says. */
  action: string | null;
}
