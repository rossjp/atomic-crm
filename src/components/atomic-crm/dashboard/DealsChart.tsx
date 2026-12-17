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
import { keepPreviousData } from "@tanstack/react-query";
import { useGetList, useTranslate } from "ra-core";
import { memo, useMemo, useState } from "react";

import { findDealLabel, LOST_STAGE, WON_STAGE } from "../deals/dealUtils";
import { useConfigurationContext } from "../root/ConfigurationContext";
import type { Deal } from "../types";
import { DealsChartNavigation } from "./DealsChartNavigation";

// Share of an open deal's amount counted as pending revenue, by stage value
const PENDING_STAGE_WEIGHTS: Record<string, number> = {
  opportunity: 0.2,
  "proposal-sent": 0.5,
  "in-negociation": 0.8,
  delayed: 0.3,
};

// Weight of a deal in a stage missing from the table above, e.g. a stage added in the settings
const DEFAULT_PENDING_MULTIPLIER = 0.5;

const CLOSED_STAGES = [WON_STAGE, LOST_STAGE];

// Month label under each bar, e.g. "Jan"
const MONTH_LABEL_FORMAT = "MMM";

export type DealsChartMonth = {
  date: string;
  won: number;
  pending: number;
  lost: number;
};

type DealsChartSeries = Exclude<keyof DealsChartMonth, "date">;

// eslint-disable-next-line react-refresh/only-export-components
export const DEALS_CHART_COLORS: Record<DealsChartSeries, string> = {
  won: "#61cdbb",
  pending: "#97e3d5",
  lost: "#e25c3b",
};

// Stacking order: won sits on the zero line, pending on top of it, lost below zero
const STACK_ORDER: DealsChartSeries[] = ["won", "pending", "lost"];
// Legend order: the series as they appear on the chart, from top to bottom
const LEGEND_ORDER: DealsChartSeries[] = ["pending", "won", "lost"];

export type DealsChartLegendItem = {
  id: DealsChartSeries;
  label: string;
  color: string;
};

// eslint-disable-next-line react-refresh/only-export-components
export const getDealsChartLegendItems = (
  labels: Record<DealsChartSeries, string>,
): DealsChartLegendItem[] =>
  LEGEND_ORDER.map((id) => ({
    id,
    label: labels[id],
    color: DEALS_CHART_COLORS[id],
  }));

// The chart window: the current month, plus these many months before and after it
const MONTHS_BEFORE_CURRENT = 2;
const MONTHS_AFTER_CURRENT = 3;

export type ChartWindow = { start: Date; end: Date };

// Header label of the window, e.g. "Oct 2026 – Mar 2027"
const WINDOW_LABEL_FORMAT = "MMM yyyy";
const WINDOW_LABEL_SEPARATOR = " – ";
// Months moved by one click on the previous / next buttons
const NAVIGATION_STEP_MONTHS = 1;

// eslint-disable-next-line react-refresh/only-export-components
export const formatChartWindow = ({ start, end }: ChartWindow): string =>
  [start, end]
    .map((date) => format(date, WINDOW_LABEL_FORMAT))
    .join(WINDOW_LABEL_SEPARATOR);

// eslint-disable-next-line react-refresh/only-export-components
export const getChartWindow = (now: Date): ChartWindow => ({
  start: startOfMonth(subMonths(now, MONTHS_BEFORE_CURRENT)),
  end: endOfMonth(addMonths(now, MONTHS_AFTER_CURRENT)),
});

const getDealMonth = (deal: Deal): Date =>
  startOfMonth(
    deal.expected_closing_date
      ? parseISO(deal.expected_closing_date)
      : (deal.created_at ?? new Date()),
  );

/**
 * Groups deals by expected closing month (or creation month when there is no
 * expected closing date) over a fixed window around the selected month, and
 * sums their amounts: won deals in full, lost deals as a negative amount, and
 * other deals weighted by their stage. Months without deals are zeroed, and
 * deals outside the window are ignored.
 */
// eslint-disable-next-line react-refresh/only-export-components
export const getDealsChartData = (
  deals: Deal[],
  selectedMonth: Date = new Date(),
): DealsChartMonth[] =>
  eachMonthOfInterval(getChartWindow(selectedMonth)).map((month) => {
    const monthDeals = deals.filter((deal) =>
      isSameMonth(getDealMonth(deal), month),
    );
    return {
      date: format(month, MONTH_LABEL_FORMAT),
      won: monthDeals
        .filter((deal) => deal.stage === WON_STAGE)
        .reduce((acc, deal) => acc + deal.amount, 0),
      pending: monthDeals
        .filter((deal) => !CLOSED_STAGES.includes(deal.stage))
        .reduce(
          (acc, deal) =>
            acc +
            deal.amount *
              (PENDING_STAGE_WEIGHTS[deal.stage] ?? DEFAULT_PENDING_MULTIPLIER),
          0,
        ),
      lost: monthDeals
        .filter((deal) => deal.stage === LOST_STAGE)
        .reduce((acc, deal) => acc - deal.amount, 0),
    };
  });

