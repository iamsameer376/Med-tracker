import type {
  ActivityType,
  ComputedActivityItem,
  DailyTrackingRecord,
  MealDependency,
  MonthlySummary,
  ScheduleItem,
  TrackingSettings,
  TrackingStatus,
} from '../types/tracker';

export const LATE_THRESHOLD_MINUTES = 5;
export const MISSED_WINDOW_MINUTES = 120; // 2 hours after scheduled time on the current day

export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidDateString(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function addDaysToDateString(dateStr: string, days: number): string {
  const safeStr = isValidDateString(dateStr) ? dateStr : getLocalDateString();
  const [y, m, d] = safeStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return getLocalDateString(dt);
}

export function parseDateStringLocal(dateStr: string): Date {
  const safeStr = isValidDateString(dateStr) ? dateStr : getLocalDateString();
  const [y, m, d] = safeStr.split('-').map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

export function isClockTime(value: string): boolean {
  return /^\d{1,2}:\d{2}$/.test(value.trim());
}

export function parseClockTimeOnDate(dateStr: string, timeStr: string): Date | null {
  if (!isClockTime(timeStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.trim().split(':').map(Number);
  if (Number.isNaN(y) || Number.isNaN(m) || Number.isNaN(d) || Number.isNaN(hh) || Number.isNaN(mm)) {
    return null;
  }
  return new Date(y, m - 1, d, hh, mm, 0, 0);
}

export function formatTime12Hour(timeOrDate: string | Date): string {
  if (timeOrDate instanceof Date) {
    return timeOrDate.toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  }
  if (!isClockTime(timeOrDate)) {
    return timeOrDate;
  }
  const [hh, mm] = timeOrDate.trim().split(':').map(Number);
  const period = hh >= 12 ? 'PM' : 'AM';
  const hour12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${hour12}:${String(mm).padStart(2, '0')} ${period}`;
}

export function formatIsoTo12Hour(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return formatTime12Hour(date);
}

export function formatShortDate(dateStr: string): string {
  const date = parseDateStringLocal(dateStr);
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  });
}

export function formatLongDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function getGreeting(now: Date): string {
  const hour = now.getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export function isTerminalStatus(status: TrackingStatus): boolean {
  return (
    status === 'Taken' ||
    status === 'Completed' ||
    status === 'Taken Late' ||
    status === 'Completed Late' ||
    status === 'Skipped'
  );
}

export function isCompletedStatus(status: TrackingStatus): boolean {
  return (
    status === 'Taken' ||
    status === 'Completed' ||
    status === 'Taken Late' ||
    status === 'Completed Late'
  );
}

export function inferMealDependency(record: DailyTrackingRecord, scheduleItem?: ScheduleItem): MealDependency {
  if (scheduleItem?.meal_dependency) return scheduleItem.meal_dependency;
  const lower = `${record.scheduled_time} ${record.instructions}`.toLowerCase();
  if (lower.includes('breakfast')) return 'breakfast';
  if (lower.includes('lunch')) return 'lunch';
  if (lower.includes('dinner')) return 'dinner';
  return null;
}

export function getActionButtonLabel(activityType: ActivityType, activityName: string): string {
  if (activityType === 'medicine') {
    return 'Taken';
  }
  const lower = activityName.toLowerCase();
  if (lower.includes('breakfast')) return 'Breakfast Done';
  if (lower.includes('lunch')) return 'Lunch Done';
  if (lower.includes('dinner')) return 'Dinner Done';
  return `${activityName} Done`;
}

export function formatCountdown(targetDate: Date, now: Date): string {
  const diffMs = targetDate.getTime() - now.getTime();
  if (diffMs <= 0) return 'Due now';
  const totalSeconds = Math.floor(diffMs / 1000);
  const totalMinutes = Math.ceil(diffMs / 60000);
  if (totalSeconds < 60) {
    return `${totalSeconds} second${totalSeconds === 1 ? '' : 's'} remaining`;
  }
  if (totalMinutes < 60) {
    return `${totalMinutes} minute${totalMinutes === 1 ? '' : 's'} remaining`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (mins === 0) {
    return `${hours} hour${hours === 1 ? '' : 's'} remaining`;
  }
  return `${hours} hr ${mins} min remaining`;
}

export function determineSection(
  record: DailyTrackingRecord,
  effectiveDate: Date | null,
  mealDep: MealDependency
): 'morning' | 'afternoon' | 'night' {
  if (mealDep === 'breakfast') return 'morning';
  if (mealDep === 'lunch') return 'afternoon';
  if (mealDep === 'dinner') return 'night';

  if (effectiveDate) {
    const hour = effectiveDate.getHours();
    if (hour < 12) return 'morning';
    if (hour < 17) return 'afternoon';
    return 'night';
  }

  const lower = record.activity_name.toLowerCase();
  if (lower.includes('morning') || lower.includes('breakfast')) return 'morning';
  if (lower.includes('lunch')) return 'afternoon';
  return 'night';
}

export function getSortMinutes(
  record: DailyTrackingRecord,
  scheduleItem: ScheduleItem | undefined,
  dayRecords: DailyTrackingRecord[]
): number {
  if (scheduleItem?.sort_order) {
    return scheduleItem.sort_order * 100;
  }
  const parsed = parseClockTimeOnDate(record.scheduled_date, record.scheduled_time);
  if (parsed) {
    return parsed.getHours() * 60 + parsed.getMinutes();
  }
  const dep = inferMealDependency(record, scheduleItem);
  if (dep) {
    const mealRec = dayRecords.find(
      (r) => r.activity_type === 'meal' && r.activity_name.toLowerCase().includes(dep)
    );
    if (mealRec) {
      const mealTime = parseClockTimeOnDate(mealRec.scheduled_date, mealRec.scheduled_time);
      if (mealTime) {
        return mealTime.getHours() * 60 + mealTime.getMinutes() + 1;
      }
    }
    if (dep === 'breakfast') return 8 * 60 + 16;
    if (dep === 'lunch') return 13 * 60 + 36;
    if (dep === 'dinner') return 20 * 60 + 16;
  }
  return 23 * 60 + 59;
}

export function resolveEffectiveScheduledAt(
  record: DailyTrackingRecord,
  dayRecords: DailyTrackingRecord[],
  scheduleItem?: ScheduleItem
): {
  effectiveAt: Date | null;
  isWaitingForMeal: boolean;
  waitingMealName: string | null;
  isAfterMeal: boolean;
} {
  const directDate = parseClockTimeOnDate(record.scheduled_date, record.scheduled_time);
  if (directDate) {
    return {
      effectiveAt: directDate,
      isWaitingForMeal: false,
      waitingMealName: null,
      isAfterMeal: false,
    };
  }

  const mealDep = inferMealDependency(record, scheduleItem);
  if (mealDep) {
    const mealLabel = mealDep.charAt(0).toUpperCase() + mealDep.slice(1);
    const mealRec = dayRecords.find(
      (r) => r.activity_type === 'meal' && r.activity_name.toLowerCase().includes(mealDep)
    );

    if (mealRec) {
      if (isCompletedStatus(mealRec.status) && mealRec.actual_completion_time) {
        return {
          effectiveAt: new Date(mealRec.actual_completion_time),
          isWaitingForMeal: false,
          waitingMealName: mealRec.activity_name,
          isAfterMeal: true,
        };
      }

      const mealClock = parseClockTimeOnDate(mealRec.scheduled_date, mealRec.scheduled_time);
      const fallbackAfterMeal = mealClock ? new Date(mealClock.getTime() + 15 * 60000) : null;
      return {
        effectiveAt: fallbackAfterMeal,
        isWaitingForMeal: mealRec.status !== 'Skipped',
        waitingMealName: mealRec.activity_name,
        isAfterMeal: true,
      };
    }

    // Fallback defaults if the meal item was removed from schedule
    const defaultHour = mealDep === 'breakfast' ? '08:30' : mealDep === 'lunch' ? '13:50' : '20:30';
    return {
      effectiveAt: parseClockTimeOnDate(record.scheduled_date, defaultHour),
      isWaitingForMeal: false,
      waitingMealName: mealLabel,
      isAfterMeal: true,
    };
  }

  return {
    effectiveAt: null,
    isWaitingForMeal: false,
    waitingMealName: null,
    isAfterMeal: false,
  };
}

export function computeDayActivities(
  dayRecords: DailyTrackingRecord[],
  scheduleItems: ScheduleItem[],
  now: Date
): ComputedActivityItem[] {
  const todayStr = getLocalDateString(now);
  const scheduleMap = new Map(scheduleItems.map((item) => [item.id, item]));

  const sorted = [...dayRecords].sort(
    (a, b) =>
      getSortMinutes(a, a.schedule_id ? scheduleMap.get(a.schedule_id) : undefined, dayRecords) -
      getSortMinutes(b, b.schedule_id ? scheduleMap.get(b.schedule_id) : undefined, dayRecords)
  );

  return sorted.map((record) => {
    const scheduleItem = record.schedule_id ? scheduleMap.get(record.schedule_id) : undefined;
    const mealDep = inferMealDependency(record, scheduleItem);
    const { effectiveAt, isWaitingForMeal, waitingMealName, isAfterMeal } =
      resolveEffectiveScheduledAt(record, dayRecords, scheduleItem);

    let computedStatus: TrackingStatus = record.status;
    let countdownText: string | null = null;

    if (!isTerminalStatus(record.status)) {
      if (record.scheduled_date < todayStr) {
        computedStatus = 'Missed';
      } else if (record.scheduled_date > todayStr) {
        computedStatus = 'Upcoming';
        countdownText = effectiveAt ? formatCountdown(effectiveAt, now) : null;
      } else {
        // Same day (today)
        if (isWaitingForMeal) {
          // If the associated meal itself is past the missed window, mark as Missed too
          if (effectiveAt && now.getTime() - effectiveAt.getTime() > MISSED_WINDOW_MINUTES * 60000) {
            computedStatus = 'Missed';
          } else {
            computedStatus = 'Upcoming';
            countdownText = waitingMealName ? `After ${waitingMealName}` : 'After meal';
          }
        } else if (effectiveAt) {
          const diffMs = now.getTime() - effectiveAt.getTime();
          if (diffMs < 0) {
            computedStatus = 'Upcoming';
            countdownText = formatCountdown(effectiveAt, now);
          } else if (diffMs <= MISSED_WINDOW_MINUTES * 60000) {
            computedStatus = 'Due';
          } else {
            computedStatus = 'Missed';
          }
        } else {
          computedStatus = 'Due';
        }
      }
    }

    const displayScheduledTime = isClockTime(record.scheduled_time)
      ? formatTime12Hour(record.scheduled_time)
      : record.scheduled_time;

    return {
      record,
      scheduleItem,
      effectiveScheduledAt: effectiveAt,
      displayScheduledTime,
      computedStatus,
      countdownText,
      isWaitingForMeal,
      waitingMealName,
      isAfterMeal,
      section: determineSection(record, effectiveAt, mealDep),
      actionButtonLabel: getActionButtonLabel(record.activity_type, record.activity_name),
    };
  });
}

export function pickNextActivity(items: ComputedActivityItem[]): ComputedActivityItem | null {
  // Prioritize Due items first (earliest due first), then Upcoming items
  const dueItem = items.find((item) => item.computedStatus === 'Due');
  if (dueItem) return dueItem;

  const upcomingItem = items.find((item) => item.computedStatus === 'Upcoming');
  if (upcomingItem) return upcomingItem;

  return null;
}

export function calculateCompletionResult(
  record: DailyTrackingRecord,
  actualTime: Date,
  dayRecords: DailyTrackingRecord[],
  scheduleItem?: ScheduleItem
): {
  status: TrackingStatus;
  delayMinutes: number;
} {
  const { effectiveAt } = resolveEffectiveScheduledAt(record, dayRecords, scheduleItem);
  let delayMinutes = 0;
  if (effectiveAt) {
    const rawMinutes = Math.round((actualTime.getTime() - effectiveAt.getTime()) / 60000);
    delayMinutes = Math.max(0, rawMinutes);
  }

  const isLate = delayMinutes >= LATE_THRESHOLD_MINUTES;
  const status: TrackingStatus =
    record.activity_type === 'medicine'
      ? isLate
        ? 'Taken Late'
        : 'Taken'
      : isLate
      ? 'Completed Late'
      : 'Completed';

  return { status, delayMinutes };
}

export function getTrackingWindowDates(settings: TrackingSettings): string[] {
  const dates: string[] = [];
  for (let i = 0; i < settings.duration_days; i++) {
    dates.push(addDaysToDateString(settings.start_date, i));
  }
  return dates;
}

export function calculateMonthlySummary(
  records: DailyTrackingRecord[],
  scheduleItems: ScheduleItem[],
  settings: TrackingSettings,
  now: Date
): MonthlySummary {
  const windowDates = getTrackingWindowDates(settings);
  const windowSet = new Set(windowDates);
  const recordsByDate = new Map<string, DailyTrackingRecord[]>();

  for (const r of records) {
    if (!windowSet.has(r.scheduled_date)) continue;
    const list = recordsByDate.get(r.scheduled_date) || [];
    list.push(r);
    recordsByDate.set(r.scheduled_date, list);
  }

  let totalScheduledMedicines = 0;
  let medicinesTakenOnTime = 0;
  let medicinesTakenLate = 0;
  let medicinesMissed = 0;
  let totalSkippedActivities = 0;
  let totalCompletedMeals = 0;
  let totalScheduledMeals = 0;

  for (const dateStr of windowDates) {
    const dayRecords = recordsByDate.get(dateStr) || [];
    const computed = computeDayActivities(dayRecords, scheduleItems, now);

    for (const item of computed) {
      if (item.record.activity_type === 'medicine') {
        totalScheduledMedicines++;
        if (item.computedStatus === 'Taken') medicinesTakenOnTime++;
        else if (item.computedStatus === 'Taken Late') medicinesTakenLate++;
        else if (item.computedStatus === 'Missed') medicinesMissed++;
        else if (item.computedStatus === 'Skipped') totalSkippedActivities++;
      } else {
        totalScheduledMeals++;
        if (item.computedStatus === 'Completed' || item.computedStatus === 'Completed Late') {
          totalCompletedMeals++;
        } else if (item.computedStatus === 'Skipped') {
          totalSkippedActivities++;
        }
      }
    }
  }

  const totalActionable = totalScheduledMedicines + totalScheduledMeals;
  const totalCompleted = medicinesTakenOnTime + medicinesTakenLate + totalCompletedMeals;
  const completionRatePercent =
    totalActionable > 0 ? Math.round((totalCompleted / totalActionable) * 100) : 0;

  return {
    totalScheduledMedicines,
    medicinesTakenOnTime,
    medicinesTakenLate,
    medicinesMissed,
    totalSkippedActivities,
    totalCompletedMeals,
    totalScheduledMeals,
    completionRatePercent,
  };
}
