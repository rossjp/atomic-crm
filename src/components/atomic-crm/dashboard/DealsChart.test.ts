import type { Deal } from "../types";
import {
  DEALS_CHART_COLORS,
  formatChartWindow,
  getChartWindow,
  getDealsChartData,
  getDealsChartLegendItems,
} from "./DealsChart";

const NOW = new Date(2026, 11, 17, 10);
const WINDOW_LABELS = ["Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];
const DECEMBER_INDEX = WINDOW_LABELS.indexOf("Dec");
const FEBRUARY_INDEX = WINDOW_LABELS.indexOf("Feb");

const buildDeal = (deal: Partial<Deal>): Deal =>
  ({
    id: 1,
    name: "Deal",
    amount: 1000,
    stage: "opportunity",
    created_at: "2026-12-10T10:00:00.000Z",
    expected_closing_date: null,
    ...deal,
  }) as Deal;

describe("getChartWindow", () => {
  it("spans from the start of two months back to the end of three months ahead", () => {
    const { start, end } = getChartWindow(NOW);

    expect(start).toEqual(new Date(2026, 9, 1));
    expect(end.getFullYear()).toBe(2027);
    expect(end.getMonth()).toBe(2);
    expect(end.getDate()).toBe(31);
  });
});

describe("getDealsChartData", () => {
  it("returns the six months of the window in order, zeroed when there are no deals", () => {
    const months = getDealsChartData([], NOW);

    expect(months.map((month) => month.date)).toEqual(WINDOW_LABELS);
    months.forEach((month) =>
      expect(month).toMatchObject({ won: 0, pending: 0, lost: 0 }),
    );
  });

  it("sums won, weighted pending and lost amounts per month", () => {
    const deals = [
      buildDeal({ id: 1, stage: "won", amount: 1000 }),
      buildDeal({ id: 2, stage: "opportunity", amount: 1000 }),
      buildDeal({ id: 3, stage: "lost", amount: 500 }),
    ];

    expect(getDealsChartData(deals, NOW)[DECEMBER_INDEX]).toEqual({
      date: "Dec",
      won: 1000,
      pending: 200,
      lost: -500,
    });
  });

  it("keeps the pending amount a number when a deal is in a stage added in the settings", () => {
    const deals = [
      buildDeal({ id: 1, stage: "opportunity", amount: 1000 }),
      buildDeal({ id: 2, stage: "qualified", amount: 1000 }),
    ];

    const month = getDealsChartData(deals, NOW)[DECEMBER_INDEX];

    expect(month.pending).toBe(200 + 500);
  });

  it("buckets a deal by its expected closing date across the year boundary", () => {
    const deals = [
      buildDeal({
        stage: "in-negociation",
        expected_closing_date: "2027-02-01",
      }),
    ];

    const months = getDealsChartData(deals, NOW);

    expect(months[FEBRUARY_INDEX].pending).toBe(800);
    expect(months[DECEMBER_INDEX].pending).toBe(0);
  });

  it("falls back to the creation date when there is no expected closing date", () => {
    const deals = [
      buildDeal({ stage: "won", created_at: "2026-11-05T10:00:00" }),
    ];

    const months = getDealsChartData(deals, NOW);

    expect(months[WINDOW_LABELS.indexOf("Nov")].won).toBe(1000);
  });

  it("ignores deals closing outside the window", () => {
    const deals = [
      buildDeal({ id: 1, stage: "won", expected_closing_date: "2026-09-30" }),
      buildDeal({ id: 2, stage: "won", expected_closing_date: "2027-04-01" }),
    ];

    const months = getDealsChartData(deals, NOW);

    expect(months.every((month) => month.won === 0)).toBe(true);
  });
});

describe("getDealsChartLegendItems", () => {
  const labels = { won: "Won", pending: "Pending", lost: "Lost" };

  it("lists the series in the top-to-bottom order the bars are drawn", () => {
    const items = getDealsChartLegendItems(labels);

    expect(items.map((item) => item.label)).toEqual(["Pending", "Won", "Lost"]);
  });

  it("gives each legend item the same color as its bar segment", () => {
    const items = getDealsChartLegendItems(labels);

    items.forEach((item) =>
      expect(item.color).toBe(
        DEALS_CHART_COLORS[item.id as keyof typeof DEALS_CHART_COLORS],
      ),
    );
  });
});

describe("formatChartWindow", () => {
  it("shows the first and last month of the window with their years", () => {
    expect(formatChartWindow(getChartWindow(NOW))).toBe("Oct 2026 – Mar 2027");
  });
});
