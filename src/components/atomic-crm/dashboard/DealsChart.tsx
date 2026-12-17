import { ResponsiveBar } from "@nivo/bar";
import {
  addMonths,
  eachMonthOfInterval,
  endOfMonth,
  format,
  isSameMonth,
  parseISO,
  startOfMonth,
  subMonths,
} from "date-fns";
import uniqBy from "lodash/uniqBy";
import { TrendingUp } from "lucide-react";
import { useGetList, useTranslate } from "ra-core";
import { memo, useMemo } from "react";

import { findDealLabel } from "../deals/dealUtils";
import { useConfigurationContext } from "../root/ConfigurationContext";
import type { Deal } from "../types";

const multiplier: Record<string, number> = {
  opportunity: 0.2,
  "proposal-sent": 0.5,
  "in-negociation": 0.8,
  delayed: 0.3,
};

// Weight of a deal in a stage missing from the table above, e.g. a stage added in the settings
const DEFAULT_PENDING_MULTIPLIER = 0.5;

export type DealsChartMonth = {
  date: string;
  won: number;
  pending: number;
  lost: number;
};

// The chart window: the current month, plus these many months before and after it
const MONTHS_BEFORE_CURRENT = 2;
const MONTHS_AFTER_CURRENT = 3;

export type ChartWindow = { start: Date; end: Date };

// eslint-disable-next-line react-refresh/only-export-components
export const getChartWindow = (now: Date): ChartWindow => ({
  start: startOfMonth(subMonths(now, MONTHS_BEFORE_CURRENT)),
  end: endOfMonth(addMonths(now, MONTHS_AFTER_CURRENT)),
});

const getDealMonth = (deal: Deal, now: Date): Date =>
  startOfMonth(
    deal.expected_closing_date
      ? parseISO(deal.expected_closing_date)
      : (deal.created_at ?? now),
  );

/**
 * Groups deals by expected closing month (or creation month when there is no
 * expected closing date) over a fixed window around the current month, and
 * sums their amounts: won deals in full, lost deals as a negative amount, and
 * other deals weighted by their stage. Months without deals are zeroed, and
 * deals outside the window are ignored.
 */
// eslint-disable-next-line react-refresh/only-export-components
export const getDealsChartData = (
  deals: Deal[],
  now: Date = new Date(),
): DealsChartMonth[] =>
  eachMonthOfInterval(getChartWindow(now)).map((month) => {
    const monthDeals = deals.filter((deal) =>
      isSameMonth(getDealMonth(deal, now), month),
    );
    return {
      date: format(month, "MMM"),
      won: monthDeals
        .filter((deal) => deal.stage === "won")
        .reduce((acc, deal) => acc + deal.amount, 0),
      pending: monthDeals
        .filter((deal) => !["won", "lost"].includes(deal.stage))
        .reduce(
          (acc, deal) =>
            acc +
            deal.amount *
              (multiplier[deal.stage] ?? DEFAULT_PENDING_MULTIPLIER),
          0,
        ),
      lost: monthDeals
        .filter((deal) => deal.stage === "lost")
        .reduce((acc, deal) => acc - deal.amount, 0),
    };
  });

// Format of a date-only column such as expected_closing_date
const DATE_ONLY_FORMAT = "yyyy-MM-dd";

const DEALS_PER_QUERY = 100;

const DEFAULT_LOCALE = "en-US";

