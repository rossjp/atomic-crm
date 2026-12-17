import { addMonths, format, startOfMonth, subMonths } from "date-fns";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";

import { buildDeal, StoryWrapper } from "@/test/StoryWrapper";
import { DealsChart } from "./DealsChart";

const RANGE_FORMAT = "MMM yyyy";
const MONTHS_BEFORE = 2;
const MONTHS_AFTER = 3;

// Independent of the chart's own helpers, so a bug there cannot hide here
const expectedRange = (anchor: Date): string =>
  `${format(subMonths(anchor, MONTHS_BEFORE), RANGE_FORMAT)} – ${format(
    addMonths(anchor, MONTHS_AFTER),
    RANGE_FORMAT,
  )}`;

const renderChart = () =>
  render(
    <StoryWrapper
      data={{
        deals: [
          buildDeal({
            expected_closing_date: format(new Date(), "yyyy-MM-dd"),
            created_at: new Date().toISOString(),
          }),
        ],
      }}
    >
      <DealsChart />
    </StoryWrapper>,
  );

describe("DealsChart month navigation", () => {
  it("opens on the window around the current month, with today disabled", async () => {
    const screen = await renderChart();
    const thisMonth = startOfMonth(new Date());

    await expect
      .element(screen.getByText(expectedRange(thisMonth)))
      .toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: "Today" }))
      .toBeDisabled();
  });

  it("moves the window one month at a time with the previous and next buttons", async () => {
    const screen = await renderChart();
    const thisMonth = startOfMonth(new Date());

    await screen.getByRole("button", { name: "Next month" }).click();
    await expect
      .element(screen.getByText(expectedRange(addMonths(thisMonth, 1))))
      .toBeVisible();

    await screen.getByRole("button", { name: "Previous month" }).click();
    await screen.getByRole("button", { name: "Previous month" }).click();
    await expect
      .element(screen.getByText(expectedRange(subMonths(thisMonth, 1))))
      .toBeVisible();
  });

  it("returns to the current month with the today button", async () => {
    const screen = await renderChart();
    const thisMonth = startOfMonth(new Date());

    await screen.getByRole("button", { name: "Next month" }).click();
    await screen.getByRole("button", { name: "Today" }).click();

    await expect
      .element(screen.getByText(expectedRange(thisMonth)))
      .toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: "Today" }))
      .toBeDisabled();
  });
});
