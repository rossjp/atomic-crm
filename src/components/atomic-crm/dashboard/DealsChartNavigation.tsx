import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslate } from "ra-core";

import { Button } from "@/components/ui/button";

interface DealsChartNavigationProps {
  rangeLabel: string;
  isCurrentMonth: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onToday: () => void;
}

/**
 * Moves the deals chart window one month at a time, shows the months it
 * covers, and jumps back to the window around the current month.
 */
export const DealsChartNavigation = ({
  rangeLabel,
  isCurrentMonth,
  onPrevious,
  onNext,
  onToday,
}: DealsChartNavigationProps) => {
  const translate = useTranslate();
  return (
    <div className="flex items-center gap-1">
      <Button
        variant="outline"
        size="sm"
        onClick={onToday}
        disabled={isCurrentMonth}
      >
        {translate("crm.dashboard.deals_chart_today")}
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={onPrevious}
        aria-label={translate("crm.dashboard.deals_chart_previous_month")}
      >
        <ChevronLeft />
      </Button>
      <span
        className="text-sm text-muted-foreground whitespace-nowrap"
        aria-live="polite"
      >
        {rangeLabel}
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={onNext}
        aria-label={translate("crm.dashboard.deals_chart_next_month")}
      >
        <ChevronRight />
      </Button>
    </div>
  );
};
