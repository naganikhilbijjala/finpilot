"use client";

import { Fragment, useState } from "react";
import { SortableTh, useSort } from "@/components/ui/SortableHeader";
import { formatXIRR } from "@/lib/utils/xirr";
import { formatCAGR } from "@/lib/utils/cagr";
import type { PortfolioHolding } from "@/lib/types";
import { TickerLink } from "@/components/screener/TickerLink";
import { HoldingDetails } from "./HoldingDetails";

interface HoldingsTableProps {
  holdings: PortfolioHolding[];
}

export function HoldingsTable({ holdings }: HoldingsTableProps) {
  const [expandedTicker, setExpandedTicker] = useState<string | null>(null);
  const { sorted, sort, toggle } = useSort(holdings, {
    ticker: (h) => h.ticker,
    quantity: (h) => h.totalQuantity,
    avg: (h) => h.averagePrice,
    price: (h) => h.currentPrice,
    invested: (h) => h.totalInvested,
    value: (h) => h.currentValue,
    gain: (h) => h.absoluteGain,
    ret: (h) => h.xirr ?? h.cagr,
  });

  const toggleExpanded = (ticker: string) => {
    setExpandedTicker(expandedTicker === ticker ? null : ticker);
  };
  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
    }).format(value);
  };

  const formatPercentage = (value: number) => {
    return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
  };

  if (holdings.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500">No holdings yet. Add your first transaction to get started!</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-gray-100">
        <thead className="bg-gray-50/70">
          <tr>
            <SortableTh label="Ticker" sortKey="ticker" firstDir="asc" sort={sort} onSort={toggle} className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider" />
            <SortableTh label="Quantity" sortKey="quantity" sort={sort} onSort={toggle} className="px-5 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider" />
            <SortableTh label="Avg Price" sortKey="avg" sort={sort} onSort={toggle} className="px-5 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider" />
            <SortableTh label="Current Price" sortKey="price" sort={sort} onSort={toggle} className="px-5 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider" />
            <SortableTh label="Invested" sortKey="invested" sort={sort} onSort={toggle} className="px-5 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider" />
            <SortableTh label="Current Value" sortKey="value" sort={sort} onSort={toggle} className="px-5 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider" />
            <SortableTh label="Gain/Loss" sortKey="gain" sort={sort} onSort={toggle} className="px-5 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider" />
            <SortableTh label="Return" sortKey="ret" sort={sort} onSort={toggle} className="px-5 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider" />
          </tr>
        </thead>
        <tbody className="bg-white divide-y divide-gray-100">
          {sorted.map((holding) => {
            const isPositive = holding.absoluteGain >= 0;
            const returnMetric = holding.xirr !== null
              ? formatXIRR(holding.xirr)
              : holding.cagr !== null
              ? formatCAGR(holding.cagr)
              : "N/A";
            const isExpanded = expandedTicker === holding.ticker;

            return (
              <Fragment key={holding.ticker}>
                <tr
                  className="hover:bg-gray-50 cursor-pointer transition-colors"
                  onClick={() => toggleExpanded(holding.ticker)}
                >
                  <td className="px-5 py-4 whitespace-nowrap num">
                    <div className="flex items-center gap-2">
                      <svg
                        className={`w-4 h-4 text-gray-400 transition-transform ${
                          isExpanded ? "rotate-90" : ""
                        }`}
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M9 5l7 7-7 7"
                        />
                      </svg>
                      <div>
                        <div className="text-sm font-medium text-gray-900">
                          <TickerLink
                            ticker={holding.ticker}
                            onClick={(e) => e.stopPropagation()}
                          />
                        </div>
                        <div className="text-xs text-gray-500">
                          {holding.transactions.length} transaction(s)
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-4 whitespace-nowrap num text-right text-sm text-gray-900">
                    {holding.totalQuantity.toFixed(4)}
                  </td>
                  <td className="px-5 py-4 whitespace-nowrap num text-right text-sm text-gray-900">
                    {formatCurrency(holding.averagePrice)}
                  </td>
                  <td className="px-5 py-4 whitespace-nowrap num text-right text-sm text-gray-900">
                    {formatCurrency(holding.currentPrice)}
                  </td>
                  <td className="px-5 py-4 whitespace-nowrap num text-right text-sm text-gray-900">
                    {formatCurrency(holding.totalInvested)}
                  </td>
                  <td className="px-5 py-4 whitespace-nowrap num text-right text-sm font-medium text-gray-900">
                    {formatCurrency(holding.currentValue)}
                  </td>
                  <td className="px-5 py-4 whitespace-nowrap num text-right text-sm">
                    <div
                      className={`font-medium ${
                        isPositive ? "text-emerald-600" : "text-rose-600"
                      }`}
                    >
                      {formatCurrency(holding.absoluteGain)}
                    </div>
                    <div
                      className={`text-xs ${
                        isPositive ? "text-emerald-600" : "text-rose-600"
                      }`}
                    >
                      {formatPercentage(holding.percentageGain)}
                    </div>
                  </td>
                  <td className="px-5 py-4 whitespace-nowrap num text-right text-sm font-medium text-gray-900">
                    {returnMetric}
                  </td>
                </tr>
                {isExpanded && (
                  <tr key={`${holding.ticker}-details`}>
                    <td colSpan={8} className="p-0">
                      <HoldingDetails
                        transactions={holding.transactions}
                        currentPrice={holding.currentPrice}
                      />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
