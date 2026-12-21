import "server-only";
import { loadFundFiling } from "@/lib/exposure/load";
import {
  CANDIDATES,
  chooseAlternatives,
  MIN_OVERLAP_PCT,
  holdingWeights,
  overlapPct,
  type Alternative,
} from "./alternatives";
import { expenseRatioFor } from "./loadFees";
import { assetOf, sameAssetFunds } from "./publishedFees";

const weightsOf = async (ticker: string) => {
  const filing = await loadFundFiling(ticker).catch(() => null);
  return filing ? holdingWeights(filing.holdings) : null;
};

/**
 * Cheaper funds holding much the same as `ticker`. The candidates' holdings
 * and fees come from the same SEC caches as everything else, so after the
 * first lookup this is quick for every user.
 */
export async function alternativesFor(ticker: string, ratio: number): Promise<Alternative[]> {
  const asset = assetOf(ticker);
  if (asset) {
    return chooseAlternatives(
      ratio,
      sameAssetFunds(asset)
        .filter((f) => f.ticker !== ticker.toUpperCase())
        .map((f) => ({ ...f, overlap: null })),
    );
  }

  const mine = await weightsOf(ticker);
  if (!mine || mine.size === 0) return [];
  const self = ticker.toUpperCase();
  const close = (
    await Promise.all(
      CANDIDATES.filter((c) => c !== self).map(async (c) => {
        const theirs = await weightsOf(c);
        return theirs ? { ticker: c, overlap: overlapPct(mine, theirs) } : null;
      }),
    )
  ).filter((c): c is { ticker: string; overlap: number } => c !== null && c.overlap >= MIN_OVERLAP_PCT);

  // Fees only for the close matches: fewer SEC lookups.
  const priced = await Promise.all(
    close.map(async (c): Promise<Alternative | null> => {
      const fee = await expenseRatioFor(c.ticker).catch(() => null);
      return fee ? { ...c, ratio: fee.ratio } : null;
    }),
  );
  return chooseAlternatives(
    ratio,
    priced.filter((p) => p !== null),
  );
}
