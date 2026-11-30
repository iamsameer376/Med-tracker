import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, Clock, Home, Settings, WifiOff } from 'lucide-react';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import {
  calculateCompletionResult,
  computeDayActivities,
  getLocalDateString,
  pickNextActivity,
} from './lib/trackingLogic';
import {
  checkAndTriggerDueNotifications,
  registerServiceWorker,
} from './services/notificationService';
import {
  ensureAndPersistTodayRecords,
  flushPendingSync,
  getPendingSyncCount,
  loadWorkspace,
  persistProfile,
  persistScheduleItem,
  persistSettings,
  persistTrackingRecord,
  resetScheduleToDefault,
  type UserWorkspaceData,
} from './services/storageService';
import type {
  ComputedActivityItem,
  DailyTrackingRecord,
  Profile,
  ScheduleItem,
  TrackingSettings,
  TrackingStatus,
} from './types/tracker';
import { HomeDashboard } from './components/HomeDashboard';
import { ScheduleView } from './components/ScheduleView';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';
import { EditRecordModal, SkipConfirmModal } from './components/ActionModals';
import { PinLockScreen } from './components/PinLockScreen';
import { AuthScreen } from './components/AuthScreen';

type TabKey = 'home' | 'schedule' | 'history' | 'settings';

const LOCAL_FALLBACK_USER_ID = 'local-family-user';

