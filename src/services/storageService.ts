import {
  DEFAULT_SCHEDULE_SEEDS,
  DEFAULT_TRACKING_DURATION_DAYS,
  DEFAULT_TRACKING_START_DATE,
  buildLocalDefaultSchedule,
} from '../data/defaultSchedule';
import { generateUuid, sha256Hex } from '../lib/cryptoUtils';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { addDaysToDateString, getLocalDateString } from '../lib/trackingLogic';
import type {
  DailyTrackingRecord,
  Profile,
  ScheduleItem,
  TrackingSettings,
} from '../types/tracker';

const LOCAL_DATA_KEY_PREFIX = 'med_tracker_data_v1_';
const SYNC_QUEUE_KEY_PREFIX = 'med_tracker_sync_queue_v1_';

export interface UserWorkspaceData {
  profile: Profile;
  schedule: ScheduleItem[];
  records: DailyTrackingRecord[];
  settings: TrackingSettings;
}

interface PendingMutation {
  id: string;
  table: 'profiles' | 'medicine_schedule' | 'daily_tracking' | 'tracking_settings';
  action: 'upsert' | 'delete';
  payload: Record<string, unknown>;
  createdAt: string;
}

function getDetectedTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export async function hashPin(pin: string): Promise<string> {
  return sha256Hex(`med-tracker-pin:${pin}`);
}

function getLocalWorkspace(userId: string): UserWorkspaceData | null {
  try {
    const raw = localStorage.getItem(`${LOCAL_DATA_KEY_PREFIX}${userId}`);
    if (!raw) return null;
    return JSON.parse(raw) as UserWorkspaceData;
  } catch {
    return null;
  }
}

