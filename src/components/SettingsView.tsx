import { useEffect, useState } from 'react';
import {
  Bell,
  Cloud,
  CloudOff,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  User,
} from 'lucide-react';
import type {
  ActivityType,
  MealDependency,
  Profile,
  ScheduleItem,
  TrackingSettings,
} from '../types/tracker';
import { generateUuid } from '../lib/cryptoUtils';
import { formatTime12Hour, isClockTime, isValidDateString } from '../lib/trackingLogic';
import {
  getNotificationCapabilities,
  requestNotificationPermission,
  showBrowserNotification,
  type NotificationCapabilities,
} from '../services/notificationService';
import { hashPin } from '../services/storageService';
import { isSupabaseConfigured } from '../lib/supabase';

interface SettingsViewProps {
  profile: Profile;
  settings: TrackingSettings;
  schedule: ScheduleItem[];
  isRemoteUser: boolean;
  isOnline: boolean;
  pendingSyncCount: number;
  onUpdateProfile: (profile: Profile) => Promise<void>;
  onUpdateSettings: (settings: TrackingSettings) => Promise<void>;
  onSaveScheduleItem: (item: ScheduleItem) => Promise<void>;
  onResetDefaultSchedule: () => Promise<void>;
  onSyncNow: () => Promise<void>;
  onLockWithPin: () => void;
  onSignOut: () => Promise<void>;
  onOpenAuth: () => void;
}

