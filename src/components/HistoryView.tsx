import { useMemo, useState } from 'react';
import { CalendarDays, Download, FileSpreadsheet, Pencil } from 'lucide-react';
import type {
  ComputedActivityItem,
  DailyTrackingRecord,
  ScheduleItem,
  TrackingSettings,
} from '../types/tracker';
import {
  addDaysToDateString,
  calculateMonthlySummary,
  computeDayActivities,
  formatIsoTo12Hour,
  formatShortDate,
  getLocalDateString,
  getTrackingWindowDates,
  isCompletedStatus,
} from '../lib/trackingLogic';
import { exportHistoryToCsv, exportHistoryToPdf } from '../services/exportService';
import { StatusBadge } from './StatusBadge';

interface HistoryViewProps {
  userName: string;
  now: Date;
  records: DailyTrackingRecord[];
  scheduleItems: ScheduleItem[];
  settings: TrackingSettings;
  onRequestEdit: (item: ComputedActivityItem) => void;
}

export function HistoryView({
  userName,
  now,
  records,
  scheduleItems,
  settings,
  onRequestEdit,
}: HistoryViewProps) {
  const todayStr = getLocalDateString(now);
  const windowDates = useMemo(() => getTrackingWindowDates(settings), [settings]);
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    if (windowDates.includes(todayStr)) return todayStr;
    return windowDates[0] || todayStr;
  });

  const activeSelectedDate = windowDates.includes(selectedDate)
    ? selectedDate
    : windowDates[0] || todayStr;

  const summary = useMemo(
    () => calculateMonthlySummary(records, scheduleItems, settings, now),
    [records, scheduleItems, settings, now]
  );

  const recordsByDate = useMemo(() => {
    const map = new Map<string, DailyTrackingRecord[]>();
    for (const r of records) {
      const list = map.get(r.scheduled_date) || [];
      list.push(r);
      map.set(r.scheduled_date, list);
    }
    return map;
  }, [records]);

  const selectedDayItems = useMemo(() => {
    const dayRecs = recordsByDate.get(activeSelectedDate) || [];
    return computeDayActivities(dayRecs, scheduleItems, now);
  }, [recordsByDate, activeSelectedDate, scheduleItems, now]);

  const endDateStr = addDaysToDateString(settings.start_date, settings.duration_days - 1);

  return (
    <div className="space-y-6">
      {/* Monthly Summary */}
      <section className="rounded-3xl bg-white p-5 sm:p-6 border-2 border-slate-200 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              Monthly History &amp; Report
            </h1>
            <p className="mt-1 text-base font-semibold text-slate-600">
              {formatShortDate(settings.start_date)} – {formatShortDate(endDateStr)} (
              {settings.duration_days} days)
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() =>
                exportHistoryToCsv(records, scheduleItems, settings, summary, userName, now)
              }
              className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border-2 border-teal-700 bg-white px-4 py-2 text-base font-bold text-teal-800 hover:bg-teal-50"
            >
              <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() =>
                exportHistoryToPdf(records, scheduleItems, settings, summary, userName, now)
              }
              className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-teal-700 px-4 py-2 text-base font-bold text-white hover:bg-teal-800"
            >
              <Download className="h-5 w-5" aria-hidden="true" />
              <span>Export PDF</span>
            </button>
          </div>
        </div>

        {/* Overall Progress Bar */}
        <div className="mt-5 rounded-2xl bg-slate-50 p-4 border border-slate-200">
          <div className="flex items-center justify-between text-lg font-extrabold text-slate-900">
            <span>Overall Completion</span>
            <span className="text-teal-800">{summary.completionRatePercent}%</span>
          </div>
          <div
            className="mt-2.5 h-4 w-full overflow-hidden rounded-full bg-slate-200"
            role="progressbar"
            aria-valuenow={summary.completionRatePercent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full bg-green-600 transition-all duration-300"
              style={{ width: `${summary.completionRatePercent}%` }}
            />
          </div>
        </div>

        {/* Summary Stats Grid */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="rounded-2xl bg-slate-50 p-3.5 border border-slate-200">
            <p className="text-sm font-bold text-slate-600">Scheduled Medicines</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">
              {summary.totalScheduledMedicines}
            </p>
          </div>
          <div className="rounded-2xl bg-green-50 p-3.5 border border-green-200">
            <p className="text-sm font-bold text-green-800">Taken On Time</p>
            <p className="mt-1 text-2xl font-extrabold text-green-900">
              {summary.medicinesTakenOnTime}
            </p>
          </div>
          <div className="rounded-2xl bg-orange-50 p-3.5 border border-orange-200">
            <p className="text-sm font-bold text-orange-800">Taken Late</p>
            <p className="mt-1 text-2xl font-extrabold text-orange-900">
              {summary.medicinesTakenLate}
            </p>
          </div>
          <div className="rounded-2xl bg-red-50 p-3.5 border border-red-200">
            <p className="text-sm font-bold text-red-800">Missed Medicines</p>
            <p className="mt-1 text-2xl font-extrabold text-red-900">
              {summary.medicinesMissed}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-100 p-3.5 border border-slate-300">
            <p className="text-sm font-bold text-slate-700">Skipped Activities</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">
              {summary.totalSkippedActivities}
            </p>
          </div>
          <div className="rounded-2xl bg-teal-50 p-3.5 border border-teal-200">
            <p className="text-sm font-bold text-teal-800">Completed Meals</p>
            <p className="mt-1 text-2xl font-extrabold text-teal-900">
              {summary.totalCompletedMeals} / {summary.totalScheduledMeals}
            </p>
          </div>
        </div>
      </section>

      {/* Calendar Grid */}
      <section className="rounded-3xl bg-white p-5 sm:p-6 border-2 border-slate-200 shadow-sm">
        <div className="flex items-center gap-2.5">
          <CalendarDays className="h-6 w-6 text-teal-700" aria-hidden="true" />
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            Select a Day
          </h2>
        </div>
        <p className="mt-1 text-base text-slate-600">
          Tap any date to view past records, today&apos;s progress, or future scheduled activities.
        </p>

        <div className="mt-4 grid grid-cols-3 sm:grid-cols-6 md:grid-cols-10 gap-2">
          {windowDates.map((dateStr) => {
            const dayRecs = recordsByDate.get(dateStr) || [];
            const computed = computeDayActivities(dayRecs, scheduleItems, now);
            const completed = computed.filter((i) =>
              isCompletedStatus(i.computedStatus)
            ).length;
            const missed = computed.filter((i) => i.computedStatus === 'Missed').length;
            const late = computed.filter(
              (i) => i.computedStatus === 'Taken Late' || i.computedStatus === 'Completed Late'
            ).length;

            const isSelected = dateStr === activeSelectedDate;
            const isToday = dateStr === todayStr;

            let pillColor = 'bg-slate-100 text-slate-800 border-slate-200';
            if (computed.length > 0 && completed === computed.length && late === 0) {
              pillColor = 'bg-green-100 text-green-900 border-green-300';
            } else if (missed > 0) {
              pillColor = 'bg-red-50 text-red-900 border-red-200';
            } else if (completed > 0 || late > 0) {
              pillColor = 'bg-orange-50 text-orange-900 border-orange-300';
            }

            return (
              <button
                key={dateStr}
                type="button"
                onClick={() => setSelectedDate(dateStr)}
                className={`flex min-h-[58px] flex-col items-center justify-center rounded-2xl border-2 px-2 py-2.5 text-center transition-colors ${pillColor} ${
                  isSelected ? 'ring-4 ring-teal-600/40 border-teal-800 font-extrabold' : ''
                }`}
              >
                <span className="text-xs font-bold leading-tight">
                  {formatShortDate(dateStr)}
                </span>
                <span className="mt-1 text-sm font-extrabold">
                  {isToday ? 'Today' : `${completed}/${computed.length}`}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Selected Day Records: Mobile Cards + Desktop Table */}
      <section className="rounded-3xl bg-white p-4 sm:p-6 border-2 border-slate-200 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            Records for {formatShortDate(activeSelectedDate)}
            {activeSelectedDate === todayStr && ' (Today)'}
          </h2>
          <span className="text-base font-bold text-slate-600">
            {selectedDayItems.length} items
          </span>
        </div>

        {/* Android / Mobile Friendly Card Stack */}
        <div className="space-y-3 md:hidden">
          {selectedDayItems.map((item) => (
            <div
              key={item.record.id}
              className="rounded-2xl border-2 border-slate-200 bg-slate-50/70 p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    {formatShortDate(item.record.scheduled_date)} • Scheduled:{' '}
                    {item.displayScheduledTime}
                  </p>
                  <p className="mt-0.5 text-lg font-extrabold text-slate-900 break-words">
                    {item.record.activity_name}
                  </p>
                </div>
                <StatusBadge status={item.computedStatus} />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-slate-700">
                <span>Actual: {formatIsoTo12Hour(item.record.actual_completion_time)}</span>
                {item.record.delay_minutes >= 5 && isCompletedStatus(item.computedStatus) && (
                  <span className="text-orange-800 font-bold">
                    ⏰ {item.record.delay_minutes} minutes late
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => onRequestEdit(item)}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-slate-300 bg-white px-4 py-2 text-base font-bold text-slate-800 active:bg-slate-100"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
                <span>Correct / Edit Entry</span>
              </button>
            </div>
          ))}
          {selectedDayItems.length === 0 && (
            <p className="py-8 text-center text-lg text-slate-500">
              No records found for this date.
            </p>
          )}
        </div>

        {/* Tablet / Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b-2 border-slate-200 text-sm font-extrabold uppercase tracking-wide text-slate-600">
                <th className="py-3 pr-3">Date</th>
                <th className="py-3 pr-3">Medicine / Meal</th>
                <th className="py-3 pr-3">Scheduled</th>
                <th className="py-3 pr-3">Actual</th>
                <th className="py-3 pr-3">Status</th>
                <th className="py-3 text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-base">
              {selectedDayItems.map((item) => (
                <tr key={item.record.id} className="hover:bg-slate-50">
                  <td className="py-3.5 pr-3 font-semibold text-slate-700 whitespace-nowrap">
                    {formatShortDate(item.record.scheduled_date)}
                  </td>
                  <td className="py-3.5 pr-3 font-bold text-slate-900">
                    {item.record.activity_name}
                    {item.record.delay_minutes >= 5 && isCompletedStatus(item.computedStatus) && (
                      <span className="block text-sm font-semibold text-orange-800">
                        ⏰ {item.record.delay_minutes} minutes late
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 pr-3 font-semibold text-slate-700 whitespace-nowrap">
                    {item.displayScheduledTime}
                  </td>
                  <td className="py-3.5 pr-3 font-semibold text-slate-800 whitespace-nowrap">
                    {formatIsoTo12Hour(item.record.actual_completion_time)}
                  </td>
                  <td className="py-3.5 pr-3 whitespace-nowrap">
                    <StatusBadge status={item.computedStatus} />
                  </td>
                  <td className="py-3.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onRequestEdit(item)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border-2 border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-800 hover:bg-slate-100"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                  </td>
                </tr>
              ))}
              {selectedDayItems.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-lg text-slate-500">
                    No records found for this date.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
