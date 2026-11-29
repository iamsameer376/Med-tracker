import { Check, CheckCircle2, Clock, Pill, SkipForward, Utensils } from 'lucide-react';
import type { ComputedActivityItem } from '../types/tracker';
import {
  formatLongDate,
  getGreeting,
  isCompletedStatus,
} from '../lib/trackingLogic';
import { ActivityRowCard } from './ActivityRowCard';

interface HomeDashboardProps {
  userName: string;
  now: Date;
  todayItems: ComputedActivityItem[];
  nextActivity: ComputedActivityItem | null;
  isSubmitting: boolean;
  onComplete: (item: ComputedActivityItem) => void;
  onRequestSkip: (item: ComputedActivityItem) => void;
  onRequestEdit: (item: ComputedActivityItem) => void;
}

export function HomeDashboard({
  userName,
  now,
  todayItems,
  nextActivity,
  isSubmitting,
  onComplete,
  onRequestSkip,
  onRequestEdit,
}: HomeDashboardProps) {
  const completedCount = todayItems.filter((item) =>
    isCompletedStatus(item.computedStatus)
  ).length;
  const totalCount = todayItems.length;
  const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  const missedCount = todayItems.filter((item) => item.computedStatus === 'Missed').length;

  const liveClock = now.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });

  const nextIsDue = nextActivity?.computedStatus === 'Due';
  const nextIsMedicine = nextActivity?.record.activity_type === 'medicine';

  return (
    <div className="space-y-6">
      {/* TOP: Date, Live Clock, Greeting & Today's Progress */}
      <section className="rounded-3xl bg-teal-800 p-4 sm:p-6 text-white shadow-md">
        <div className="flex flex-col gap-3 sm:gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-base sm:text-lg font-medium text-teal-100">{formatLongDate(now)}</p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight break-words">
              {getGreeting(now)}, {userName}
            </h1>
          </div>

          <div className="rounded-2xl bg-teal-900/70 px-4 sm:px-5 py-2.5 sm:py-3 text-left sm:text-right border border-teal-600/50 shrink-0">
            <p className="text-xs font-bold uppercase tracking-wider text-teal-200">
              Current Time
            </p>
            <p className="mt-0.5 text-2xl sm:text-4xl font-extrabold tabular-nums whitespace-nowrap">
              {liveClock}
            </p>
          </div>
        </div>

        {/* Today's Progress Bar */}
        <div className="mt-6 rounded-2xl bg-teal-900/50 p-4 border border-teal-700/60">
          <div className="flex flex-wrap items-center justify-between gap-2 text-base font-bold">
            <span>Today&apos;s Progress</span>
            <span>
              {completedCount} of {totalCount} completed ({progressPercent}%)
            </span>
          </div>
          <div
            className="mt-2.5 h-4 w-full overflow-hidden rounded-full bg-teal-950/70"
            role="progressbar"
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Today's completion progress"
          >
            <div
              className="h-full rounded-full bg-green-400 transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          {missedCount > 0 && (
            <p className="mt-2.5 text-sm font-semibold text-amber-200">
              {missedCount} earlier {missedCount === 1 ? 'activity is' : 'activities are'} not
              recorded yet today. You can scroll down to record or skip them.
            </p>
          )}
        </div>
      </section>

      {/* MIDDLE: Large Next Upcoming / Due Activity Card */}
      <section aria-label="Next upcoming activity">
        {nextActivity ? (
          <div
            className={`rounded-3xl border-3 p-6 sm:p-8 shadow-md ${
              nextIsDue
                ? 'border-orange-500 bg-orange-50'
                : 'border-teal-600 bg-white'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <span
                className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-extrabold uppercase tracking-wider ${
                  nextIsDue
                    ? 'bg-orange-600 text-white'
                    : 'bg-teal-100 text-teal-900'
                }`}
              >
                {nextIsDue
                  ? nextIsMedicine
                    ? 'TIME FOR MEDICINE'
                    : 'MEAL TIME NOW'
                  : nextIsMedicine
                  ? 'NEXT MEDICINE'
                  : 'NEXT MEAL'}
              </span>

              <div
                className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
                  nextIsMedicine ? 'bg-teal-100 text-teal-800' : 'bg-amber-100 text-amber-800'
                }`}
              >
                {nextIsMedicine ? (
                  <Pill className="h-7 w-7" aria-hidden="true" />
                ) : (
                  <Utensils className="h-7 w-7" aria-hidden="true" />
                )}
              </div>
            </div>

            <h2 className="mt-4 text-2xl sm:text-4xl font-extrabold text-slate-900 leading-tight break-words">
              {nextActivity.record.activity_name}
            </h2>

            <div className="mt-4 space-y-2 text-xl font-bold text-slate-700">
              <p>
                Scheduled:{' '}
                <span className="text-slate-900">{nextActivity.displayScheduledTime}</span>
              </p>

              {!nextIsDue && nextActivity.countdownText && (
                <p className="flex items-center gap-2 text-teal-800">
                  <Clock className="h-6 w-6 shrink-0" aria-hidden="true" />
                  <span>
                    {nextActivity.isWaitingForMeal
                      ? `Waiting: ${nextActivity.countdownText}`
                      : `Countdown: ${nextActivity.countdownText}`}
                  </span>
                </p>
              )}

              {nextIsDue && (
                <p className="text-orange-800">
                  It is time now. Tap the green button below once completed.
                </p>
              )}
            </div>

            {/* Only show the main action button when the activity is DUE */}
            {nextIsDue ? (
              <div className="mt-6 flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => onComplete(nextActivity)}
                  className="inline-flex min-h-[64px] flex-1 items-center justify-center gap-3 rounded-2xl bg-green-700 px-6 py-4 text-2xl font-extrabold text-white shadow-md hover:bg-green-800 active:bg-green-900 disabled:opacity-50"
                >
                  <Check className="h-7 w-7 stroke-[3]" aria-hidden="true" />
                  <span>{nextActivity.actionButtonLabel}</span>
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => onRequestSkip(nextActivity)}
                  className="inline-flex min-h-[64px] items-center justify-center gap-2 rounded-2xl border-2 border-slate-300 bg-white px-6 py-4 text-xl font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
                >
                  <SkipForward className="h-6 w-6" aria-hidden="true" />
                  <span>Skip</span>
                </button>
              </div>
            ) : (
              <div className="mt-6 rounded-2xl bg-slate-100 px-4 py-3 text-base font-medium text-slate-700">
                The completion button will appear automatically when it is time.
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-3xl border-2 border-green-300 bg-green-50 p-6 sm:p-8 text-center">
            <CheckCircle2 className="mx-auto h-14 w-14 text-green-700" aria-hidden="true" />
            <h2 className="mt-3 text-2xl sm:text-3xl font-extrabold text-slate-900">
              No more scheduled activities left today
            </h2>
            <p className="mt-2 text-lg text-slate-700">
              {missedCount > 0
                ? 'Please check the timeline below if you need to record any missed items.'
                : 'Great job! All scheduled medicines and meals for today are finished.'}
            </p>
          </div>
        )}
      </section>

      {/* BOTTOM: Today's Complete Medicine and Meal Timeline */}
      <section aria-label="Today's complete schedule timeline">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-2xl font-extrabold text-slate-900">
            Today&apos;s Complete Schedule
          </h2>
          <span className="text-base font-bold text-slate-600">
            {totalCount} activities
          </span>
        </div>

        <div className="space-y-4">
          {todayItems.map((item) => (
            <ActivityRowCard
              key={item.record.id}
              item={item}
              isSubmitting={isSubmitting}
              onComplete={onComplete}
              onRequestSkip={onRequestSkip}
              onRequestEdit={onRequestEdit}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
