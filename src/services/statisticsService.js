import { statisticsRepository } from '../repositories/statisticsRepository.js';
import { policyService } from './policyService.js';
import { libraryDate } from '../utils/date.js';
import { calculateOverdueFine } from '../utils/fine.js';

export function statisticsService(db, { clock = () => new Date() } = {}) {
  const repository = statisticsRepository(db);
  const policies = policyService(db, { clock });

  const dashboard = db.transaction(() => {
    const instant = clock();
    const today = libraryDate(instant);
    const policy = policies.get();
    const rawOverview = repository.overview(today, instant.toISOString());
    const { openOverdueDueDates, ...overview } = rawOverview;

    let estimatedOverdueFineTotal = 0;
    for (const dueOn of openOverdueDueDates) {
      estimatedOverdueFineTotal += calculateOverdueFine({
        dueOn,
        asOfDate: today,
        finePerDay: policy.fine_per_day,
        maxFinePerLoan: policy.max_fine_per_loan,
      }).fineAmount;
    }

    const onTimeOpenLoans = Math.max(0, overview.open_loans - overview.overdue_loans);
    const returnedOnTimeLoans = Math.max(0, overview.returned_loans - overview.returned_late_loans);

    const rawBars = [
      { label: 'Đang mượn trong hạn', count: onTimeOpenLoans, variant: 'green' },
      { label: 'Đang quá hạn', count: overview.overdue_loans, variant: 'danger' },
      { label: 'Đã trả đúng hạn', count: returnedOnTimeLoans, variant: 'neutral' },
      { label: 'Đã trả quá hạn', count: overview.returned_late_loans, variant: 'amber' },
    ];
    const maxCount = Math.max(0, ...rawBars.map((bar) => bar.count));
    const chartBars = rawBars.map((bar, index) => {
      const y = 16 + index * 44;
      const barWidth =
        maxCount > 0
          ? Math.max(bar.count > 0 ? 8 : 0, Math.round((bar.count / maxCount) * 320))
          : 0;
      return {
        ...bar,
        y,
        barY: y + 4,
        labelY: y + 20,
        barWidth,
        valueX: 190 + barWidth + 10,
      };
    });

    const overdueLoans = repository.overdueSummary(today, 5).map((loan) => {
      const { fineAmount } = calculateOverdueFine({
        dueOn: loan.due_on,
        asOfDate: today,
        finePerDay: policy.fine_per_day,
        maxFinePerLoan: policy.max_fine_per_loan,
      });
      return { ...loan, estimated_fine: fineAmount };
    });

    return {
      today,
      policy,
      overview: {
        ...overview,
        on_time_open_loans: onTimeOpenLoans,
        returned_on_time_loans: returnedOnTimeLoans,
        estimated_overdue_fine_total: estimatedOverdueFineTotal,
      },
      chartBars,
      topBooks: repository.topBooks(5),
      categories: repository.categoryBreakdown(6),
      overdueLoans,
    };
  });

  return { dashboard };
}
