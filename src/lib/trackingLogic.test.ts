import { describe, expect, it } from 'vitest';
import { DEFAULT_SCHEDULE_SEEDS } from '../data/defaultSchedule';
import {
  calculateCompletionResult,
  calculateMonthlySummary,
  computeDayActivities,
  pickNextActivity,
} from './trackingLogic';
import { createDefaultWorkspace, ensureTrackingRecordsExist } from '../services/storageService';

describe('Simple Medicine & Meal Tracker logic', () => {
  it('preserves the exact 11 medicines and meals in the default schedule', () => {
    expect(DEFAULT_SCHEDULE_SEEDS).toHaveLength(11);
    expect(DEFAULT_SCHEDULE_SEEDS.map((s) => s.medicine_name)).toEqual([
      'Thyronorm 25mg',
      'Zentapride SR',
      'Novagel-O Syrup',
      'Breakfast',
      'Nexpro HP Kit – Morning 3 Tablets',
      'Novagel-O Syrup',
      'Lunch',
      'Vongress 20',
      'Novagel-O Syrup',
      'Dinner',
      'Nexpro HP Kit – Evening 3 Tablets',
    ]);
  });

  it('shows countdown before scheduled time and Due at scheduled time', () => {
    const workspace = createDefaultWorkspace('test-user');
    const dayRecords = workspace.records.filter((r) => r.scheduled_date === '2026-11-29');

    // 6:48 AM -> 12 minutes before 7:00 AM Thyronorm 25mg
    const beforeNow = new Date(2026, 10, 29, 6, 48, 0);
    const computedBefore = computeDayActivities(dayRecords, workspace.schedule, beforeNow);
    const nextBefore = pickNextActivity(computedBefore);
    expect(nextBefore?.record.activity_name).toBe('Thyronorm 25mg');
    expect(nextBefore?.computedStatus).toBe('Upcoming');
    expect(nextBefore?.countdownText).toBe('12 minutes remaining');

    // 7:00 AM -> Thyronorm 25mg is Due
    const atNow = new Date(2026, 10, 29, 7, 0, 0);
    const computedAt = computeDayActivities(dayRecords, workspace.schedule, atNow);
    const nextAt = pickNextActivity(computedAt);
    expect(nextAt?.record.activity_name).toBe('Thyronorm 25mg');
    expect(nextAt?.computedStatus).toBe('Due');
    expect(nextAt?.actionButtonLabel).toBe('Taken');
  });

  it('marks medicine Taken when within 4 minutes and Taken Late when 5+ minutes late', () => {
    const workspace = createDefaultWorkspace('test-user');
    const dayRecords = workspace.records.filter((r) => r.scheduled_date === '2026-11-29');
    const zentapride = dayRecords.find((r) => r.activity_name === 'Zentapride SR')!;

    // Taken at 8:01 AM (1 minute delay -> Taken)
    const onTimeRes = calculateCompletionResult(
      zentapride,
      new Date(2026, 10, 29, 8, 1, 0),
      dayRecords
    );
    expect(onTimeRes.status).toBe('Taken');
    expect(onTimeRes.delayMinutes).toBe(1);

    // Taken at 8:07 AM (7 minutes delay -> Taken Late)
    const lateRes = calculateCompletionResult(
      zentapride,
      new Date(2026, 10, 29, 8, 7, 0),
      dayRecords
    );
    expect(lateRes.status).toBe('Taken Late');
    expect(lateRes.delayMinutes).toBe(7);
  });

  it('links Morning Nexpro HP Kit to Breakfast completion', () => {
    const workspace = createDefaultWorkspace('test-user');
    const dayRecords = workspace.records.filter((r) => r.scheduled_date === '2026-11-29');

    // Before Breakfast is done (at 8:20 AM): Breakfast is Due, Morning Nexpro waits for Breakfast
    const at820 = new Date(2026, 10, 29, 8, 20, 0);
    const beforeBreakfast = computeDayActivities(dayRecords, workspace.schedule, at820);
    const breakfastItem = beforeBreakfast.find((i) => i.record.activity_name === 'Breakfast')!;
    const morningNexproBefore = beforeBreakfast.find(
      (i) => i.record.activity_name === 'Nexpro HP Kit – Morning 3 Tablets'
    )!;
    expect(breakfastItem.computedStatus).toBe('Due');
    expect(breakfastItem.actionButtonLabel).toBe('Breakfast Done');
    expect(morningNexproBefore.isWaitingForMeal).toBe(true);
    expect(morningNexproBefore.computedStatus).toBe('Upcoming');

    // Mark Breakfast completed at 8:20 AM -> Morning Nexpro immediately becomes Due!
    const updatedDayRecords = dayRecords.map((r) =>
      r.id === breakfastItem.record.id
        ? {
            ...r,
            status: 'Completed Late' as const,
            actual_completion_time: at820.toISOString(),
            delay_minutes: 5,
          }
        : r
    );
    const afterBreakfast = computeDayActivities(updatedDayRecords, workspace.schedule, at820);
    const morningNexproAfter = afterBreakfast.find(
      (i) => i.record.activity_name === 'Nexpro HP Kit – Morning 3 Tablets'
    )!;
    expect(morningNexproAfter.isWaitingForMeal).toBe(false);
    expect(morningNexproAfter.computedStatus).toBe('Due');
  });

  it('does not create duplicate daily_tracking records when ensured multiple times', () => {
    const w1 = createDefaultWorkspace('test-user');
    const initialCount = w1.records.length;
    const w2 = ensureTrackingRecordsExist(w1, '2026-11-29');
    expect(w2.records.length).toBe(initialCount);
    // 30 days (2026-11-28 .. 2026-12-27) * 11 items = 330 records
    expect(initialCount).toBe(330);
  });

  it('computes monthly summary accurately across the 30-day period', () => {
    const workspace = createDefaultWorkspace('test-user');
    const summary = calculateMonthlySummary(
      workspace.records,
      workspace.schedule,
      workspace.settings,
      new Date(2026, 10, 29, 10, 0, 0)
    );
    // 8 medicines per day * 30 days = 240, 3 meals per day * 30 days = 90
    expect(summary.totalScheduledMedicines).toBe(240);
    expect(summary.totalScheduledMeals).toBe(90);
  });

  it('links Evening Nexpro HP Kit to Dinner completion and marks overdue items Missed', () => {
    const workspace = createDefaultWorkspace('test-user');
    const dayRecords = workspace.records.filter((r) => r.scheduled_date === '2026-11-29');

    // At 10:18 PM: 7:00 AM Thyronorm is > 2h overdue -> Missed; Dinner (8:15 PM) is > 2h overdue -> Missed
    const at2218 = new Date(2026, 10, 29, 22, 18, 0);
    const computedLateNight = computeDayActivities(dayRecords, workspace.schedule, at2218);
    const thyronorm = computedLateNight.find((i) => i.record.activity_name === 'Thyronorm 25mg')!;
    expect(thyronorm.computedStatus).toBe('Missed');

    // If Dinner was completed at 8:20 PM, Evening Nexpro is no longer waiting for Dinner
    const dinnerItem = computedLateNight.find((i) => i.record.activity_name === 'Dinner')!;
    const at2020 = new Date(2026, 10, 29, 20, 20, 0);
    const updatedDayRecords = dayRecords.map((r) =>
      r.id === dinnerItem.record.id
        ? {
            ...r,
            status: 'Completed Late' as const,
            actual_completion_time: at2020.toISOString(),
            delay_minutes: 5,
          }
        : r
    );
    const afterDinner = computeDayActivities(updatedDayRecords, workspace.schedule, at2020);
    const eveningNexpro = afterDinner.find(
      (i) => i.record.activity_name === 'Nexpro HP Kit – Evening 3 Tablets'
    )!;
    expect(eveningNexpro.isWaitingForMeal).toBe(false);
    expect(eveningNexpro.computedStatus).toBe('Due');
  });
});