export function SettingsView({
  profile,
  settings,
  schedule,
  isRemoteUser,
  isOnline,
  pendingSyncCount,
  onUpdateProfile,
  onUpdateSettings,
  onSaveScheduleItem,
  onResetDefaultSchedule,
  onSyncNow,
  onLockWithPin,
  onSignOut,
  onOpenAuth,
}: SettingsViewProps) {
  const [nameInput, setNameInput] = useState(profile.name);
  const [startDateInput, setStartDateInput] = useState(settings.start_date);
  const [durationInput, setDurationInput] = useState(String(settings.duration_days));
  const [newPin, setNewPin] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [notifCaps, setNotifCaps] = useState<NotificationCapabilities | null>(null);

  // Schedule editor modal / inline state
  const [editingItem, setEditingItem] = useState<ScheduleItem | null>(null);
  const [schedName, setSchedName] = useState('');
  const [schedType, setSchedType] = useState<ActivityType>('medicine');
  const [schedTimeMode, setSchedTimeMode] = useState<'clock' | 'after_breakfast' | 'after_dinner'>(
    'clock'
  );
  const [schedClock, setSchedClock] = useState('08:00');
  const [schedInstructions, setSchedInstructions] = useState('');

  useEffect(() => {
    setNameInput(profile.name);
  }, [profile.name]);

  useEffect(() => {
    setStartDateInput(settings.start_date);
    setDurationInput(String(settings.duration_days));
  }, [settings.start_date, settings.duration_days]);

  useEffect(() => {
    getNotificationCapabilities().then(setNotifCaps);
  }, []);

  const showToast = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 4000);
  };

  const handleSaveProfile = async () => {
    await onUpdateProfile({
      ...profile,
      name: nameInput.trim() || 'Family Member',
    });
    showToast('Profile name saved.');
  };

  const handleSavePin = async () => {
    if (!/^\d{4}$/.test(newPin)) {
      showToast('Please enter a 4-digit number for the Family PIN.');
      return;
    }
    const pinHash = await hashPin(newPin);
    await onUpdateProfile({
      ...profile,
      pin_hash: pinHash,
    });
    setNewPin('');
    showToast('4-digit Family PIN enabled.');
  };

  const handleRemovePin = async () => {
    await onUpdateProfile({
      ...profile,
      pin_hash: null,
    });
    showToast('Family PIN removed.');
  };

  const handleSaveTrackingPeriod = async () => {
    if (!isValidDateString(startDateInput)) {
      showToast('Please select a valid start date.');
      return;
    }
    const parsedDuration = Math.min(365, Math.max(1, Number(durationInput) || 30));
    await onUpdateSettings({
      ...settings,
      start_date: startDateInput,
      duration_days: parsedDuration,
    });
    showToast('Tracking period updated.');
  };

  const handleToggleNotifications = async () => {
    const nextEnabled = !settings.notification_enabled;
    if (nextEnabled) {
      await requestNotificationPermission();
      setNotifCaps(await getNotificationCapabilities());
    }
    await onUpdateSettings({
      ...settings,
      notification_enabled: nextEnabled,
    });
    showToast(nextEnabled ? 'Reminders enabled.' : 'Reminders turned off.');
  };

  const handleRequestPermission = async () => {
    await requestNotificationPermission();
    const caps = await getNotificationCapabilities();
    setNotifCaps(caps);
    if (caps.permission === 'granted') {
      showToast('Browser notifications allowed!');
    } else if (caps.permission === 'denied') {
      showToast('Notifications are blocked in your browser settings.');
    }
  };

  const handleTestNotification = async () => {
    const sent = await showBrowserNotification(
      'Medicine & Meal Reminder Test',
      'Reminders are working on this device.',
      `test-${Date.now()}`
    );
    showToast(
      sent
        ? 'Test notification sent!'
        : 'Please allow browser notifications first to test.'
    );
  };

  const openScheduleEditor = (item?: ScheduleItem) => {
    if (item) {
      setEditingItem(item);
      setSchedName(item.medicine_name);
      setSchedType(item.activity_type);
      if (item.meal_dependency === 'breakfast' || item.scheduled_time === 'After breakfast') {
        setSchedTimeMode('after_breakfast');
        setSchedClock('08:30');
      } else if (item.meal_dependency === 'dinner' || item.scheduled_time === 'After dinner') {
        setSchedTimeMode('after_dinner');
        setSchedClock('20:30');
      } else {
        setSchedTimeMode('clock');
        setSchedClock(isClockTime(item.scheduled_time) ? item.scheduled_time : '08:00');
      }
      setSchedInstructions(item.instructions || '');
    } else {
      const nextSort =
        schedule.reduce((max, s) => Math.max(max, s.sort_order), 0) + 1;
      setEditingItem({
        id: generateUuid(),
        user_id: profile.id,
        medicine_name: '',
        activity_type: 'medicine',
        scheduled_time: '09:00',
        instructions: '',
        meal_dependency: null,
        sort_order: nextSort,
        active: true,
        created_at: new Date().toISOString(),
      });
      setSchedName('');
      setSchedType('medicine');
      setSchedTimeMode('clock');
      setSchedClock('09:00');
      setSchedInstructions('');
    }
  };

  const handleSaveScheduleEditor = async () => {
    if (!editingItem || !schedName.trim()) return;
    let scheduledTime = schedClock;
    let mealDep: MealDependency = null;
    let instructions = schedInstructions.trim();

    if (schedTimeMode === 'after_breakfast') {
      scheduledTime = 'After breakfast';
      mealDep = 'breakfast';
      if (!instructions) instructions = 'After breakfast';
    } else if (schedTimeMode === 'after_dinner') {
      scheduledTime = 'After dinner';
      mealDep = 'dinner';
      if (!instructions) instructions = 'After dinner';
    }

    await onSaveScheduleItem({
      ...editingItem,
      medicine_name: schedName.trim(),
      activity_type: schedType,
      scheduled_time: scheduledTime,
      meal_dependency: mealDep,
      instructions,
      updated_at: new Date().toISOString(),
    });
    setEditingItem(null);
    showToast('Schedule updated.');
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-white p-5 sm:p-6 border-2 border-slate-200">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Settings</h1>
        <p className="mt-1 text-base text-slate-600">
          Manage your profile, reminders, tracking dates, and doctor-prescribed schedule.
        </p>
      </div>

      {statusMessage && (
        <div
          role="status"
          className="rounded-2xl border-2 border-teal-600 bg-teal-50 px-5 py-3.5 text-base font-bold text-teal-900"
        >
          {statusMessage}
        </div>
      )}

      {/* Account & Sync */}
      <section className="rounded-3xl bg-white p-5 sm:p-6 border-2 border-slate-200 space-y-4">
        <div className="flex items-center gap-2.5">
          <User className="h-6 w-6 text-teal-700" aria-hidden="true" />
          <h2 className="text-xl font-extrabold text-slate-900">Profile &amp; Sync</h2>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            aria-label="Your name"
            className="flex-1 rounded-2xl border-2 border-slate-300 px-4 py-3 text-lg font-semibold text-slate-900"
          />
          <button
            type="button"
            onClick={handleSaveProfile}
            className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-teal-700 px-5 py-3 text-base font-bold text-white hover:bg-teal-800"
          >
            <Save className="h-5 w-5" aria-hidden="true" />
            <span>Save Name</span>
          </button>
        </div>

        <div className="rounded-2xl bg-slate-50 p-4 border border-slate-200 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-base font-bold text-slate-800">
              {isOnline ? (
                <Cloud className="h-5 w-5 text-green-700" aria-hidden="true" />
              ) : (
                <CloudOff className="h-5 w-5 text-orange-700" aria-hidden="true" />
              )}
              <span>
                {!isSupabaseConfigured
                  ? 'Local Device Storage (Add .env Supabase keys for cloud sync)'
                  : isRemoteUser
                  ? isOnline
                    ? 'Connected to Supabase Cloud'
                    : 'Offline (Changes saved locally and will sync automatically)'
                  : 'Using Device-Only Mode'}
              </span>
            </div>

            {isRemoteUser && (
              <button
                type="button"
                onClick={onSyncNow}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-800 hover:bg-slate-100"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Sync ({pendingSyncCount} pending)</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            {isRemoteUser ? (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-slate-300 bg-white px-4 py-2 text-base font-bold text-slate-800 hover:bg-slate-100"
              >
                <LogOut className="h-5 w-5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            ) : (
              isSupabaseConfigured && (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-base font-bold text-white hover:bg-teal-800"
                >
                  <span>Sign In to Sync with Supabase</span>
                </button>
              )
            )}
          </div>
        </div>

        {/* Optional Family PIN */}
        <div className="rounded-2xl bg-slate-50 p-4 border border-slate-200 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-teal-700" aria-hidden="true" />
            <h3 className="text-lg font-bold text-slate-900">
              Optional 4-Digit Family PIN
            </h3>
          </div>
          {profile.pin_hash ? (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-base font-semibold text-green-800">
                ✓ Family PIN is active
              </span>
              <button
                type="button"
                onClick={onLockWithPin}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-800 px-4 py-2 text-sm font-bold text-white hover:bg-slate-900"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>Lock Now</span>
              </button>
              <button
                type="button"
                onClick={handleRemovePin}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-red-300 bg-white px-4 py-2 text-sm font-bold text-red-700 hover:bg-red-50"
              >
                <span>Remove PIN</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="Enter 4 digits"
                className="w-full sm:w-48 rounded-xl border-2 border-slate-300 px-4 py-2.5 text-lg font-bold tracking-widest"
              />
              <button
                type="button"
                onClick={handleSavePin}
                className="min-h-[48px] rounded-xl border-2 border-teal-700 bg-white px-4 py-2 text-base font-bold text-teal-800 hover:bg-teal-50"
              >
                Set Family PIN
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Notifications */}
      <section className="rounded-3xl bg-white p-5 sm:p-6 border-2 border-slate-200 space-y-4">
        <div className="flex items-center gap-2.5">
          <Bell className="h-6 w-6 text-teal-700" aria-hidden="true" />
          <h2 className="text-xl font-extrabold text-slate-900">
            Notifications &amp; Reminders
          </h2>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 p-4 border border-slate-200">
          <div>
            <p className="text-lg font-bold text-slate-900">Daily Medicine &amp; Meal Alerts</p>
            <p className="text-sm text-slate-600">
              Permission:{' '}
              <span className="font-bold">
                {notifCaps?.permission === 'granted'
                  ? 'Allowed'
                  : notifCaps?.permission === 'denied'
                  ? 'Blocked in browser'
                  : notifCaps?.permission === 'unsupported'
                  ? 'Not supported in this browser'
                  : 'Not requested yet'}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={handleToggleNotifications}
            className={`min-h-[52px] rounded-2xl px-5 py-2.5 text-base font-bold ${
              settings.notification_enabled
                ? 'bg-green-700 text-white hover:bg-green-800'
                : 'bg-slate-200 text-slate-800 hover:bg-slate-300'
            }`}
          >
            {settings.notification_enabled ? 'Reminders: ON' : 'Reminders: OFF'}
          </button>
        </div>

        <div className="flex flex-wrap gap-3">
          {notifCaps?.supported && notifCaps.permission !== 'granted' && (
            <button
              type="button"
              onClick={handleRequestPermission}
              className="min-h-[48px] rounded-xl bg-teal-700 px-4 py-2 text-base font-bold text-white hover:bg-teal-800"
            >
              Allow Browser Notifications
            </button>
          )}
          <button
            type="button"
            onClick={handleTestNotification}
            className="min-h-[48px] rounded-xl border-2 border-slate-300 bg-white px-4 py-2 text-base font-bold text-slate-800 hover:bg-slate-50"
          >
            Send Test Reminder
          </button>
        </div>

        <p className="text-sm text-slate-600 leading-relaxed">
          Note: Browser reminders work reliably while this app is open or pinned in your browser.
          Background alerts when the app is completely closed depend on your browser and device
          supporting PWA push notifications.
        </p>
      </section>

      {/* Tracking Period */}
      <section className="rounded-3xl bg-white p-5 sm:p-6 border-2 border-slate-200 space-y-4">
        <h2 className="text-xl font-extrabold text-slate-900">Tracking Period &amp; Timezone</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block text-base font-bold text-slate-800">
            Start Date
            <input
              type="date"
              value={startDateInput}
              onChange={(e) => setStartDateInput(e.target.value)}
              className="mt-2 w-full rounded-xl border-2 border-slate-300 px-4 py-3 text-lg font-semibold"
            />
          </label>
          <label className="block text-base font-bold text-slate-800">
            Duration (Days)
            <input
              type="number"
              min={1}
              max={365}
              value={durationInput}
              onChange={(e) => setDurationInput(e.target.value)}
              className="mt-2 w-full rounded-xl border-2 border-slate-300 px-4 py-3 text-lg font-semibold"
            />
          </label>
        </div>

        <p className="text-base text-slate-700">
          Device Timezone (automatic):{' '}
          <span className="font-bold text-slate-900">
            {Intl.DateTimeFormat().resolvedOptions().timeZone || settings.timezone}
          </span>
        </p>

        <button
          type="button"
          onClick={handleSaveTrackingPeriod}
          className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl bg-teal-700 px-5 py-3 text-base font-bold text-white hover:bg-teal-800"
        >
          <Save className="h-5 w-5" aria-hidden="true" />
          <span>Save Tracking Period</span>
        </button>
      </section>

      {/* Doctor's Prescription / Schedule Editor */}
      <section className="rounded-3xl bg-white p-5 sm:p-6 border-2 border-slate-200 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900">
              Medicine &amp; Meal Schedule
            </h2>
            <p className="text-sm text-slate-600">
              Edit timings if your doctor changes the prescription. Past history is always kept.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openScheduleEditor()}
              className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-base font-bold text-white hover:bg-teal-800"
            >
              <Plus className="h-5 w-5" aria-hidden="true" />
              <span>Add Activity</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                await onResetDefaultSchedule();
                showToast('Default schedule restored.');
              }}
              className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border-2 border-slate-300 bg-white px-4 py-2 text-base font-bold text-slate-800 hover:bg-slate-50"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Reset Default</span>
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {[...schedule]
            .sort((a, b) => a.sort_order - b.sort_order)
            .map((item) => (
              <div
                key={item.id}
                className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border-2 p-4 ${
                  item.active ? 'border-slate-200 bg-slate-50' : 'border-slate-200 bg-slate-100 opacity-60'
                }`}
              >
                <div>
                  <p className="text-lg font-bold text-slate-900">{item.medicine_name}</p>
                  <p className="text-base text-slate-700">
                    {item.activity_type === 'medicine' ? 'Medicine' : 'Meal'} •{' '}
                    {isClockTime(item.scheduled_time)
                      ? formatTime12Hour(item.scheduled_time)
                      : item.scheduled_time}
                    {!item.active && ' • (Paused)'}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => openScheduleEditor(item)}
                    className="min-h-[44px] rounded-xl border-2 border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-800 hover:bg-slate-100"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSaveScheduleItem({
                        ...item,
                        active: !item.active,
                        updated_at: new Date().toISOString(),
                      })
                    }
                    className="min-h-[44px] rounded-xl border-2 border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-800 hover:bg-slate-100"
                  >
                    {item.active ? 'Pause' : 'Enable'}
                  </button>
                </div>
              </div>
            ))}
        </div>
      </section>

      {/* Schedule Editor Modal */}
      {editingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4">
            <h3 className="text-2xl font-extrabold text-slate-900">
              {schedName ? 'Edit Schedule Item' : 'Add Medicine or Meal'}
            </h3>

            <label className="block text-base font-bold text-slate-800">
              Name
              <input
                type="text"
                value={schedName}
                onChange={(e) => setSchedName(e.target.value)}
                placeholder="e.g., Thyronorm 25mg"
                className="mt-1.5 w-full rounded-xl border-2 border-slate-300 px-4 py-3 text-lg"
              />
            </label>

            <label className="block text-base font-bold text-slate-800">
              Type
              <select
                value={schedType}
                onChange={(e) => setSchedType(e.target.value as ActivityType)}
                className="mt-1.5 w-full rounded-xl border-2 border-slate-300 px-4 py-3 text-lg bg-white"
              >
                <option value="medicine">Medicine</option>
                <option value="meal">Meal</option>
              </select>
            </label>

            <label className="block text-base font-bold text-slate-800">
              Timing Rule
              <select
                value={schedTimeMode}
                onChange={(e) =>
                  setSchedTimeMode(
                    e.target.value as 'clock' | 'after_breakfast' | 'after_dinner'
                  )
                }
                className="mt-1.5 w-full rounded-xl border-2 border-slate-300 px-4 py-3 text-lg bg-white"
              >
                <option value="clock">Specific Clock Time</option>
                <option value="after_breakfast">After breakfast</option>
                <option value="after_dinner">After dinner</option>
              </select>
            </label>

            {schedTimeMode === 'clock' && (
              <label className="block text-base font-bold text-slate-800">
                Scheduled Time
                <input
                  type="time"
                  value={schedClock}
                  onChange={(e) => setSchedClock(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border-2 border-slate-300 px-4 py-3 text-lg font-bold"
                />
              </label>
            )}

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="min-h-[52px] rounded-2xl border-2 border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveScheduleEditor}
                className="min-h-[52px] rounded-2xl bg-teal-700 px-4 py-3 text-base font-bold text-white hover:bg-teal-800"
              >
                Save Item
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
