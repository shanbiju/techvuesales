/**
 * Centralized Asia/Kolkata Working Hours, Holidays, 90-minute Reminder Cycle,
 * and Automatic Carry-Forward calculation module.
 *
 * All stored timestamps are UTC ISO strings / Date objects.
 * All business-hour evaluations happen in Asia/Kolkata (+05:30).
 */

import type { HolidayRule, WorkingHourRule } from '@/types/domain';

export const COMPANY_TIMEZONE = 'Asia/Kolkata';
export const IST_OFFSET_MINUTES = 330; // +05:30 (India has no DST)

export const DEFAULT_WORKING_HOURS: WorkingHourRule[] = [
  { day_of_week: 0, is_working_day: false, open_time: '09:30:00', close_time: '18:30:00', lunch_start: null, lunch_end: null }, // Sunday
  { day_of_week: 1, is_working_day: true, open_time: '09:30:00', close_time: '18:30:00', lunch_start: null, lunch_end: null },  // Monday
  { day_of_week: 2, is_working_day: true, open_time: '09:30:00', close_time: '18:30:00', lunch_start: null, lunch_end: null },  // Tuesday
  { day_of_week: 3, is_working_day: true, open_time: '09:30:00', close_time: '18:30:00', lunch_start: null, lunch_end: null },  // Wednesday
  { day_of_week: 4, is_working_day: true, open_time: '09:30:00', close_time: '18:30:00', lunch_start: null, lunch_end: null },  // Thursday
  { day_of_week: 5, is_working_day: true, open_time: '09:30:00', close_time: '18:30:00', lunch_start: null, lunch_end: null },  // Friday
  { day_of_week: 6, is_working_day: true, open_time: '09:30:00', close_time: '17:00:00', lunch_start: null, lunch_end: null },  // Saturday
];

export interface IstParts {
  year: number;
  month: number; // 1-12
  day: number;   // 1-31
  dayOfWeek: number; // 0=Sun..6=Sat
  hours: number;
  minutes: number;
  seconds: number;
  dateKey: string; // YYYY-MM-DD
  minutesSinceMidnight: number;
}

export function toIstParts(utcDate: Date): IstParts {
  const shifted = new Date(utcDate.getTime() + IST_OFFSET_MINUTES * 60_000);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const hours = shifted.getUTCHours();
  const minutes = shifted.getUTCMinutes();
  const seconds = shifted.getUTCSeconds();
  const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return {
    year,
    month,
    day,
    dayOfWeek: shifted.getUTCDay(),
    hours,
    minutes,
    seconds,
    dateKey,
    minutesSinceMidnight: hours * 60 + minutes,
  };
}

export function istDateTimeToUtc(dateKey: string, timeStr: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  const [hh, mm, ss = 0] = timeStr.split(':').map(Number);
  const utcMs = Date.UTC(y, m - 1, d, hh, mm, ss) - IST_OFFSET_MINUTES * 60_000;
  return new Date(utcMs);
}

function parseTimeToMinutes(timeStr: string): number {
  const [hh, mm] = timeStr.split(':').map(Number);
  return hh * 60 + mm;
}

export function getDayScheduleIst(
  dateKey: string,
  dayOfWeek: number,
  workingHours: WorkingHourRule[] = DEFAULT_WORKING_HOURS,
  holidays: HolidayRule[] = [],
): { isWorking: boolean; openMinutes: number; closeMinutes: number; openTime: string; closeTime: string; lunchStartMin: number | null; lunchEndMin: number | null } {
  const holiday = holidays.find((h) => h.holiday_date === dateKey);
  if (holiday) {
    if (!holiday.is_exceptional_working_day) {
      return { isWorking: false, openMinutes: 0, closeMinutes: 0, openTime: '09:30:00', closeTime: '18:30:00', lunchStartMin: null, lunchEndMin: null };
    }
    const openTime = holiday.open_time ?? '09:30:00';
    const closeTime = holiday.close_time ?? '18:30:00';
    return {
      isWorking: true,
      openMinutes: parseTimeToMinutes(openTime),
      closeMinutes: parseTimeToMinutes(closeTime),
      openTime,
      closeTime,
      lunchStartMin: null,
      lunchEndMin: null,
    };
  }

  const rule = workingHours.find((w) => w.day_of_week === dayOfWeek);
  if (!rule || !rule.is_working_day) {
    return { isWorking: false, openMinutes: 0, closeMinutes: 0, openTime: '09:30:00', closeTime: '18:30:00', lunchStartMin: null, lunchEndMin: null };
  }

  return {
    isWorking: true,
    openMinutes: parseTimeToMinutes(rule.open_time),
    closeMinutes: parseTimeToMinutes(rule.close_time),
    openTime: rule.open_time,
    closeTime: rule.close_time,
    lunchStartMin: rule.lunch_start ? parseTimeToMinutes(rule.lunch_start) : null,
    lunchEndMin: rule.lunch_end ? parseTimeToMinutes(rule.lunch_end) : null,
  };
}

