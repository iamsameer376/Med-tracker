import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  computeDayActivities,
  formatIsoTo12Hour,
  formatShortDate,
  getTrackingWindowDates,
} from '../lib/trackingLogic';
import type {
  DailyTrackingRecord,
  MonthlySummary,
  ScheduleItem,
  TrackingSettings,
} from '../types/tracker';

function buildExportRows(
  records: DailyTrackingRecord[],
  scheduleItems: ScheduleItem[],
  settings: TrackingSettings,
  now: Date
) {
  const windowDates = getTrackingWindowDates(settings);
  const byDate = new Map<string, DailyTrackingRecord[]>();

  for (const r of records) {
    const list = byDate.get(r.scheduled_date) || [];
    list.push(r);
    byDate.set(r.scheduled_date, list);
  }

  const rows: Array<{
    date: string;
    activity: string;
    type: string;
    scheduled: string;
    actual: string;
    status: string;
    delay: string;
    notes: string;
  }> = [];

  for (const dateStr of windowDates) {
    const dayRecords = byDate.get(dateStr) || [];
    const computed = computeDayActivities(dayRecords, scheduleItems, now);
    for (const item of computed) {
      rows.push({
        date: formatShortDate(dateStr),
        activity: item.record.activity_name,
        type: item.record.activity_type === 'medicine' ? 'Medicine' : 'Meal',
        scheduled: item.displayScheduledTime,
        actual: formatIsoTo12Hour(item.record.actual_completion_time),
        status: item.computedStatus,
        delay: item.record.delay_minutes > 0 ? `${item.record.delay_minutes} min` : '0 min',
        notes: item.record.notes || '',
      });
    }
  }

  return rows;
}

function escapeCsvCell(value: string): string {
  const sanitized = value.replace(/\r?\n/g, ' ');
  const safe = /^[=+\-@]/.test(sanitized) ? `'${sanitized}` : sanitized;
  if (safe.includes(',') || safe.includes('"')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportHistoryToCsv(
  records: DailyTrackingRecord[],
  scheduleItems: ScheduleItem[],
  settings: TrackingSettings,
  summary: MonthlySummary,
  userName: string,
  now: Date
): void {
  const rows = buildExportRows(records, scheduleItems, settings, now);
  const headers = ['Date', 'Activity', 'Type', 'Scheduled', 'Actual', 'Status', 'Delay', 'Notes'];

  const lines = [
    `Simple Medicine & Meal Tracker - Monthly Report (${userName})`,
    `Tracking Period,${settings.start_date} (${settings.duration_days} days)`,
    `Overall Completion,${summary.completionRatePercent}%`,
    `Medicines Taken On Time,${summary.medicinesTakenOnTime},Taken Late,${summary.medicinesTakenLate},Missed,${summary.medicinesMissed},Skipped,${summary.totalSkippedActivities}`,
    '',
    headers.join(','),
    ...rows.map((row) =>
      [
        row.date,
        row.activity,
        row.type,
        row.scheduled,
        row.actual,
        row.status,
        row.delay,
        row.notes,
      ]
        .map(escapeCsvCell)
        .join(',')
    ),
  ];

  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `med-tracker-history-${settings.start_date}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportHistoryToPdf(
  records: DailyTrackingRecord[],
  scheduleItems: ScheduleItem[],
  settings: TrackingSettings,
  summary: MonthlySummary,
  userName: string,
  now: Date
): void {
  const rows = buildExportRows(records, scheduleItems, settings, now);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });

  doc.setFontSize(18);
  doc.setTextColor(15, 118, 110);
  doc.text('Simple Medicine & Meal Tracker', 40, 44);

  doc.setFontSize(11);
  doc.setTextColor(51, 65, 85);
  doc.text(`Patient / Profile: ${userName}`, 40, 66);
  doc.text(
    `Tracking Period: ${settings.start_date} (${settings.duration_days} days)  |  Completion: ${summary.completionRatePercent}%`,
    40,
    82
  );
  doc.text(
    `Medicines On Time: ${summary.medicinesTakenOnTime}   Late: ${summary.medicinesTakenLate}   Missed: ${summary.medicinesMissed}   Meals Done: ${summary.totalCompletedMeals}/${summary.totalScheduledMeals}   Skipped: ${summary.totalSkippedActivities}`,
    40,
    98
  );

  autoTable(doc, {
    startY: 114,
    head: [['Date', 'Activity', 'Scheduled', 'Actual', 'Status', 'Delay']],
    body: rows.map((r) => [r.date, r.activity, r.scheduled, r.actual, r.status, r.delay]),
    styles: {
      fontSize: 9,
      cellPadding: 4,
    },
    headStyles: {
      fillColor: [15, 118, 110],
      textColor: 255,
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
  });

  doc.save(`med-tracker-report-${settings.start_date}.pdf`);
}
