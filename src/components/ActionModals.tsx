import { useState } from 'react';
import { X, Check, AlertTriangle } from 'lucide-react';
import type { ComputedActivityItem, TrackingStatus } from '../types/tracker';
import { formatShortDate, isCompletedStatus } from '../lib/trackingLogic';

interface SkipConfirmModalProps {
  item: ComputedActivityItem | null;
  isSubmitting: boolean;
  onConfirm: (notes: string) => void;
  onCancel: () => void;
}

export function SkipConfirmModal({
  item,
  isSubmitting,
  onConfirm,
  onCancel,
}: SkipConfirmModalProps) {
  const [notes, setNotes] = useState('');

  if (!item) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="skip-modal-title"
    >
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-200">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-orange-100 text-orange-700">
              <AlertTriangle className="h-7 w-7" />
            </div>
            <div>
              <h2 id="skip-modal-title" className="text-xl font-bold text-slate-900">
                Skip this {item.record.activity_type}?
              </h2>
              <p className="text-base text-slate-600">{item.record.activity_name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl p-2 text-slate-500 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <p className="mt-4 text-base text-slate-700 leading-relaxed">
          Skipping will record that you did not take this today. It will not mark it as completed,
          and your schedule for other medicines will stay the same.
        </p>

        <label className="mt-4 block text-base font-semibold text-slate-800">
          Reason or note (optional)
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., Doctor advised to skip today"
            className="mt-2 w-full rounded-xl border-2 border-slate-300 px-4 py-3 text-base text-slate-900 focus:border-teal-700"
          />
        </label>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="min-h-[56px] rounded-2xl border-2 border-slate-300 bg-white px-4 py-3 text-lg font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            Go Back
          </button>
          <button
            type="button"
            onClick={() => onConfirm(notes)}
            disabled={isSubmitting}
            className="min-h-[56px] rounded-2xl bg-slate-800 px-4 py-3 text-lg font-bold text-white hover:bg-slate-900 disabled:opacity-50"
          >
            {isSubmitting ? 'Saving...' : 'Yes, Skip'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface EditRecordModalProps {
  item: ComputedActivityItem | null;
  isSubmitting: boolean;
  onSave: (payload: {
    status: TrackingStatus;
    timeHHMM: string;
    notes: string;
    clearEntry: boolean;
  }) => void;
  onCancel: () => void;
}

function getInitialTimeValue(iso: string | null): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  }
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function EditRecordModal({
  item,
  isSubmitting,
  onSave,
  onCancel,
}: EditRecordModalProps) {
  const [timeHHMM, setTimeHHMM] = useState(() =>
    getInitialTimeValue(item?.record.actual_completion_time ?? null)
  );
  const [mode, setMode] = useState<'complete' | 'skip' | 'reset'>(() => {
    if (!item) return 'complete';
    if (item.record.status === 'Skipped') return 'skip';
    if (isCompletedStatus(item.record.status)) return 'complete';
    return 'complete';
  });
  const [notes, setNotes] = useState(() => item?.record.notes || '');

  if (!item) return null;

  const doneLabel =
    item.record.activity_type === 'medicine' ? 'Taken' : item.actionButtonLabel;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-modal-title"
    >
      <div className="w-full max-w-lg rounded-3xl bg-white p-5 sm:p-6 shadow-2xl border border-slate-200 max-h-[90dvh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-bold uppercase tracking-wide text-teal-700">
              {formatShortDate(item.record.scheduled_date)} • Scheduled: {item.displayScheduledTime}
            </p>
            <h2 id="edit-modal-title" className="mt-1 text-2xl font-bold text-slate-900">
              {item.record.activity_name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl p-2 text-slate-500 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="mt-5 space-y-3">
          <p className="text-base font-bold text-slate-800">Choose status:</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => setMode('complete')}
              className={`min-h-[52px] rounded-2xl border-2 px-3 py-2 text-base font-bold transition-colors ${
                mode === 'complete'
                  ? 'border-green-700 bg-green-50 text-green-900'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              ✓ {doneLabel}
            </button>
            <button
              type="button"
              onClick={() => setMode('skip')}
              className={`min-h-[52px] rounded-2xl border-2 px-3 py-2 text-base font-bold transition-colors ${
                mode === 'skip'
                  ? 'border-slate-800 bg-slate-100 text-slate-900'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Skipped
            </button>
            <button
              type="button"
              onClick={() => setMode('reset')}
              className={`min-h-[52px] rounded-2xl border-2 px-3 py-2 text-base font-bold transition-colors ${
                mode === 'reset'
                  ? 'border-orange-600 bg-orange-50 text-orange-900'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Undo / Not Yet
            </button>
          </div>
        </div>

        {mode === 'complete' && (
          <label className="mt-5 block text-base font-bold text-slate-800">
            Actual time completed
            <input
              type="time"
              value={timeHHMM}
              onChange={(e) => setTimeHHMM(e.target.value)}
              className="mt-2 w-full rounded-2xl border-2 border-slate-300 px-4 py-3 text-xl font-bold text-slate-900 focus:border-teal-700"
            />
          </label>
        )}

        <label className="mt-5 block text-base font-bold text-slate-800">
          Notes (optional)
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Add any helpful note..."
            className="mt-2 w-full rounded-2xl border-2 border-slate-300 px-4 py-3 text-base text-slate-900 focus:border-teal-700"
          />
        </label>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="min-h-[56px] rounded-2xl border-2 border-slate-300 bg-white px-4 py-3 text-lg font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() =>
              onSave({
                status:
                  mode === 'skip'
                    ? 'Skipped'
                    : mode === 'reset'
                    ? 'Upcoming'
                    : item.record.activity_type === 'medicine'
                    ? 'Taken'
                    : 'Completed',
                timeHHMM,
                notes,
                clearEntry: mode === 'reset',
              })
            }
            disabled={isSubmitting || (mode === 'complete' && !/^\d{2}:\d{2}$/.test(timeHHMM))}
            className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl bg-teal-700 px-4 py-3 text-lg font-bold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            <Check className="h-5 w-5" />
            <span>{isSubmitting ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
