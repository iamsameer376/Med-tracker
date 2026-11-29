import { CheckCircle2, Clock, AlertCircle, SkipForward, CalendarClock } from 'lucide-react';
import type { TrackingStatus } from '../types/tracker';

interface StatusBadgeProps {
  status: TrackingStatus;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  switch (status) {
    case 'Taken':
    case 'Completed':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-green-100 px-3.5 py-1.5 text-base font-bold text-green-800 border border-green-300">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-green-700" aria-hidden="true" />
          <span>{status}</span>
        </span>
      );
    case 'Taken Late':
    case 'Completed Late':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-3.5 py-1.5 text-base font-bold text-orange-900 border border-orange-300">
          <Clock className="h-5 w-5 shrink-0 text-orange-700" aria-hidden="true" />
          <span>{status}</span>
        </span>
      );
    case 'Due':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-500 px-3.5 py-1.5 text-base font-bold text-white">
          <Clock className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>Take Now</span>
        </span>
      );
    case 'Missed':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3.5 py-1.5 text-base font-bold text-red-800 border border-red-300">
          <AlertCircle className="h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
          <span>Missed</span>
        </span>
      );
    case 'Skipped':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-200 px-3.5 py-1.5 text-base font-bold text-slate-700 border border-slate-300">
          <SkipForward className="h-5 w-5 shrink-0 text-slate-600" aria-hidden="true" />
          <span>Skipped</span>
        </span>
      );
    case 'Upcoming':
    default:
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3.5 py-1.5 text-base font-bold text-teal-800 border border-teal-200">
          <CalendarClock className="h-5 w-5 shrink-0 text-teal-700" aria-hidden="true" />
          <span>Upcoming</span>
        </span>
      );
  }
}