export const DealsChart = memo(() => {
  const translate = useTranslate();
  const { dealStages, currency } = useConfigurationContext();
  const acceptedLanguages = navigator
    ? navigator.languages || [navigator.language]
    : [DEFAULT_LOCALE];
  const wonLabel = findDealLabel(dealStages, "won") ?? "Won";
  const lostLabel = findDealLabel(dealStages, "lost") ?? "Lost";

  const chartWindow = useMemo(() => getChartWindow(new Date()), []);
  // Two queries instead of an "@or" filter, which the FakeRest adapter turns into a full-text search
  const { data: dealsClosingInWindow, isPending: isClosingPending } =
    useGetList<Deal>("deals", {
      pagination: { perPage: DEALS_PER_QUERY, page: 1 },
      sort: { field: "expected_closing_date", order: "ASC" },
      filter: {
        "expected_closing_date@gte": format(
          chartWindow.start,
          DATE_ONLY_FORMAT,
        ),
        "expected_closing_date@lte": format(chartWindow.end, DATE_ONLY_FORMAT),
      },
    });
  // Deals without an expected closing date are charted by creation date
  const { data: dealsCreatedInWindow, isPending: isCreatedPending } =
    useGetList<Deal>("deals", {
      pagination: { perPage: DEALS_PER_QUERY, page: 1 },
      sort: { field: "created_at", order: "ASC" },
      filter: { "created_at@gte": chartWindow.start.toISOString() },
    });
  const isPending = isClosingPending || isCreatedPending;
  const months = useMemo(
    () =>
      getDealsChartData(
        uniqBy(
          [...(dealsClosingInWindow ?? []), ...(dealsCreatedInWindow ?? [])],
          "id",
        ),
      ),
    [dealsClosingInWindow, dealsCreatedInWindow],
  );

  if (isPending) return null; // FIXME return skeleton instead
  const range = months.reduce(
    (acc, month) => {
      acc.min = Math.min(acc.min, month.lost);
      acc.max = Math.max(acc.max, month.won + month.pending);
      return acc;
    },
    { min: 0, max: 0 },
  );
  return (
    <div className="flex flex-col">
      <div className="flex items-center mb-4">
        <div className="mr-3 flex">
          <TrendingUp className="text-muted-foreground w-6 h-6" />
        </div>
        <h2 className="text-xl font-semibold text-muted-foreground">
          {translate("crm.dashboard.deals_chart")}
        </h2>
      </div>
      <div className="h-[400px]">
        <ResponsiveBar
          data={months}
          indexBy="date"
          keys={["won", "pending", "lost"]}
          colors={["#61cdbb", "#97e3d5", "#e25c3b"]}
          margin={{ top: 30, right: 50, bottom: 30, left: 0 }}
          padding={0.3}
          valueScale={{
            type: "linear",
            min: range.min * 1.2,
            max: range.max * 1.2,
          }}
          indexScale={{ type: "band", round: true }}
          enableGridX={true}
          enableGridY={false}
          enableLabel={false}
          tooltip={({ value, indexValue }) => (
            <div className="p-2 bg-secondary rounded shadow inline-flex items-center gap-1 text-secondary-foreground">
              <strong>{indexValue}: </strong>&nbsp;{value > 0 ? "+" : ""}
              {value.toLocaleString(acceptedLanguages.at(0) ?? DEFAULT_LOCALE, {
                style: "currency",
                currency,
              })}
            </div>
          )}
          axisTop={{
            tickSize: 0,
            tickPadding: 12,
            style: {
              ticks: {
                text: {
                  fill: "var(--color-muted-foreground)",
                },
              },
              legend: {
                text: {
                  fill: "var(--color-muted-foreground)",
                },
              },
            },
          }}
          axisBottom={{
            legendPosition: "middle",
            legendOffset: 50,
            tickSize: 0,
            tickPadding: 12,
            style: {
              ticks: {
                text: {
                  fill: "var(--color-muted-foreground)",
                },
              },
              legend: {
                text: {
                  fill: "var(--color-muted-foreground)",
                },
              },
            },
          }}
          axisLeft={null}
          axisRight={{
            format: (v: any) => `${Math.abs(v / 1000)}k`,
            tickValues: 8,
            style: {
              ticks: {
                text: {
                  fill: "var(--color-muted-foreground)",
                },
              },
              legend: {
                text: {
                  fill: "var(--color-muted-foreground)",
                },
              },
            },
          }}
          markers={
            [
              {
                axis: "y",
                value: 0,
                lineStyle: { strokeOpacity: 0 },
                textStyle: { fill: "#2ebca6" },
                legend: wonLabel,
                legendPosition: "top-left",
                legendOrientation: "vertical",
              },
              {
                axis: "y",
                value: 0,
                lineStyle: {
                  stroke: "#f47560",
                  strokeWidth: 1,
                },
                textStyle: { fill: "#e25c3b" },
                legend: lostLabel,
                legendPosition: "bottom-left",
                legendOrientation: "vertical",
              },
            ] as any
          }
        />
      </div>
    </div>
  );
});
