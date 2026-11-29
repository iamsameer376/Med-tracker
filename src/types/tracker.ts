export type ActivityType = 'medicine' | 'meal';

export type MealDependency = 'breakfast' | 'lunch' | 'dinner' | null;

export type TrackingStatus =
  | 'Upcoming'
  | 'Due'
  | 'Taken'
  | 'Completed'
  | 'Taken Late'
  | 'Completed Late'
  | 'Skipped'
  | 'Missed';

export interface Profile {
  id: string;
  name: string;
  pin_hash?: string | null;
  created_at: string;
}

export interface ScheduleItem {
  id: string;
  user_id: string;
  medicine_name: string;
  activity_type: ActivityType;
  /** 'HH:MM' 24-hour time (e.g., '07:00', '13:35') or 'After breakfast' / 'After dinner' */
  scheduled_time: string;
  instructions: string;
  meal_dependency: MealDependency;
  sort_order: number;
  active: boolean;
  created_at: string;
  updated_at?: string;
}

export interface DailyTrackingRecord {
  id: string;
  user_id: string;
  schedule_id: string | null;
  activity_name: string;
  activity_type: ActivityType;
  scheduled_date: string; // 'YYYY-MM-DD'
  scheduled_time: string; // 'HH:MM' or 'After breakfast' / 'After dinner'
  instructions: string;
  actual_completion_time: string | null; // ISO timestamp
  status: TrackingStatus;
  delay_minutes: number;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface TrackingSettings {
  id: string;
  user_id: string;
  start_date: string; // 'YYYY-MM-DD', default '2026-11-28'
  duration_days: number; // default 30
  timezone: string;
  notification_enabled: boolean;
  created_at: string;
  updated_at?: string;
}

export interface ComputedActivityItem {
  record: DailyTrackingRecord;
  scheduleItem?: ScheduleItem;
  effectiveScheduledAt: Date | null;
  displayScheduledTime: string;
  computedStatus: TrackingStatus;
  countdownText: string | null;
  isWaitingForMeal: boolean;
  waitingMealName: string | null;
  isAfterMeal: boolean;
  section: 'morning' | 'afternoon' | 'night';
  actionButtonLabel: string;
}

export interface MonthlySummary {
  totalScheduledMedicines: number;
  medicinesTakenOnTime: number;
  medicinesTakenLate: number;
  medicinesMissed: number;
  totalSkippedActivities: number;
  totalCompletedMeals: number;
  totalScheduledMeals: number;
  completionRatePercent: number;
}
