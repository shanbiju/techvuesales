import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WORKING_HOURS,
  computeNextReminderUtc,
  deriveDisplayStatus,
  isWorkingTimeIst,
  istDateTimeToUtc,
  nextWorkingOpeningIst,
  toIstParts,
} from '@/utils/workingHours';
import type { HolidayRule } from '@/types/domain';

describe('Working Hours & 90-Minute Reminder Engine (Asia/Kolkata)', () => {
  it('allows weekday 09:30 to 18:30 inclusive, rejects before/after', () => {
    // 2026-12-07 is Monday
    expect(isWorkingTimeIst(istDateTimeToUtc('2026-12-07', '09:29:00'))).toBe(false);
    expect(isWorkingTimeIst(istDateTimeToUtc('2026-12-07', '09:30:00'))).toBe(true);
    expect(isWorkingTimeIst(istDateTimeToUtc('2026-12-07', '18:30:00'))).toBe(true);
    expect(isWorkingTimeIst(istDateTimeToUtc('2026-12-07', '18:31:00'))).toBe(false);
  });

  it('allows Saturday 09:30 to 17:00 inclusive and closes Sunday', () => {
    // 2026-12-12 is Saturday, 2026-12-13 is Sunday
    expect(isWorkingTimeIst(istDateTimeToUtc('2026-12-12', '17:00:00'))).toBe(true);
    expect(isWorkingTimeIst(istDateTimeToUtc('2026-12-12', '17:01:00'))).toBe(false);
    expect(isWorkingTimeIst(istDateTimeToUtc('2026-12-13', '11:00:00'))).toBe(false);
  });

  it('produces exact weekday 90-min reminder sequence and carries forward at 18:30', () => {
    const t1 = istDateTimeToUtc('2026-12-07', '09:30:00');
    const slots: string[] = [];
    let cur = t1;
    for (let i = 0; i < 7; i++) {
      const p = toIstParts(cur);
      slots.push(`${p.dateKey} ${String(p.hours).padStart(2, '0')}:${String(p.minutes).padStart(2, '0')}`);
      cur = computeNextReminderUtc(cur, 90);
    }
    expect(slots).toEqual([
      '2026-12-07 09:30',
      '2026-12-07 11:00',
      '2026-12-07 12:30',
      '2026-12-07 14:00',
      '2026-12-07 15:30',
      '2026-12-07 17:00',
      '2026-12-07 18:30',
    ]);
    // Next slot after 18:30 carries forward to Tuesday 09:30
    const nextDay = toIstParts(cur);
    expect(`${nextDay.dateKey} ${String(nextDay.hours).padStart(2, '0')}:${String(nextDay.minutes).padStart(2, '0')}`).toBe('2026-12-08 09:30');
  });

  it('carries forward Saturday 17:00 over closed Sunday to Monday 09:30, skipping Monday holiday', () => {
    const satClosing = istDateTimeToUtc('2026-12-12', '17:00:00');
    const monNormal = toIstParts(computeNextReminderUtc(satClosing, 90));
    expect(monNormal.dateKey).toBe('2026-12-14');
    expect(monNormal.hours).toBe(9);
    expect(monNormal.minutes).toBe(30);

    const holidays: HolidayRule[] = [
      { id: 'h1', holiday_date: '2026-12-14', name: 'Company Holiday', is_exceptional_working_day: false, open_time: null, close_time: null },
    ];
    const tueAfterHoliday = toIstParts(computeNextReminderUtc(satClosing, 90, DEFAULT_WORKING_HOURS, holidays));
    expect(tueAfterHoliday.dateKey).toBe('2026-12-15');
    expect(tueAfterHoliday.hours).toBe(9);
    expect(tueAfterHoliday.minutes).toBe(30);
  });

  it('carries forward 16:30 weekday task: 16:30 -> 18:00 -> next day 09:30', () => {
    const start = istDateTimeToUtc('2026-12-07', '16:30:00');
    const second = computeNextReminderUtc(start, 90);
    const secondIst = toIstParts(second);
    expect(`${secondIst.dateKey} ${String(secondIst.hours).padStart(2, '0')}:${String(secondIst.minutes).padStart(2, '0')}`).toBe('2026-12-07 18:00');

    const third = computeNextReminderUtc(second, 90);
    const thirdIst = toIstParts(third);
    expect(`${thirdIst.dateKey} ${String(thirdIst.hours).padStart(2, '0')}:${String(thirdIst.minutes).padStart(2, '0')}`).toBe('2026-12-08 09:30');
  });

  it('never marks future scheduled tasks as overdue', () => {
    const now = new Date('2026-12-07T06:00:00Z');
    const future = '2026-12-07T09:00:00Z';
    expect(deriveDisplayStatus('scheduled', future, now)).toBe('scheduled');
    const past = '2026-12-07T04:00:00Z';
    expect(deriveDisplayStatus('scheduled', past, now)).toBe('overdue');
    expect(deriveDisplayStatus('completed', past, now)).toBe('completed');
    expect(deriveDisplayStatus('cancelled', past, now)).toBe('cancelled');
  });

  it('clamps pre-opening schedule to opening time', () => {
    const early = istDateTimeToUtc('2026-12-07', '07:00:00');
    const clamped = toIstParts(nextWorkingOpeningIst(early));
    expect(clamped.hours).toBe(9);
    expect(clamped.minutes).toBe(30);
  });
});
