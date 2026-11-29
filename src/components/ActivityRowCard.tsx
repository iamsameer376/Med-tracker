import { Check, Pencil, Pill, SkipForward, Utensils } from 'lucide-react';
import type { ComputedActivityItem } from '../types/tracker';
import { formatIsoTo12Hour, isCompletedStatus } from '../lib/trackingLogic';
import { StatusBadge } from './StatusBadge';

interface ActivityRowCardProps {
  item: ComputedActivityItem;
  isSubmitting: boolean;
  onComplete: (item: ComputedActivityItem) => void;
  onRequestSkip: (item: ComputedActivityItem) => void;
  onRequestEdit: (item: ComputedActivityItem) => void;
}

export function ActivityRowCard({
  item,
  isSubmitting,
  onComplete,
  onRequestSkip,
  onRequestEdit,
}: ActivityRowCardProps) {
  const { record, computedStatus, displayScheduledTime, countdownText, actionButtonLabel } = item;
  const isMedicine = record.activity_type === 'medicine';
  const isDue = computedStatus === 'Due';
  const isCompleted = isCompletedStatus(computedStatus);
  const isLate = computedStatus === 'Taken Late' || computedStatus === 'Completed Late';
  const isMissed = computedStatus === 'Missed';
  const isSkipped = computedStatus === 'Skipped';
  const isUpcoming = computedStatus === 'Upcoming';

  let cardBorder = 'border-slate-200 bg-white';
  if (isDue) cardBorder = 'border-orange-400 bg-orange-50/70 shadow-sm';
  else if (isCompleted && !isLate) cardBorder = 'border-green-300 bg-green-50/50';
  else if (isLate) cardBorder = 'border-orange-300 bg-orange-50/40';
  else if (isMissed) cardBorder = 'border-red-300 bg-red-50/40';
  else if (isSkipped) cardBorder = 'border-slate-300 bg-slate-100/70';

  return (
    <article
      className={`rounded-2xl border-2 p-4 sm:p-5 transition-colors ${cardBorder}`}
      aria-label={`${record.activity_name} at ${displayScheduledTime}`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3.5">
          <div
            className={`mt-0.5 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
              isMedicine ? 'bg-teal-100 text-teal-800' : 'bg-amber-100 text-amber-800'
            }`}
          >
            {isMedicine ? (
              <Pill className="h-6 w-6" aria-hidden="true" />
            ) : (
              <Utensils className="h-6 w-6" aria-hidden="true" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xl font-bold text-slate-900 leading-snug">
                {record.activity_name}
              </h3>
            </div>

            <p className="mt-1 text-base font-semibold text-slate-700">
              Scheduled: <span className="text-slate-900">{displayScheduledTime}</span>
            </p>

            {isUpcoming && countdownText && (
              <p className="mt-1 text-base font-medium text-teal-800">
                {item.isWaitingForMeal ? `Status: ${countdownText}` : `Countdown: ${countdownText}`}
              </p>
            )}

            {isCompleted && (
              <p className="mt-1.5 text-base font-bold text-green-800">
                ✓ Recorded time: {formatIsoTo12Hour(record.actual_completion_time)}
              </p>
            )}

            {isSkipped && (
              <p className="mt-1.5 text-base font-semibold text-slate-700">
                Skipped at {formatIsoTo12Hour(record.actual_completion_time)}
              </p>
            )}

            {record.notes && (
              <p className="mt-1.5 rounded-xl bg-white/80 px-3 py-1.5 text-sm text-slate-700 border border-slate-200">
                Note: {record.notes}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:justify-end">
          <StatusBadge status={computedStatus} />
        </div>
      </div>

      {/* Late warning */}
      {isLate && record.delay_minutes >= 5 && (
        <div className="mt-3 rounded-xl border border-orange-300 bg-orange-100 px-4 py-3 text-base font-semibold text-orange-950">
          <span aria-hidden="true">⏰ </span>
          {isMedicine
            ? 'You took this medicine later than scheduled.'
            : 'Completed later than scheduled.'}{' '}
          <span className="font-bold">({record.delay_minutes} minutes late)</span>
        </div>
      )}

      {/* Missed gentle message */}
      {isMissed && (
        <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-base font-medium text-red-900">
          {isMedicine
            ? "Not recorded yet. Please follow your doctor's instructions about missed doses."
            : 'Not recorded yet. You can still record it or mark it as skipped.'}
        </div>
      )}

      {/* Action Buttons */}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {isDue && (
          <>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => onComplete(item)}
              className="inline-flex min-h-[56px] flex-1 sm:flex-initial items-center justify-center gap-2 rounded-2xl bg-green-700 px-6 py-3 text-lg font-bold text-white shadow-sm hover:bg-green-800 active:bg-green-900 disabled:opacity-50"
            >
              <Check className="h-6 w-6" aria-hidden="true" />
              <span>{actionButtonLabel}</span>
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => onRequestSkip(item)}
              className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 border-slate-300 bg-white px-5 py-3 text-base font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
            >
              <SkipForward className="h-5 w-5" aria-hidden="true" />
              <span>Skip</span>
            </button>
          </>
        )}

        {isMissed && (
          <>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => onRequestEdit(item)}
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-orange-600 px-5 py-2.5 text-base font-bold text-white hover:bg-orange-700 disabled:opacity-50"
            >
              <Check className="h-5 w-5" aria-hidden="true" />
              <span>Record Late</span>
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => onRequestSkip(item)}
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border-2 border-slate-300 bg-white px-4 py-2.5 text-base font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
            >
              <SkipForward className="h-5 w-5" aria-hidden="true" />
              <span>Skip</span>
            </button>
          </>
        )}

        {(isCompleted || isSkipped || isUpcoming) && (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => onRequestEdit(item)}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-2 border-slate-300 bg-white px-4 py-2 text-base font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            <span>{isUpcoming ? 'Record / Edit' : 'Correct Entry'}</span>
          </button>
        )}
      </div>
    </article>
  );
}