/**
 * Checks whether a given UTC timestamp falls inside company working hours in Asia/Kolkata.
 * Closing time exact boundary (e.g. 18:30 or 17:00 Sat) is inclusive by specification.
 */
export function isWorkingTimeIst(
  utcDate: Date,
  workingHours: WorkingHourRule[] = DEFAULT_WORKING_HOURS,
  holidays: HolidayRule[] = [],
): boolean {
  const ist = toIstParts(utcDate);
  const sched = getDayScheduleIst(ist.dateKey, ist.dayOfWeek, workingHours, holidays);
  if (!sched.isWorking) return false;
  if (ist.minutesSinceMidnight < sched.openMinutes || ist.minutesSinceMidnight > sched.closeMinutes) {
    return false;
  }
  if (sched.lunchStartMin !== null && sched.lunchEndMin !== null) {
    if (ist.minutesSinceMidnight > sched.lunchStartMin && ist.minutesSinceMidnight < sched.lunchEndMin) {
      return false;
    }
  }
  return true;
}

/**
 * Given a candidate UTC timestamp, returns either the timestamp itself (if within working hours)
 * or the next valid working day opening time in Asia/Kolkata (converted to UTC).
 */
export function nextWorkingOpeningIst(
  afterUtc: Date,
  workingHours: WorkingHourRule[] = DEFAULT_WORKING_HOURS,
  holidays: HolidayRule[] = [],
): Date {
  const baseIst = toIstParts(afterUtc);
  for (let offsetDays = 0; offsetDays <= 30; offsetDays++) {
    const probeUtc = new Date(Date.UTC(baseIst.year, baseIst.month - 1, baseIst.day + offsetDays, 0, 0, 0));
    const y = probeUtc.getUTCFullYear();
    const m = probeUtc.getUTCMonth() + 1;
    const d = probeUtc.getUTCDate();
    const dow = probeUtc.getUTCDay();
    const dateKey = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

    const sched = getDayScheduleIst(dateKey, dow, workingHours, holidays);
    if (!sched.isWorking) continue;

    if (offsetDays === 0) {
      if (baseIst.minutesSinceMidnight <= sched.openMinutes) {
        return istDateTimeToUtc(dateKey, sched.openTime);
      }
      if (baseIst.minutesSinceMidnight <= sched.closeMinutes) {
        if (sched.lunchStartMin !== null && sched.lunchEndMin !== null &&
          baseIst.minutesSinceMidnight > sched.lunchStartMin && baseIst.minutesSinceMidnight < sched.lunchEndMin) {
          const lh = String(Math.floor(sched.lunchEndMin / 60)).padStart(2, '0');
          const lm = String(sched.lunchEndMin % 60).padStart(2, '0');
          return istDateTimeToUtc(dateKey, `${lh}:${lm}:00`);
        }
        return afterUtc;
      }
    } else {
      return istDateTimeToUtc(dateKey, sched.openTime);
    }
  }
  return new Date(afterUtc.getTime() + 24 * 60 * 60_000);
}

/**
 * Computes the next reminder UTC timestamp after firing at `firedAtUtc`,
 * adding `intervalMinutes` (default 90) and carrying forward to the next working opening
 * if outside working hours.
 */
export function computeNextReminderUtc(
  firedAtUtc: Date,
  intervalMinutes = 90,
  workingHours: WorkingHourRule[] = DEFAULT_WORKING_HOURS,
  holidays: HolidayRule[] = [],
): Date {
  const candidate = new Date(firedAtUtc.getTime() + intervalMinutes * 60_000);
  return nextWorkingOpeningIst(candidate, workingHours, holidays);
}

/**
 * Formats a UTC ISO timestamp in Asia/Kolkata for display.
 */
export function formatIstDateTime(utcIso: string, timeFormat: '12h' | '24h' = '12h'): string {
  const d = new Date(utcIso);
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: COMPANY_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: timeFormat === '12h',
  }).format(d);
}

export function formatIstTime(utcIso: string, timeFormat: '12h' | '24h' = '12h'): string {
  const d = new Date(utcIso);
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: COMPANY_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: timeFormat === '12h',
  }).format(d);
}

export function formatIstDateKey(utcIso: string): string {
  return toIstParts(new Date(utcIso)).dateKey;
}

/**
 * Derives display status from underlying assignment status and current time.
 * Future scheduled tasks are never marked overdue.
 */
export function deriveDisplayStatus(
  status: 'scheduled' | 'pending' | 'overdue' | 'completed' | 'cancelled',
  dueAtIso: string,
  now: Date = new Date(),
): 'scheduled' | 'pending' | 'overdue' | 'completed' | 'cancelled' {
  if (status === 'completed' || status === 'cancelled') return status;
  const dueMs = new Date(dueAtIso).getTime();
  if (dueMs < now.getTime() - 60_000) return 'overdue';
  if (dueMs <= now.getTime()) return 'pending';
  return 'scheduled';
}