// Format of a date-only column such as expected_closing_date
const DATE_ONLY_FORMAT = "yyyy-MM-dd";

const DEALS_RESOURCE = "deals";
const EXPECTED_CLOSING_DATE_FIELD = "expected_closing_date";
const CREATED_AT_FIELD = "created_at";
const DEALS_PER_QUERY = 100;
const FIRST_PAGE = 1;

// Fallback labels when the closed stages were removed from the settings
const DEFAULT_WON_LABEL = "Won";
const DEFAULT_LOST_LABEL = "Lost";

// Bars are indexed by their month label
const INDEX_KEY: keyof DealsChartMonth = "date";

// Space between the chart title and the plot area, now that there is no top axis
const CHART_TOP_MARGIN = 15;
// Room below the month labels for the legend row
const CHART_BOTTOM_MARGIN = 60;
const LEGEND_OFFSET_Y = 55;
const LEGEND_ITEM_WIDTH = 90;
const LEGEND_ITEM_HEIGHT = 20;
const LEGEND_SYMBOL_SIZE = 12;
// Room on the right for the value axis labels
const CHART_RIGHT_MARGIN = 50;
const CHART_LEFT_MARGIN = 0;
// Share of each month's slot left empty between bars
const BAR_PADDING = 0.3;
// Extra room above the tallest bar and below the deepest loss, as a factor of the data range
const VALUE_SCALE_HEADROOM = 1.2;
const AXIS_TICK_SIZE = 0;
const AXIS_TICK_PADDING = 12;
const VALUE_AXIS_TICK_COUNT = 8;
// Value axis labels are shown in thousands, e.g. "250k"
const VALUE_AXIS_UNIT = 1000;
const VALUE_AXIS_UNIT_SUFFIX = "k";
const ZERO_LINE_VALUE = 0;
const ZERO_LINE_COLOR = "#f47560";
const ZERO_LINE_WIDTH = 1;
const MUTED_TEXT_COLOR = "var(--color-muted-foreground)";

const DEFAULT_LOCALE = "en-US";