function saveLocalWorkspace(userId: string, data: UserWorkspaceData): void {
  try {
    localStorage.setItem(`${LOCAL_DATA_KEY_PREFIX}${userId}`, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function getPendingQueue(userId: string): PendingMutation[] {
  try {
    const raw = localStorage.getItem(`${SYNC_QUEUE_KEY_PREFIX}${userId}`);
    if (!raw) return [];
    return JSON.parse(raw) as PendingMutation[];
  } catch {
    return [];
  }
}

function savePendingQueue(userId: string, queue: PendingMutation[]): void {
  try {
    localStorage.setItem(`${SYNC_QUEUE_KEY_PREFIX}${userId}`, JSON.stringify(queue));
  } catch {
    // Ignore
  }
}

function enqueueMutation(userId: string, mutation: Omit<PendingMutation, 'id' | 'createdAt'>): void {
  const queue = getPendingQueue(userId);
  queue.push({
    ...mutation,
    id: generateUuid(),
    createdAt: new Date().toISOString(),
  });
  savePendingQueue(userId, queue);
}

export function getPendingSyncCount(userId: string): number {
  return getPendingQueue(userId).length;
}

export function createDefaultWorkspace(userId: string, displayName = 'Family Member'): UserWorkspaceData {
  const now = new Date().toISOString();
  const profile: Profile = {
    id: userId,
    name: displayName,
    pin_hash: null,
    created_at: now,
  };
  const schedule = buildLocalDefaultSchedule(userId);
  const settings: TrackingSettings = {
    id: `local-settings-${userId}`,
    user_id: userId,
    start_date: DEFAULT_TRACKING_START_DATE,
    duration_days: DEFAULT_TRACKING_DURATION_DAYS,
    timezone: getDetectedTimezone(),
    notification_enabled: true,
    created_at: now,
    updated_at: now,
  };
  const workspace: UserWorkspaceData = {
    profile,
    schedule,
    records: [],
    settings,
  };
  return ensureTrackingRecordsExist(workspace, getLocalDateString());
}

/**
 * Generates missing daily_tracking records for active schedule items across
 * the configured tracking period (including today), without creating duplicates.
 */
export function ensureTrackingRecordsExist(
  workspace: UserWorkspaceData,
  todayStr: string
): UserWorkspaceData {
  const activeSchedule = workspace.schedule.filter((s) => s.active);
  const existingKeys = new Set(
    workspace.records
      .filter((r) => r.schedule_id !== null)
      .map((r) => `${r.schedule_id}__${r.scheduled_date}`)
  );

  const datesToEnsure = new Set<string>();
  datesToEnsure.add(todayStr);

  for (let i = 0; i < workspace.settings.duration_days; i++) {
    datesToEnsure.add(addDaysToDateString(workspace.settings.start_date, i));
  }

  const nowIso = new Date().toISOString();
  const newRecords: DailyTrackingRecord[] = [];

  for (const dateStr of datesToEnsure) {
    for (const sched of activeSchedule) {
      const key = `${sched.id}__${dateStr}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);

      newRecords.push({
        id: generateUuid(),
        user_id: workspace.profile.id,
        schedule_id: sched.id,
        activity_name: sched.medicine_name,
        activity_type: sched.activity_type,
        scheduled_date: dateStr,
        scheduled_time: sched.scheduled_time,
        instructions: sched.instructions || '',
        actual_completion_time: null,
        status: dateStr < todayStr ? 'Missed' : 'Upcoming',
        delay_minutes: 0,
        notes: '',
        created_at: nowIso,
        updated_at: nowIso,
      });
    }
  }

  if (newRecords.length === 0) {
    return workspace;
  }

  return {
    ...workspace,
    records: [...workspace.records, ...newRecords],
  };
}

export async function flushPendingSync(userId: string): Promise<{ synced: number; remaining: number }> {
  if (!isSupabaseConfigured || !supabase || !navigator.onLine) {
    return { synced: 0, remaining: getPendingQueue(userId).length };
  }

  const queue = getPendingQueue(userId);
  if (queue.length === 0) return { synced: 0, remaining: 0 };

  let synced = 0;
  const remaining: PendingMutation[] = [];

  for (const item of queue) {
    try {
      if (item.action === 'upsert') {
        if (item.table === 'daily_tracking') {
          const { error } = await supabase
            .from('daily_tracking')
            .upsert(item.payload, { onConflict: 'id' });
          if (error) throw error;
        } else if (item.table === 'medicine_schedule') {
          const { error } = await supabase
            .from('medicine_schedule')
            .upsert(item.payload, { onConflict: 'id' });
          if (error) throw error;
        } else if (item.table === 'tracking_settings') {
          const { error } = await supabase
            .from('tracking_settings')
            .upsert(item.payload, { onConflict: 'user_id' });
          if (error) throw error;
        } else if (item.table === 'profiles') {
          const { error } = await supabase
            .from('profiles')
            .upsert(item.payload, { onConflict: 'id' });
          if (error) throw error;
        }
      } else if (item.action === 'delete') {
        const id = item.payload.id as string;
        const { error } = await supabase.from(item.table).delete().eq('id', id);
        if (error) throw error;
      }
      synced++;
    } catch {
      remaining.push(item);
    }
  }

  savePendingQueue(userId, remaining);
  return { synced, remaining: remaining.length };
}

export async function loadWorkspace(
  userId: string,
  displayName = 'Family Member',
  isRemoteUser = false
): Promise<{ data: UserWorkspaceData; syncedFromCloud: boolean }> {
  const todayStr = getLocalDateString();
  const cached = getLocalWorkspace(userId);

  if (!isRemoteUser || !isSupabaseConfigured || !supabase || !navigator.onLine) {
    const base = cached || createDefaultWorkspace(userId, displayName);
    const updated = ensureTrackingRecordsExist(base, todayStr);
    saveLocalWorkspace(userId, updated);
    return { data: updated, syncedFromCloud: false };
  }

  try {
    // Push any pending offline edits first
    await flushPendingSync(userId);

    const [profileRes, schedRes, settingsRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
      supabase
        .from('medicine_schedule')
        .select('*')
        .eq('user_id', userId)
        .order('sort_order', { ascending: true }),
      supabase.from('tracking_settings').select('*').eq('user_id', userId).maybeSingle(),
    ]);

    if (profileRes.error) throw profileRes.error;
    if (schedRes.error) throw schedRes.error;
    if (settingsRes.error) throw settingsRes.error;

    let profile: Profile;
    if (profileRes.data) {
      profile = profileRes.data as Profile;
    } else {
      profile = {
        id: userId,
        name: displayName,
        pin_hash: null,
        created_at: new Date().toISOString(),
      };
      await supabase.from('profiles').upsert(profile, { onConflict: 'id' });
    }

    let settings: TrackingSettings;
    if (settingsRes.data) {
      settings = settingsRes.data as TrackingSettings;
    } else {
      settings = {
        id: generateUuid(),
        user_id: userId,
        start_date: DEFAULT_TRACKING_START_DATE,
        duration_days: DEFAULT_TRACKING_DURATION_DAYS,
        timezone: getDetectedTimezone(),
        notification_enabled: true,
        created_at: new Date().toISOString(),
      };
      await supabase.from('tracking_settings').upsert(settings, { onConflict: 'user_id' });
    }

    let schedule = (schedRes.data || []) as ScheduleItem[];
    if (schedule.length === 0) {
      const seedsToInsert = DEFAULT_SCHEDULE_SEEDS.map((seed) => ({
        id: generateUuid(),
        user_id: userId,
        medicine_name: seed.medicine_name,
        activity_type: seed.activity_type,
        scheduled_time: seed.scheduled_time,
        instructions: seed.instructions,
        meal_dependency: seed.meal_dependency,
        sort_order: seed.sort_order,
        active: true,
      }));
      const { data: insertedSched, error: insertSchedErr } = await supabase
        .from('medicine_schedule')
        .insert(seedsToInsert)
        .select('*');
      if (insertSchedErr) throw insertSchedErr;
      schedule = (insertedSched || []) as ScheduleItem[];
    }

    // Fetch records for the tracking window + today
    const minDate =
      settings.start_date < todayStr ? settings.start_date : todayStr;
    const windowEnd = addDaysToDateString(settings.start_date, settings.duration_days);
    const maxDate = windowEnd > todayStr ? windowEnd : todayStr;

    const { data: recordsData, error: recErr } = await supabase
      .from('daily_tracking')
      .select('*')
      .eq('user_id', userId)
      .gte('scheduled_date', minDate)
      .lte('scheduled_date', maxDate);

    if (recErr) throw recErr;

    const workspace: UserWorkspaceData = {
      profile,
      schedule,
      records: (recordsData || []) as DailyTrackingRecord[],
      settings,
    };

    const prevCount = workspace.records.length;
    const ensured = ensureTrackingRecordsExist(workspace, todayStr);

    if (ensured.records.length > prevCount) {
      const added = ensured.records.slice(prevCount);
      // Insert newly generated daily tracking records without duplicating
      await supabase.from('daily_tracking').upsert(added, {
        onConflict: 'user_id,schedule_id,scheduled_date',
        ignoreDuplicates: true,
      });
    }

    saveLocalWorkspace(userId, ensured);
    return { data: ensured, syncedFromCloud: true };
  } catch {
    const fallback = cached || createDefaultWorkspace(userId, displayName);
    const updated = ensureTrackingRecordsExist(fallback, todayStr);
    saveLocalWorkspace(userId, updated);
    return { data: updated, syncedFromCloud: false };
  }
}

export async function persistTrackingRecord(
  userId: string,
  record: DailyTrackingRecord,
  workspace: UserWorkspaceData,
  isRemoteUser: boolean
): Promise<UserWorkspaceData> {
  const exists = workspace.records.some((r) => r.id === record.id);
  const nextRecords = exists
    ? workspace.records.map((r) => (r.id === record.id ? record : r))
    : [...workspace.records, record];

  const nextWorkspace: UserWorkspaceData = {
    ...workspace,
    records: nextRecords,
  };
  saveLocalWorkspace(userId, nextWorkspace);

  if (isRemoteUser && isSupabaseConfigured && supabase) {
    if (navigator.onLine) {
      const { error } = await supabase
        .from('daily_tracking')
        .upsert(record, { onConflict: 'id' });
      if (error) {
        enqueueMutation(userId, {
          table: 'daily_tracking',
          action: 'upsert',
          payload: record as unknown as Record<string, unknown>,
        });
      }
    } else {
      enqueueMutation(userId, {
        table: 'daily_tracking',
        action: 'upsert',
        payload: record as unknown as Record<string, unknown>,
      });
    }
  }

  return nextWorkspace;
}

export async function ensureAndPersistTodayRecords(
  userId: string,
  workspace: UserWorkspaceData,
  todayStr: string,
  isRemoteUser: boolean
): Promise<UserWorkspaceData> {
  const prevCount = workspace.records.length;
  const ensured = ensureTrackingRecordsExist(workspace, todayStr);
  if (ensured.records.length === prevCount) {
    return workspace;
  }

  saveLocalWorkspace(userId, ensured);
  const added = ensured.records.slice(prevCount);

  if (isRemoteUser && isSupabaseConfigured && supabase && added.length > 0) {
    if (navigator.onLine) {
      const { error } = await supabase.from('daily_tracking').upsert(added, {
        onConflict: 'user_id,schedule_id,scheduled_date',
        ignoreDuplicates: true,
      });
      if (error) {
        for (const rec of added) {
          enqueueMutation(userId, {
            table: 'daily_tracking',
            action: 'upsert',
            payload: rec as unknown as Record<string, unknown>,
          });
        }
      }
    } else {
      for (const rec of added) {
        enqueueMutation(userId, {
          table: 'daily_tracking',
          action: 'upsert',
          payload: rec as unknown as Record<string, unknown>,
        });
      }
    }
  }

  return ensured;
}

export async function persistScheduleItem(
  userId: string,
  item: ScheduleItem,
  workspace: UserWorkspaceData,
  isRemoteUser: boolean
): Promise<UserWorkspaceData> {
  const exists = workspace.schedule.some((s) => s.id === item.id);
  const nextSchedule = exists
    ? workspace.schedule.map((s) => (s.id === item.id ? item : s))
    : [...workspace.schedule, item];

  const todayStr = getLocalDateString();
  const removedRecordIds: string[] = [];

  // Update unrecorded future/today records when active; remove unrecorded future/today records when paused,
  // while always preserving completed, skipped, and past historical records.
  const nextRecords: DailyTrackingRecord[] = [];
  for (const r of workspace.records) {
    const isUnrecordedFutureOrToday =
      r.schedule_id === item.id &&
      r.scheduled_date >= todayStr &&
      !r.actual_completion_time &&
      r.status !== 'Skipped';

    if (isUnrecordedFutureOrToday && !item.active) {
      removedRecordIds.push(r.id);
      continue;
    }

    if (isUnrecordedFutureOrToday && item.active) {
      nextRecords.push({
        ...r,
        activity_name: item.medicine_name,
        activity_type: item.activity_type,
        scheduled_time: item.scheduled_time,
        instructions: item.instructions,
        updated_at: new Date().toISOString(),
      });
    } else {
      nextRecords.push(r);
    }
  }

  const baseWorkspace: UserWorkspaceData = {
    ...workspace,
    schedule: nextSchedule,
    records: nextRecords,
  };
  const ensured = ensureTrackingRecordsExist(baseWorkspace, todayStr);
  saveLocalWorkspace(userId, ensured);

  if (isRemoteUser && isSupabaseConfigured && supabase) {
    const touched = ensured.records.filter(
      (r) =>
        r.schedule_id === item.id &&
        r.scheduled_date >= todayStr &&
        !r.actual_completion_time &&
        r.status !== 'Skipped'
    );

    if (navigator.onLine) {
      const { error } = await supabase
        .from('medicine_schedule')
        .upsert(item, { onConflict: 'id' });
      if (error) {
        enqueueMutation(userId, {
          table: 'medicine_schedule',
          action: 'upsert',
          payload: item as unknown as Record<string, unknown>,
        });
      }

      if (removedRecordIds.length > 0) {
        const { error: delErr } = await supabase
          .from('daily_tracking')
          .delete()
          .in('id', removedRecordIds);
        if (delErr) {
          for (const id of removedRecordIds) {
            enqueueMutation(userId, {
              table: 'daily_tracking',
              action: 'delete',
              payload: { id },
            });
          }
        }
      }

      if (touched.length > 0) {
        const { error: touchErr } = await supabase
          .from('daily_tracking')
          .upsert(touched, { onConflict: 'id' });
        if (touchErr) {
          for (const rec of touched) {
            enqueueMutation(userId, {
              table: 'daily_tracking',
              action: 'upsert',
              payload: rec as unknown as Record<string, unknown>,
            });
          }
        }
      }
    } else {
      enqueueMutation(userId, {
        table: 'medicine_schedule',
        action: 'upsert',
        payload: item as unknown as Record<string, unknown>,
      });
      for (const id of removedRecordIds) {
        enqueueMutation(userId, {
          table: 'daily_tracking',
          action: 'delete',
          payload: { id },
        });
      }
      for (const rec of touched) {
        enqueueMutation(userId, {
          table: 'daily_tracking',
          action: 'upsert',
          payload: rec as unknown as Record<string, unknown>,
        });
      }
    }
  }

  return ensured;
}

export async function resetScheduleToDefault(
  userId: string,
  workspace: UserWorkspaceData,
  isRemoteUser: boolean
): Promise<UserWorkspaceData> {
  const nowIso = new Date().toISOString();
  const usedIds = new Set<string>();
  const defaultItems: ScheduleItem[] = DEFAULT_SCHEDULE_SEEDS.map((seed) => {
    const existing = workspace.schedule.find(
      (s) => !usedIds.has(s.id) && s.sort_order === seed.sort_order
    );
    if (existing) usedIds.add(existing.id);

    return {
      id: existing ? existing.id : generateUuid(),
      user_id: userId,
      medicine_name: seed.medicine_name,
      activity_type: seed.activity_type,
      scheduled_time: seed.scheduled_time,
      instructions: seed.instructions,
      meal_dependency: seed.meal_dependency,
      sort_order: seed.sort_order,
      active: true,
      created_at: existing ? existing.created_at : nowIso,
      updated_at: nowIso,
    };
  });

  // Pause any extra custom items outside the 11 defaults so history stays intact
  const extraPaused: ScheduleItem[] = workspace.schedule
    .filter((s) => !usedIds.has(s.id) && s.active)
    .map((s) => ({ ...s, active: false, updated_at: nowIso }));

  let current = workspace;
  for (const item of [...extraPaused, ...defaultItems]) {
    current = await persistScheduleItem(userId, item, current, isRemoteUser);
  }
  return current;
}

export async function persistSettings(
  userId: string,
  settings: TrackingSettings,
  workspace: UserWorkspaceData,
  isRemoteUser: boolean
): Promise<UserWorkspaceData> {
  const todayStr = getLocalDateString();
  const ensured = ensureTrackingRecordsExist(
    {
      ...workspace,
      settings,
    },
    todayStr
  );
  saveLocalWorkspace(userId, ensured);

  if (isRemoteUser && isSupabaseConfigured && supabase) {
    if (navigator.onLine) {
      const { error } = await supabase
        .from('tracking_settings')
        .upsert(settings, { onConflict: 'user_id' });
      if (error) {
        enqueueMutation(userId, {
          table: 'tracking_settings',
          action: 'upsert',
          payload: settings as unknown as Record<string, unknown>,
        });
      }
    } else {
      enqueueMutation(userId, {
        table: 'tracking_settings',
        action: 'upsert',
        payload: settings as unknown as Record<string, unknown>,
      });
    }
  }

  return ensured;
}

export async function persistProfile(
  userId: string,
  profile: Profile,
  workspace: UserWorkspaceData,
  isRemoteUser: boolean
): Promise<UserWorkspaceData> {
  const nextWorkspace: UserWorkspaceData = {
    ...workspace,
    profile,
  };
  saveLocalWorkspace(userId, nextWorkspace);

  if (isRemoteUser && isSupabaseConfigured && supabase) {
    if (navigator.onLine) {
      const { error } = await supabase
        .from('profiles')
        .upsert(profile, { onConflict: 'id' });
      if (error) {
        enqueueMutation(userId, {
          table: 'profiles',
          action: 'upsert',
          payload: profile as unknown as Record<string, unknown>,
        });
      }
    } else {
      enqueueMutation(userId, {
        table: 'profiles',
        action: 'upsert',
        payload: profile as unknown as Record<string, unknown>,
      });
    }
  }

  return nextWorkspace;
}
