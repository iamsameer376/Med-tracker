import { Sunrise, Sun, Moon } from 'lucide-react';
import type { ComputedActivityItem } from '../types/tracker';
import { formatLongDate } from '../lib/trackingLogic';
import { ActivityRowCard } from './ActivityRowCard';

interface ScheduleViewProps {
  now: Date;
  todayItems: ComputedActivityItem[];
  isSubmitting: boolean;
  onComplete: (item: ComputedActivityItem) => void;
  onRequestSkip: (item: ComputedActivityItem) => void;
  onRequestEdit: (item: ComputedActivityItem) => void;
}

export function ScheduleView({
  now,
  todayItems,
  isSubmitting,
  onComplete,
  onRequestSkip,
  onRequestEdit,
}: ScheduleViewProps) {
  const morning = todayItems.filter((i) => i.section === 'morning');
  const afternoon = todayItems.filter((i) => i.section === 'afternoon');
  const night = todayItems.filter((i) => i.section === 'night');

  const sections = [
    {
      title: 'Morning Schedule',
      subtitle: '7:00 AM – After breakfast',
      icon: Sunrise,
      iconClass: 'bg-amber-100 text-amber-800',
      items: morning,
    },
    {
      title: 'Afternoon Schedule',
      subtitle: '1:30 PM – 1:35 PM',
      icon: Sun,
      iconClass: 'bg-orange-100 text-orange-800',
      items: afternoon,
    },
    {
      title: 'Night Schedule',
      subtitle: '8:00 PM – After dinner',
      icon: Moon,
      iconClass: 'bg-indigo-100 text-indigo-800',
      items: night,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-white p-5 sm:p-6 border-2 border-slate-200">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
          Today&apos;s Schedule
        </h1>
        <p className="mt-1 text-lg text-slate-600">{formatLongDate(now)}</p>
      </div>

      {sections.map((section) => {
        const Icon = section.icon;
        return (
          <section key={section.title} className="space-y-3">
            <div className="flex items-center gap-3 px-1">
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-2xl ${section.iconClass}`}
              >
                <Icon className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                  {section.title}
                </h2>
                <p className="text-sm font-semibold text-slate-600">{section.subtitle}</p>
              </div>
            </div>

            <div className="space-y-3.5">
              {section.items.map((item) => (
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
        );
      })}
    </div>
  );
}