export function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [now, setNow] = useState<Date>(() => new Date());
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Auth / session state
  const [authChecking, setAuthChecking] = useState<boolean>(isSupabaseConfigured);
  const [remoteUserId, setRemoteUserId] = useState<string | null>(null);
  const [remoteUserName, setRemoteUserName] = useState<string>('Family Member');
  const [forceLocalMode, setForceLocalMode] = useState<boolean>(!isSupabaseConfigured);
  const [showAuthScreen, setShowAuthScreen] = useState<boolean>(false);

  // App data state
  const [workspace, setWorkspace] = useState<UserWorkspaceData | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState<boolean>(true);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);
  const [isPinUnlocked, setIsPinUnlocked] = useState<boolean>(false);

  // Action & modal states
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const submittingLockRef = useRef<boolean>(false);
  const [skipTarget, setSkipTarget] = useState<ComputedActivityItem | null>(null);
  const [editTarget, setEditTarget] = useState<ComputedActivityItem | null>(null);

  const activeUserId = remoteUserId || LOCAL_FALLBACK_USER_ID;
  const isRemoteUser = Boolean(remoteUserId && !forceLocalMode);

  // Register PWA Service Worker
  useEffect(() => {
    registerServiceWorker();
  }, []);

  // Live 1-second clock
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Network listeners + auto flush offline queue
  useEffect(() => {
    const handleOnline = async () => {
      setIsOnline(true);
      if (isRemoteUser) {
        await flushPendingSync(activeUserId);
        setPendingSyncCount(getPendingSyncCount(activeUserId));
      }
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [activeUserId, isRemoteUser]);

  // Supabase Auth session listener
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthChecking(false);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      const user = data.session?.user;
      if (user) {
        setRemoteUserId(user.id);
        setRemoteUserName(
          (user.user_metadata?.name as string) || user.email?.split('@')[0] || 'Family Member'
        );
        setForceLocalMode(false);
      }
      setAuthChecking(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      const user = session?.user;
      if (user) {
        setRemoteUserId(user.id);
        setRemoteUserName(
          (user.user_metadata?.name as string) || user.email?.split('@')[0] || 'Family Member'
        );
        setForceLocalMode(false);
        setShowAuthScreen(false);
      } else {
        setRemoteUserId(null);
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  // Load workspace whenever user mode changes
  useEffect(() => {
    if (authChecking) return;
    if (isSupabaseConfigured && !remoteUserId && !forceLocalMode) {
      setLoadingWorkspace(false);
      return;
    }

    let active = true;
    setLoadingWorkspace(true);
    loadWorkspace(activeUserId, remoteUserName, isRemoteUser).then(({ data }) => {
      if (!active) return;
      setWorkspace(data);
      setPendingSyncCount(getPendingSyncCount(activeUserId));
      setLoadingWorkspace(false);
    });

    return () => {
      active = false;
    };
  }, [activeUserId, remoteUserName, isRemoteUser, authChecking, remoteUserId, forceLocalMode]);

  // Automatically generate and persist today's records if midnight crosses while app is open
  const todayStr = getLocalDateString(now);
  const lastEnsuredDateRef = useRef<string>(todayStr);
  useEffect(() => {
    if (!workspace) return;
    if (lastEnsuredDateRef.current === todayStr) return;
    lastEnsuredDateRef.current = todayStr;
    ensureAndPersistTodayRecords(activeUserId, workspace, todayStr, isRemoteUser).then((next) => {
      setWorkspace(next);
      setPendingSyncCount(getPendingSyncCount(activeUserId));
    });
  }, [todayStr, workspace, activeUserId, isRemoteUser]);

  const todayItems = useMemo(() => {
    if (!workspace) return [];
    const todayRecords = workspace.records.filter((r) => r.scheduled_date === todayStr);
    return computeDayActivities(todayRecords, workspace.schedule, now);
  }, [workspace, todayStr, now]);

  const nextActivity = useMemo(() => pickNextActivity(todayItems), [todayItems]);

  // Trigger browser / PWA notifications when items become due
  useEffect(() => {
    if (!workspace) return;
    checkAndTriggerDueNotifications(todayItems, workspace.settings.notification_enabled, now);
  }, [todayItems, workspace, now]);

  const handleCompleteItem = useCallback(
    async (item: ComputedActivityItem) => {
      if (!workspace || submittingLockRef.current) return;
      submittingLockRef.current = true;
      setIsSubmitting(true);

      try {
        const completionTime = new Date();
        const dayRecords = workspace.records.filter(
          (r) => r.scheduled_date === item.record.scheduled_date
        );
        const { status, delayMinutes } = calculateCompletionResult(
          item.record,
          completionTime,
          dayRecords,
          item.scheduleItem
        );

        const updatedRecord: DailyTrackingRecord = {
          ...item.record,
          actual_completion_time: completionTime.toISOString(),
          status,
          delay_minutes: delayMinutes,
          updated_at: completionTime.toISOString(),
        };

        const nextWorkspace = await persistTrackingRecord(
          activeUserId,
          updatedRecord,
          workspace,
          isRemoteUser
        );
        setWorkspace(nextWorkspace);
        setPendingSyncCount(getPendingSyncCount(activeUserId));
      } finally {
        submittingLockRef.current = false;
        setIsSubmitting(false);
      }
    },
    [workspace, activeUserId, isRemoteUser]
  );

  const handleConfirmSkip = useCallback(
    async (notes: string) => {
      if (!workspace || !skipTarget || submittingLockRef.current) return;
      submittingLockRef.current = true;
      setIsSubmitting(true);

      try {
        const nowIso = new Date().toISOString();
        const updatedRecord: DailyTrackingRecord = {
          ...skipTarget.record,
          actual_completion_time: nowIso,
          status: 'Skipped',
          delay_minutes: 0,
          notes: notes.trim() || skipTarget.record.notes,
          updated_at: nowIso,
        };
        const nextWorkspace = await persistTrackingRecord(
          activeUserId,
          updatedRecord,
          workspace,
          isRemoteUser
        );
        setWorkspace(nextWorkspace);
        setPendingSyncCount(getPendingSyncCount(activeUserId));
        setSkipTarget(null);
      } finally {
        submittingLockRef.current = false;
        setIsSubmitting(false);
      }
    },
    [workspace, skipTarget, activeUserId, isRemoteUser]
  );

  const handleSaveEdit = useCallback(
    async (payload: {
      status: TrackingStatus;
      timeHHMM: string;
      notes: string;
      clearEntry: boolean;
    }) => {
      if (!workspace || !editTarget || submittingLockRef.current) return;
      submittingLockRef.current = true;
      setIsSubmitting(true);

      try {
        const nowIso = new Date().toISOString();
        let updatedRecord: DailyTrackingRecord;

        if (payload.clearEntry) {
          updatedRecord = {
            ...editTarget.record,
            actual_completion_time: null,
            status: editTarget.record.scheduled_date < todayStr ? 'Missed' : 'Upcoming',
            delay_minutes: 0,
            notes: payload.notes.trim(),
            updated_at: nowIso,
          };
        } else if (payload.status === 'Skipped') {
          updatedRecord = {
            ...editTarget.record,
            actual_completion_time: editTarget.record.actual_completion_time || nowIso,
            status: 'Skipped',
            delay_minutes: 0,
            notes: payload.notes.trim(),
            updated_at: nowIso,
          };
        } else {
          const [y, m, d] = editTarget.record.scheduled_date.split('-').map(Number);
          const [hh, mm] = payload.timeHHMM.split(':').map(Number);
          const actualDate = new Date(y, m - 1, d, hh || 0, mm || 0, 0, 0);
          const dayRecords = workspace.records.filter(
            (r) => r.scheduled_date === editTarget.record.scheduled_date
          );
          const { status, delayMinutes } = calculateCompletionResult(
            editTarget.record,
            actualDate,
            dayRecords,
            editTarget.scheduleItem
          );

          updatedRecord = {
            ...editTarget.record,
            actual_completion_time: actualDate.toISOString(),
            status,
            delay_minutes: delayMinutes,
            notes: payload.notes.trim(),
            updated_at: nowIso,
          };
        }

        const nextWorkspace = await persistTrackingRecord(
          activeUserId,
          updatedRecord,
          workspace,
          isRemoteUser
        );
        setWorkspace(nextWorkspace);
        setPendingSyncCount(getPendingSyncCount(activeUserId));
        setEditTarget(null);
      } finally {
        submittingLockRef.current = false;
        setIsSubmitting(false);
      }
    },
    [workspace, editTarget, todayStr, activeUserId, isRemoteUser]
  );

  const handleUpdateProfile = async (nextProfile: Profile) => {
    if (!workspace) return;
    const next = await persistProfile(activeUserId, nextProfile, workspace, isRemoteUser);
    setWorkspace(next);
  };

  const handleUpdateSettings = async (nextSettings: TrackingSettings) => {
    if (!workspace) return;
    const next = await persistSettings(activeUserId, nextSettings, workspace, isRemoteUser);
    setWorkspace(next);
  };

  const handleSaveScheduleItem = async (item: ScheduleItem) => {
    if (!workspace) return;
    const next = await persistScheduleItem(activeUserId, item, workspace, isRemoteUser);
    setWorkspace(next);
  };

  const handleResetDefaultSchedule = async () => {
    if (!workspace) return;
    const next = await resetScheduleToDefault(activeUserId, workspace, isRemoteUser);
    setWorkspace(next);
    setPendingSyncCount(getPendingSyncCount(activeUserId));
  };

  const handleSyncNow = async () => {
    if (!isRemoteUser) return;
    await flushPendingSync(activeUserId);
    const { data } = await loadWorkspace(activeUserId, remoteUserName, true);
    setWorkspace(data);
    setPendingSyncCount(getPendingSyncCount(activeUserId));
  };

  const handleSignOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setRemoteUserId(null);
    setForceLocalMode(false);
    setWorkspace(null);
  };

  // Auth loading or sign-in screen
  if (authChecking || loadingWorkspace) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] p-6">
        <div className="text-center">
          <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-teal-700 border-t-transparent" />
          <p className="mt-4 text-xl font-bold text-slate-800">Loading your schedule...</p>
        </div>
      </div>
    );
  }

  if ((isSupabaseConfigured && !remoteUserId && !forceLocalMode) || showAuthScreen) {
    return (
      <AuthScreen
        onUseLocalMode={() => {
          setForceLocalMode(true);
          setShowAuthScreen(false);
        }}
        onAuthenticated={() => setShowAuthScreen(false)}
      />
    );
  }

  if (!workspace) return null;

  if (workspace.profile.pin_hash && !isPinUnlocked) {
    return (
      <PinLockScreen
        userName={workspace.profile.name}
        expectedPinHash={workspace.profile.pin_hash}
        onUnlock={() => setIsPinUnlocked(true)}
      />
    );
  }

  const navItems: Array<{ key: TabKey; label: string; mobileLabel: string; icon: typeof Home }> = [
    { key: 'home', label: 'Home', mobileLabel: 'Home', icon: Home },
    { key: 'schedule', label: "Today's Schedule", mobileLabel: 'Schedule', icon: Clock },
    { key: 'history', label: 'History', mobileLabel: 'History', icon: CalendarDays },
    { key: 'settings', label: 'Settings', mobileLabel: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-[100dvh] bg-[#F8FAFC] pb-28 md:pb-10">
      {/* Offline Banner */}
      {!isOnline && (
        <div
          role="status"
          className="bg-orange-600 px-4 py-2.5 text-center text-sm sm:text-base font-bold text-white flex items-center justify-center gap-2"
        >
          <WifiOff className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>
            You are offline. Your records are safely saved on this device and will sync later.
          </span>
        </div>
      )}

      {/* Desktop / Tablet Top Navigation */}
      <header className="sticky top-0 z-30 border-b-2 border-slate-200 bg-white/95 backdrop-blur safe-top-header">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-xl font-extrabold text-white">
              +
            </span>
            <span className="text-lg sm:text-xl font-extrabold text-slate-900 truncate">
              MedTracker
            </span>
          </div>

          <span className="md:hidden rounded-full bg-teal-50 border border-teal-200 px-3 py-1 text-xs font-bold text-teal-800 truncate max-w-[140px]">
            {workspace.profile.name}
          </span>

          <nav className="hidden md:flex items-center gap-2" aria-label="Main navigation">
            {navItems.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`inline-flex min-h-[48px] items-center gap-2 rounded-2xl px-4 py-2 text-base font-bold transition-colors ${
                    isActive
                      ? 'bg-teal-700 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-4xl px-4 py-6">
        {activeTab === 'home' && (
          <HomeDashboard
            userName={workspace.profile.name}
            now={now}
            todayItems={todayItems}
            nextActivity={nextActivity}
            isSubmitting={isSubmitting}
            onComplete={handleCompleteItem}
            onRequestSkip={setSkipTarget}
            onRequestEdit={setEditTarget}
          />
        )}

        {activeTab === 'schedule' && (
          <ScheduleView
            now={now}
            todayItems={todayItems}
            isSubmitting={isSubmitting}
            onComplete={handleCompleteItem}
            onRequestSkip={setSkipTarget}
            onRequestEdit={setEditTarget}
          />
        )}

        {activeTab === 'history' && (
          <HistoryView
            userName={workspace.profile.name}
            now={now}
            records={workspace.records}
            scheduleItems={workspace.schedule}
            settings={workspace.settings}
            onRequestEdit={setEditTarget}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            profile={workspace.profile}
            settings={workspace.settings}
            schedule={workspace.schedule}
            isRemoteUser={isRemoteUser}
            isOnline={isOnline}
            pendingSyncCount={pendingSyncCount}
            onUpdateProfile={handleUpdateProfile}
            onUpdateSettings={handleUpdateSettings}
            onSaveScheduleItem={handleSaveScheduleItem}
            onResetDefaultSchedule={handleResetDefaultSchedule}
            onSyncNow={handleSyncNow}
            onLockWithPin={() => setIsPinUnlocked(false)}
            onSignOut={handleSignOut}
            onOpenAuth={() => setShowAuthScreen(true)}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        className="fixed bottom-0 inset-x-0 z-30 border-t-2 border-slate-200 bg-white/95 backdrop-blur shadow-[0_-4px_16px_rgba(15,23,42,0.08)] safe-bottom-nav md:hidden"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-4">
          {navItems.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`flex min-h-[68px] flex-col items-center justify-center gap-1 px-1 py-2 text-xs font-extrabold ${
                  isActive
                    ? 'bg-teal-50 text-teal-800 border-t-4 border-teal-700'
                    : 'text-slate-600 active:bg-slate-100'
                }`}
              >
                <Icon className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span className="truncate max-w-full">{tab.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals */}
      {skipTarget && (
        <SkipConfirmModal
          key={skipTarget.record.id}
          item={skipTarget}
          isSubmitting={isSubmitting}
          onConfirm={handleConfirmSkip}
          onCancel={() => setSkipTarget(null)}
        />
      )}

      {editTarget && (
        <EditRecordModal
          key={editTarget.record.id}
          item={editTarget}
          isSubmitting={isSubmitting}
          onSave={handleSaveEdit}
          onCancel={() => setEditTarget(null)}
        />
      )}
    </div>
  );
}

export default App;
