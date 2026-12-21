/**
 * Fees for funds the SEC lookup can't read: older ETFs set up as unit
 * investment trusts (SPY, DIA, MDY), and trusts that hold gold, silver or
 * crypto directly (IAUM, IBIT). None of them file the fund report that carries
 * a machine-readable expense ratio. Values are the sponsor's published fee
 * before any temporary waiver. Check them once a year; they rarely change.
 */
export const PUBLISHED_FEES_CHECKED = "2026-12";

/** What a trust holds, for funds where "same holdings" means the same asset. */
export type Asset = "gold" | "silver" | "bitcoin" | "ether";

interface Published {
  ratio: number;
  asset?: Asset;
}

const PUBLISHED: Record<string, Published> = {
  SPY: { ratio: 0.000945 }, // SPDR S&P 500 ETF Trust
  DIA: { ratio: 0.0016 }, // SPDR Dow Jones Industrial Average ETF Trust
  MDY: { ratio: 0.0023 }, // SPDR S&P MidCap 400 ETF Trust

  GLD: { ratio: 0.004, asset: "gold" },
  IAU: { ratio: 0.0025, asset: "gold" },
  IAUM: { ratio: 0.0009, asset: "gold" },
  GLDM: { ratio: 0.001, asset: "gold" },
  SLV: { ratio: 0.005, asset: "silver" },

  IBIT: { ratio: 0.0025, asset: "bitcoin" },
  FBTC: { ratio: 0.0025, asset: "bitcoin" },
  GBTC: { ratio: 0.015, asset: "bitcoin" },
  BTC: { ratio: 0.0015, asset: "bitcoin" },
  BITB: { ratio: 0.002, asset: "bitcoin" },
  ARKB: { ratio: 0.0021, asset: "bitcoin" },

  ETHA: { ratio: 0.0025, asset: "ether" },
  ETH: { ratio: 0.0015, asset: "ether" },
};

const key = (ticker: string) => ticker.trim().toUpperCase();

export function publishedFee(ticker: string): number | null {
  return PUBLISHED[key(ticker)]?.ratio ?? null;
}

export function assetOf(ticker: string): Asset | null {
  return PUBLISHED[key(ticker)]?.asset ?? null;
}

/** Other trusts holding the same asset, with their fees. */
export function sameAssetFunds(asset: Asset): { ticker: string; ratio: number }[] {
  return Object.entries(PUBLISHED)
    .filter(([, p]) => p.asset === asset)
    .map(([ticker, p]) => ({ ticker, ratio: p.ratio }));
}
