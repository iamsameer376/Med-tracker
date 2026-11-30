import { generateUuid } from '../lib/cryptoUtils';
import type { ActivityType, MealDependency, ScheduleItem } from '../types/tracker';

export interface DefaultScheduleSeed {
  medicine_name: string;
  activity_type: ActivityType;
  scheduled_time: string;
  instructions: string;
  meal_dependency: MealDependency;
  sort_order: number;
}

export const DEFAULT_TRACKING_START_DATE = '2026-11-28';
export const DEFAULT_TRACKING_DURATION_DAYS = 30;

/**
 * Exact schedule preserved from the specification.
 * Do not alter medicine names, meal names, or scheduled timings.
 */
export const DEFAULT_SCHEDULE_SEEDS: DefaultScheduleSeed[] = [
  // Morning schedule
  {
    medicine_name: 'Thyronorm 25mg',
    activity_type: 'medicine',
    scheduled_time: '07:00',
    instructions: '',
    meal_dependency: null,
    sort_order: 1,
  },
  {
    medicine_name: 'Zentapride SR',
    activity_type: 'medicine',
    scheduled_time: '08:00',
    instructions: '',
    meal_dependency: null,
    sort_order: 2,
  },
  {
    medicine_name: 'Novagel-O Syrup',
    activity_type: 'medicine',
    scheduled_time: '08:10',
    instructions: '',
    meal_dependency: null,
    sort_order: 3,
  },
  {
    medicine_name: 'Breakfast',
    activity_type: 'meal',
    scheduled_time: '08:15',
    instructions: '',
    meal_dependency: null,
    sort_order: 4,
  },
  {
    medicine_name: 'Nexpro HP Kit – Morning 3 Tablets',
    activity_type: 'medicine',
    scheduled_time: 'After breakfast',
    instructions: 'After breakfast',
    meal_dependency: 'breakfast',
    sort_order: 5,
  },

  // Afternoon schedule
  {
    medicine_name: 'Novagel-O Syrup',
    activity_type: 'medicine',
    scheduled_time: '13:30',
    instructions: '',
    meal_dependency: null,
    sort_order: 6,
  },
  {
    medicine_name: 'Lunch',
    activity_type: 'meal',
    scheduled_time: '13:35',
    instructions: '',
    meal_dependency: null,
    sort_order: 7,
  },

  // Night schedule
  {
    medicine_name: 'Vongress 20',
    activity_type: 'medicine',
    scheduled_time: '20:00',
    instructions: '',
    meal_dependency: null,
    sort_order: 8,
  },
  {
    medicine_name: 'Novagel-O Syrup',
    activity_type: 'medicine',
    scheduled_time: '20:10',
    instructions: '',
    meal_dependency: null,
    sort_order: 9,
  },
  {
    medicine_name: 'Dinner',
    activity_type: 'meal',
    scheduled_time: '20:15',
    instructions: '',
    meal_dependency: null,
    sort_order: 10,
  },
  {
    medicine_name: 'Nexpro HP Kit – Evening 3 Tablets',
    activity_type: 'medicine',
    scheduled_time: 'After dinner',
    instructions: 'After dinner',
    meal_dependency: 'dinner',
    sort_order: 11,
  },
];

export function buildLocalDefaultSchedule(userId: string): ScheduleItem[] {
  const now = new Date().toISOString();
  return DEFAULT_SCHEDULE_SEEDS.map((seed) => ({
    id: generateUuid(),
    user_id: userId,
    medicine_name: seed.medicine_name,
    activity_type: seed.activity_type,
    scheduled_time: seed.scheduled_time,
    instructions: seed.instructions,
    meal_dependency: seed.meal_dependency,
    sort_order: seed.sort_order,
    active: true,
    created_at: now,
    updated_at: now,
  }));
}
