import type { ComputedActivityItem } from '../types/tracker';
import { getLocalDateString } from '../lib/trackingLogic';

const SENT_NOTIFICATIONS_KEY = 'med_tracker_sent_notifications_v1';

export interface NotificationCapabilities {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  serviceWorkerReady: boolean;
  pushSupported: boolean;
}

function getSentNotificationKeys(): Set<string> {
  try {
    const raw = localStorage.getItem(SENT_NOTIFICATIONS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as string[];
    return new Set(parsed);
  } catch {
    return new Set();
  }
}

function markNotificationSent(key: string): void {
  try {
    const existing = Array.from(getSentNotificationKeys());
    existing.push(key);
    // Keep only the last 250 keys to prevent unbounded growth
    const trimmed = existing.slice(-250);
    localStorage.setItem(SENT_NOTIFICATIONS_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota issues
  }
}

const BASE_URL = import.meta.env.BASE_URL || '/';

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  try {
    return await navigator.serviceWorker.register(`${BASE_URL}sw.js`);
  } catch {
    return null;
  }
}

export async function getNotificationCapabilities(): Promise<NotificationCapabilities> {
  const supported = typeof window !== 'undefined' && 'Notification' in window;
  const permission: NotificationPermission | 'unsupported' = supported
    ? Notification.permission
    : 'unsupported';

  let serviceWorkerReady = false;
  let pushSupported = false;

  if ('serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      serviceWorkerReady = Boolean(reg);
      pushSupported = Boolean(reg && 'pushManager' in reg);
    } catch {
      serviceWorkerReady = false;
    }
  }

  return {
    supported,
    permission,
    serviceWorkerReady,
    pushSupported,
  };
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  return await Notification.requestPermission();
}

export function buildReminderMessage(item: ComputedActivityItem): { title: string; body: string } {
  const timeLabel = item.displayScheduledTime;
  if (item.record.activity_type === 'meal') {
    return {
      title: `${timeLabel} – ${item.record.activity_name} time.`,
      body: `Please have your ${item.record.activity_name.toLowerCase()} and tap "${item.actionButtonLabel}" when done.`,
    };
  }
  return {
    title: `${timeLabel} – Time for ${item.record.activity_name}.`,
    body: item.isAfterMeal
      ? 'Your meal is complete. Tap "Taken" after taking your medicine.'
      : 'Please take your scheduled medicine and tap "Taken" in the app.',
  };
}

export async function showBrowserNotification(
  title: string,
  body: string,
  tag: string
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg?.active) {
        reg.active.postMessage({
          type: 'SHOW_REMINDER',
          payload: { title, body, tag },
        });
        return true;
      }
      if (reg) {
        await reg.showNotification(title, {
          body,
          tag,
          icon: `${BASE_URL}icon.svg`,
          badge: `${BASE_URL}icon.svg`,
          requireInteraction: true,
        });
        return true;
      }
    }

    new Notification(title, {
      body,
      tag,
      icon: `${BASE_URL}icon.svg`,
    });
    return true;
  } catch {
    return false;
  }
}

export async function checkAndTriggerDueNotifications(
  items: ComputedActivityItem[],
  notificationsEnabled: boolean,
  now: Date
): Promise<void> {
  if (!notificationsEnabled) return;
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const todayStr = getLocalDateString(now);
  const sentKeys = getSentNotificationKeys();

  for (const item of items) {
    if (item.record.scheduled_date !== todayStr) continue;
    if (item.computedStatus !== 'Due') continue;
    if (!item.effectiveScheduledAt) continue;

    // Only notify if scheduled time has arrived and is within the last 15 minutes
    // (or just became due after a meal) so opening the app late at night doesn't spam morning alerts.
    const elapsedMs = now.getTime() - item.effectiveScheduledAt.getTime();
    if (elapsedMs < 0 || elapsedMs > 15 * 60 * 1000) continue;

    const dedupeKey = `${item.record.id}__${todayStr}`;
    if (sentKeys.has(dedupeKey)) continue;

    const { title, body } = buildReminderMessage(item);
    const sent = await showBrowserNotification(title, body, dedupeKey);
    if (sent) {
      markNotificationSent(dedupeKey);
    }
  }
}