export const DealsChart = memo(() => {
  const translate = useTranslate();
  const { dealStages, currency } = useConfigurationContext();
  const acceptedLanguages = navigator
    ? navigator.languages || [navigator.language]
    : [DEFAULT_LOCALE];
  const wonLabel = findDealLabel(dealStages, WON_STAGE) ?? DEFAULT_WON_LABEL;
  const lostLabel = findDealLabel(dealStages, LOST_STAGE) ?? DEFAULT_LOST_LABEL;
  const pendingLabel = translate("crm.dashboard.deals_chart_pending");

  const [selectedMonth, setSelectedMonth] = useState(() =>
    startOfMonth(new Date()),
  );
  const isCurrentMonth = isSameMonth(selectedMonth, new Date());
  const chartWindow = useMemo(
    () => getChartWindow(selectedMonth),
    [selectedMonth],
  );
  // Two queries instead of an "@or" filter, which the FakeRest adapter turns into a full-text search
  const { data: dealsClosingInWindow, isPending: isClosingPending } =
    useGetList<Deal>(
      DEALS_RESOURCE,
      {
        pagination: { perPage: DEALS_PER_QUERY, page: FIRST_PAGE },
        sort: { field: EXPECTED_CLOSING_DATE_FIELD, order: "ASC" },
        filter: {
          [`${EXPECTED_CLOSING_DATE_FIELD}@gte`]: format(
            chartWindow.start,
            DATE_ONLY_FORMAT,
          ),
          [`${EXPECTED_CLOSING_DATE_FIELD}@lte`]: format(
            chartWindow.end,
            DATE_ONLY_FORMAT,
          ),
        },
      },
      // Keep the current bars on screen while the next window loads
      { placeholderData: keepPreviousData },
    );
  // Deals without an expected closing date are charted by creation date
  const { data: dealsCreatedInWindow, isPending: isCreatedPending } =
    useGetList<Deal>(
      DEALS_RESOURCE,
      {
        pagination: { perPage: DEALS_PER_QUERY, page: FIRST_PAGE },
        sort: { field: CREATED_AT_FIELD, order: "ASC" },
        filter: {
          [`${CREATED_AT_FIELD}@gte`]: chartWindow.start.toISOString(),
        },
      },
      // Keep the current bars on screen while the next window loads
      { placeholderData: keepPreviousData },
    );
  const isPending = isClosingPending || isCreatedPending;
  const months = useMemo(
    () =>
      getDealsChartData(
        uniqBy(
          [...(dealsClosingInWindow ?? []), ...(dealsCreatedInWindow ?? [])],
          (deal) => deal.id,
        ),
        selectedMonth,
      ),
    [dealsClosingInWindow, dealsCreatedInWindow, selectedMonth],
  );

  const legendItems = getDealsChartLegendItems({
    won: wonLabel,
    pending: pendingLabel,
    lost: lostLabel,
  });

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
      <div className="flex flex-wrap items-center gap-y-2 mb-4">
        <div className="mr-3 flex">
          <TrendingUp className="text-muted-foreground w-6 h-6" />
        </div>
        <h2 className="text-xl font-semibold text-muted-foreground">
          {translate("crm.dashboard.deals_chart")}
        </h2>
        <div className="ml-auto">
          <DealsChartNavigation
            rangeLabel={formatChartWindow(chartWindow)}
            isCurrentMonth={isCurrentMonth}
            onPrevious={() =>
              setSelectedMonth((month) =>
                subMonths(month, NAVIGATION_STEP_MONTHS),
              )
            }
            onNext={() =>
              setSelectedMonth((month) =>
                addMonths(month, NAVIGATION_STEP_MONTHS),
              )
            }
            onToday={() => setSelectedMonth(startOfMonth(new Date()))}
          />
        </div>
      </div>
      <div className="h-[400px]">
        <ResponsiveBar
          data={months}
          indexBy={INDEX_KEY}
          keys={STACK_ORDER}
          colors={STACK_ORDER.map((series) => DEALS_CHART_COLORS[series])}
          margin={{
            top: CHART_TOP_MARGIN,
            right: CHART_RIGHT_MARGIN,
            bottom: CHART_BOTTOM_MARGIN,
            left: CHART_LEFT_MARGIN,
          }}
          padding={BAR_PADDING}
          valueScale={{
            type: "linear",
            min: range.min * VALUE_SCALE_HEADROOM,
            max: range.max * VALUE_SCALE_HEADROOM,
          }}
          indexScale={{ type: "band", round: true }}
          enableGridX={false}
          enableGridY={false}
          enableLabel={false}
          tooltip={({ value, indexValue }) => (
            <div className="p-2 bg-secondary rounded shadow inline-flex items-center gap-1 text-secondary-foreground">
              <strong>{indexValue}: </strong>&nbsp;
              {value.toLocaleString(acceptedLanguages.at(0) ?? DEFAULT_LOCALE, {
                style: "currency",
                currency,
                signDisplay: "exceptZero",
              })}
            </div>
          )}
          axisTop={null}
          axisBottom={{
            tickSize: AXIS_TICK_SIZE,
            tickPadding: AXIS_TICK_PADDING,
            style: {
              ticks: {
                text: {
                  fill: MUTED_TEXT_COLOR,
                },
              },
              legend: {
                text: {
                  fill: MUTED_TEXT_COLOR,
                },
              },
            },
          }}
          axisLeft={null}
          axisRight={{
            format: (value: number) =>
              `${Math.abs(value / VALUE_AXIS_UNIT)}${VALUE_AXIS_UNIT_SUFFIX}`,
            tickValues: VALUE_AXIS_TICK_COUNT,
            style: {
              ticks: {
                text: {
                  fill: MUTED_TEXT_COLOR,
                },
              },
              legend: {
                text: {
                  fill: MUTED_TEXT_COLOR,
                },
              },
            },
          }}
          markers={[
            {
              axis: "y",
              value: ZERO_LINE_VALUE,
              lineStyle: {
                stroke: ZERO_LINE_COLOR,
                strokeWidth: ZERO_LINE_WIDTH,
              },
            },
          ]}
          legends={[
            {
              dataFrom: "keys",
              data: legendItems,
              anchor: "bottom",
              direction: "row",
              translateY: LEGEND_OFFSET_Y,
              itemWidth: LEGEND_ITEM_WIDTH,
              itemHeight: LEGEND_ITEM_HEIGHT,
              symbolSize: LEGEND_SYMBOL_SIZE,
              itemTextColor: MUTED_TEXT_COLOR,
            },
          ]}
        />
      </div>
    </div>
  );
});
