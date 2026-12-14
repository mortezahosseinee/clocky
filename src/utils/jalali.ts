/**
 * Jalali (Solar Hijri) Date Conversion & Formatting utilities.
 * Robust, lightweight, and zero external dependencies.
 */

import {
  DEFAULT_RECORD_TIMEZONE,
  getActiveTimezone,
  getZonedGregorianParts,
  zonedWallClockToEpochMs,
  resolveTimeZoneInput
} from './timezone';

// Persian Month Names
export const PERSIAN_MONTHS = [
  'فروردین', 'اردیبهشت', 'خرداد',
  'تیر', 'مرداد', 'شهریور',
  'مهر', 'آبان', 'آذر',
  'دی', 'بهمن', 'اسفند'
];

export const ENGLISH_MONTH_EQUIVALENTS = [
  'Farvardin', 'Ordibehesht', 'Khordad',
  'Tir', 'Mordad', 'Shahrivar',
  'Mehr', 'Aban', 'Azar',
  'Dey', 'Bahman', 'Esfand'
];

export const PERSIAN_WEEKDAYS = [
  'شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه'
];

/**
 * Converts Gregorian date to Jalali (Solar Hijri) date
 */
export function gregorianToJalali(gy: number, gm: number, gd: number): [number, number, number] {
  const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  let jy = (gy <= 1600) ? 0 : 979;
  gy -= (gy <= 1600) ? 621 : 1600;
  const gy2 = (gm > 2) ? (gy + 1) : gy;
  let days = (365 * gy) + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) - 80 + gd + g_d_m[gm - 1];
  jy += 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  jy += Math.floor((days - 1) / 365);
  if (days > 0) days = (days - 1) % 365;
  const jm = (days < 186) ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + ((days < 186) ? (days % 31) : ((days - 186) % 30));
  return [jy, jm, jd];
}

/**
 * Converts Jalali date to Gregorian date
 */
export function jalaliToGregorian(jy: number, jm: number, jd: number): [number, number, number] {
  let gy = (jy <= 979) ? 621 : 1600;
  jy -= (jy <= 979) ? 0 : 979;
  let days = (365 * jy) + (Math.floor(jy / 33) * 8) + Math.floor(((jy % 33) + 3) / 4) +
    78 + jd + ((jm < 7) ? (jm - 1) * 31 : ((jm - 7) * 30) + 186);
  gy += 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * Math.floor(--days / 36524);
    days %= 36524;
    if (days >= 365) days++;
  }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  gy += Math.floor((days - 1) / 365);
  if (days > 0) days = (days - 1) % 365;
  let gd = days + 1;
  const sal_a = [0, 31, ((gy % 4 === 0 && gy % 100 !== 0) || (gy % 400 === 0)) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 0;
  for (gm = 0; gm < 13; gm++) {
    const v = sal_a[gm];
    if (gd <= v) break;
    gd -= v;
  }
  return [gy, gm, gd];
}

/**
 * Formats a Date instance (or current time in the active user timezone) as Jalali string: "1405/09/22"
 */
export function getTodayJalali(tz?: string): string {
  const parts = getZonedGregorianParts(Date.now(), tz);
  const [jy, jm, jd] = gregorianToJalali(parts.year, parts.month, parts.day);
  return `${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`;
}

export function getCurrentJalaliParts(tz?: string): { year: number; month: number; day: number; monthName: string } {
  const parts = getZonedGregorianParts(Date.now(), tz);
  const [jy, jm, jd] = gregorianToJalali(parts.year, parts.month, parts.day);
  return {
    year: jy,
    month: jm,
    day: jd,
    monthName: PERSIAN_MONTHS[jm - 1]
  };
}

export function getCurrentTimeHHMM(tz?: string): string {
  const parts = getZonedGregorianParts(Date.now(), tz);
  return `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
}

export function getCurrentTimeHHMMSS(tz?: string): string {
  const parts = getZonedGregorianParts(Date.now(), tz);
  return `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}:${String(parts.second).padStart(2, '0')}`;
}

export function formatJalaliDisplay(jalaliDateStr: string, isPersian = true): string {
  if (!jalaliDateStr) return '';
  const parts = jalaliDateStr.split('/').map(p => parseInt(p, 10));
  if (parts.length !== 3) return jalaliDateStr;
  const [y, m, d] = parts;
  if (isPersian) {
    const monthName = PERSIAN_MONTHS[m - 1] || '';
    return toPersianDigits(`${d} ${monthName} ${y}`);
  } else {
    const monthName = ENGLISH_MONTH_EQUIVALENTS[m - 1] || '';
    return `${d} ${monthName} ${y}`;
  }
}

/**
 * Calculate minutes between two Jalali date-times with minute precision (timezone & DST aware)
 */
export function calculateFullDurationMinutes(
  startDate: string,
  startTime: string,
  endDate: string,
  endTime: string,
  tz?: string
): number {
  if (!startDate || !startTime || !endDate || !endTime) return 0;

  const [sy, sm, sd] = startDate.split('/').map(Number);
  const [ey, em, ed] = endDate.split('/').map(Number);
  const [sh, smin] = startTime.split(':').map(Number);
  const [eh, emin] = endTime.split(':').map(Number);

  const [gStartYear, gStartMonth, gStartDay] = jalaliToGregorian(sy, sm, sd);
  const [gEndYear, gEndMonth, gEndDay] = jalaliToGregorian(ey, em, ed);

  const startMs = zonedWallClockToEpochMs(gStartYear, gStartMonth, gStartDay, sh || 0, smin || 0, 0, tz);
  const endMs = zonedWallClockToEpochMs(gEndYear, gEndMonth, gEndDay, eh || 0, emin || 0, 0, tz);

  const diffMinutes = Math.floor((endMs - startMs) / (1000 * 60));
  return diffMinutes > 0 ? diffMinutes : 0;
}

/**
 * Calculate minutes between two times in HH:mm format (same day legacy helper)
 */
export function calculateDurationMinutes(startTime: string, endTime: string): number {
  if (!startTime || !endTime) return 0;
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  const startTotal = sh * 60 + sm;
  const endTotal = eh * 60 + em;
  const diff = endTotal - startTotal;
  return diff > 0 ? diff : 0;
}

/**
 * Format minutes into readable Persian/English string, e.g. "۲ ساعت و ۱۵ دقیقه" or "2h 15m"
 */
export function formatMinutes(minutes: number, isPersian = true): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (isPersian) {
    if (h === 0) return `\u200F${toPersianDigits(m)} دقیقه`;
    if (m === 0) return `\u200F${toPersianDigits(h)} ساعت`;
    return `\u200F${toPersianDigits(h)} ساعت و ${toPersianDigits(m)} دقیقه`;
  } else {
    if (h === 0) return `${m}m`;
    if (m === 0) return `${h}h`;
    return `${h}h ${m}m`;
  }
}

/**
 * Get days in a specific Jalali month
 */
export function getDaysInJalaliMonth(year: number, month: number): number {
  if (month <= 6) return 31;
  if (month <= 11) return 30;
  // Esfand check for leap year
  const isLeap = isJalaliLeapYear(year);
  return isLeap ? 30 : 29;
}

export function isJalaliLeapYear(jy: number): boolean {
  const breaks = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
  let jp = breaks[0];
  let jm = 0;
  let jump = 0;
  let leap = -14;
  if (jy < jp || jy >= breaks[breaks.length - 1]) return false;
  for (let i = 1; i < breaks.length; i++) {
    jm = breaks[i];
    jump = jm - jp;
    if (jy < jm) break;
    leap += Math.floor(jump / 33) * 8 + Math.floor((jump % 33) / 4);
    jp = jm;
  }
  let n = jy - jp;
  leap += Math.floor(n / 33) * 8 + Math.floor(((n % 33) + 3) / 4);
  if ((jump % 33) === 4 && jump - n === 4) leap++;
  const r = (leap + 33) % 33;
  return r === 1 || r === 5 || r === 9 || r === 13 || r === 17 || r === 22 || r === 26 || r === 30;
}

/**
 * Quick date ranges generator
 */
export function getPredefinedDateRanges(currentJalali: { year: number; month: number }) {
  const { year, month } = currentJalali;
  
  // Current Month
  const currentMonthDays = getDaysInJalaliMonth(year, month);
  const currentMonth = {
    key: 'current_month',
    titleFa: `گزارش ${PERSIAN_MONTHS[month - 1]} ماه`,
    titleEn: `${ENGLISH_MONTH_EQUIVALENTS[month - 1]} Report`,
    startDate: `${year}/${String(month).padStart(2, '0')}/01`,
    endDate: `${year}/${String(month).padStart(2, '0')}/${String(currentMonthDays).padStart(2, '0')}`,
  };

  // Specific Named Months of Current Year for easy shortcuts
  const monthShortcuts = PERSIAN_MONTHS.map((name, idx) => {
    const m = idx + 1;
    const days = getDaysInJalaliMonth(year, m);
    return {
      key: `month_${m}`,
      titleFa: `گزارش ${name} ماه`,
      titleEn: `${ENGLISH_MONTH_EQUIVALENTS[idx]} Report`,
      startDate: `${year}/${String(m).padStart(2, '0')}/01`,
      endDate: `${year}/${String(m).padStart(2, '0')}/${String(days).padStart(2, '0')}`,
    };
  });

  // Current Year
  const currentYear = {
    key: 'current_year',
    titleFa: `گزارش سال جاری (${year})`,
    titleEn: `Current Year (${year})`,
    startDate: `${year}/01/01`,
    endDate: `${year}/12/${getDaysInJalaliMonth(year, 12)}`,
  };

  // Quarter 1: Farvardin to Khordad
  const q1 = {
    key: 'quarter_1',
    titleFa: 'گزارش ۳ ماهه اول',
    titleEn: '1st Quarter Report',
    startDate: `${year}/01/01`,
    endDate: `${year}/03/31`,
  };

  // Quarter 2: Tir to Shahrivar
  const q2 = {
    key: 'quarter_2',
    titleFa: 'گزارش ۳ ماهه دوم',
    titleEn: '2nd Quarter Report',
    startDate: `${year}/04/01`,
    endDate: `${year}/06/31`,
  };

  // Quarter 3: Mehr to Azar
  const q3 = {
    key: 'quarter_3',
    titleFa: 'گزارش ۳ ماهه سوم',
    titleEn: '3rd Quarter Report',
    startDate: `${year}/07/01`,
    endDate: `${year}/09/30`,
  };

  // Quarter 4: Dey to Esfand
  const q4 = {
    key: 'quarter_4',
    titleFa: 'گزارش ۳ ماهه چهارم',
    titleEn: '4th Quarter Report',
    startDate: `${year}/10/01`,
    endDate: `${year}/12/${getDaysInJalaliMonth(year, 12)}`,
  };

  return {
    currentMonth,
    monthShortcuts,
    currentYear,
    quarters: [q1, q2, q3, q4]
  };
}

/**
 * Converts English digits (0-9) to Persian digits (۰-۹)
 */
export function toPersianDigits(value: string | number | undefined | null): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[0-9]/g, c => '۰۱۲۳۴۵۶۷۸۹'[parseInt(c, 10)]);
}

/**
 * Calculates end date and end time based on elapsed minutes from start time,
 * guaranteeing timezone-independent precision across different devices and systems.
 */
export function addMinutesToTime(
  startDateJalali: string,
  startTime: string,
  minutesToAdd: number
): { endDateJalali: string; endTime: string } {
  if (!startTime) return { endDateJalali: startDateJalali || getTodayJalali(), endTime: '00:00' };
  const safeDate = startDateJalali && startDateJalali.includes('/') ? startDateJalali : getTodayJalali();
  const [sy, sm, sd] = safeDate.split('/').map(Number);
  const [sh, smin] = startTime.split(':').map(Number);
  const [gy, gm, gd] = jalaliToGregorian(sy || 1405, sm || 7, sd || 1);
  const dt = new Date(Date.UTC(gy, gm - 1, gd, sh || 0, smin || 0));
  dt.setUTCMinutes(dt.getUTCMinutes() + Math.max(0, minutesToAdd));
  
  const endHours = String(dt.getUTCHours()).padStart(2, '0');
  const endMinutes = String(dt.getUTCMinutes()).padStart(2, '0');
  const [endJy, endJm, endJd] = gregorianToJalali(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  const endDateJalali = `${endJy}/${String(endJm).padStart(2, '0')}/${String(endJd).padStart(2, '0')}`;
  
  return {
    endDateJalali,
    endTime: `${endHours}:${endMinutes}`
  };
}

/**
 * Returns the Persian day of the week for a given Jalali date string (YYYY/MM/DD).
 * e.g., '1405/07/16' -> 'چهارشنبه'
 */
export function getJalaliWeekday(dateStr: string | undefined | null): string {
  if (!dateStr) return '';
  const parts = String(dateStr).split('/').map(Number);
  if (parts.length < 3 || isNaN(parts[0]) || isNaN(parts[1]) || isNaN(parts[2])) return '';
  const [gy, gm, gd] = jalaliToGregorian(parts[0], parts[1], parts[2]);
  const dt = new Date(gy, gm - 1, gd);
  const dayIndex = dt.getDay(); // 0 is Sunday, 6 is Saturday
  // Persian mapping:
  // 6: شنبه, 0: یکشنبه, 1: دوشنبه, 2: سه‌شنبه, 3: چهارشنبه, 4: پنج‌شنبه, 5: جمعه
  const map: Record<number, string> = {
    6: 'شنبه',
    0: 'یکشنبه',
    1: 'دوشنبه',
    2: 'سه‌شنبه',
    3: 'چهارشنبه',
    4: 'پنج‌شنبه',
    5: 'جمعه'
  };
  return map[dayIndex] || '';
}

/**
 * Formats a Jalali date with its weekday prefix and Persian digits.
 * e.g., '1405/07/16' -> 'چهارشنبه ۱۴۰۵/۰۷/۱۶'
 */
export function formatDateWithWeekday(dateStr: string | undefined | null): string {
  if (!dateStr) return '';
  const weekday = getJalaliWeekday(dateStr);
  const persianDate = toPersianDigits(dateStr);
  return weekday ? `${weekday} ${persianDate}` : persianDate;
}

/**
 * Convert a Jalali date ("YYYY/MM/DD") and time ("HH:mm") from one timezone to another.
 */
export function convertJalaliDateTimeTimezone(
  jalaliDateStr: string | undefined | null,
  timeStr: string | undefined | null,
  fromTz?: string,
  toTz?: string
): { date: string; time: string } {
  const safeDate = jalaliDateStr && jalaliDateStr.includes('/') ? jalaliDateStr : getTodayJalali(toTz);
  const safeTime = timeStr && timeStr.includes(':') ? timeStr : '00:00';
  const srcTz = resolveTimeZoneInput(fromTz || DEFAULT_RECORD_TIMEZONE) || DEFAULT_RECORD_TIMEZONE;
  const dstTz = resolveTimeZoneInput(toTz || getActiveTimezone()) || getActiveTimezone();
  if (srcTz === dstTz) {
    return { date: safeDate, time: safeTime };
  }

  const dParts = safeDate.split('/').map(Number);
  const tParts = safeTime.split(':').map(Number);
  if (dParts.length < 3 || dParts.some(isNaN) || tParts.length < 2 || tParts.some(isNaN)) {
    return { date: safeDate, time: safeTime };
  }

  const [gy, gm, gd] = jalaliToGregorian(dParts[0], dParts[1], dParts[2]);
  const epochMs = zonedWallClockToEpochMs(gy, gm, gd, tParts[0], tParts[1], 0, srcTz);
  const dst = getZonedGregorianParts(epochMs, dstTz);
  const [jy, jm, jd] = gregorianToJalali(dst.year, dst.month, dst.day);

  return {
    date: `${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`,
    time: `${String(dst.hour).padStart(2, '0')}:${String(dst.minute).padStart(2, '0')}`
  };
}

/**
 * Convert an attendance record's start/end date & time into the target (or active) timezone.
 */
export function getRecordInTimezone<T extends { date?: string; startDate?: string; startTime?: string; endDate?: string; endTime?: string; sourceTimezone?: string }>(
  rec: T,
  targetTz?: string
): { startDate: string; startTime: string; endDate: string; endTime: string } {
  const fromTz = rec.sourceTimezone || DEFAULT_RECORD_TIMEZONE;
  const toTz = targetTz || getActiveTimezone();
  const rawStartDate = rec.startDate || rec.date || getTodayJalali(fromTz);
  const rawStartTime = rec.startTime || '08:00';
  const rawEndDate = rec.endDate || rawStartDate;
  const rawEndTime = rec.endTime || '17:00';

  const s = convertJalaliDateTimeTimezone(rawStartDate, rawStartTime, fromTz, toTz);
  const e = convertJalaliDateTimeTimezone(rawEndDate, rawEndTime, fromTz, toTz);
  return {
    startDate: s.date,
    startTime: s.time,
    endDate: e.date,
    endTime: e.time
  };
}

/**
 * Format an ISO timestamp (or Date/ms) into the user's active timezone.
 */
export function formatTimestampInTimezone(
  isoOrDate: string | number | Date | undefined | null,
  isPersian = true,
  includeSeconds = true,
  tz?: string
): string {
  if (!isoOrDate) return '';
  const dt = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (isNaN(dt.getTime())) return String(isoOrDate);

  const p = getZonedGregorianParts(dt.getTime(), tz);
  const timePart = includeSeconds
    ? `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}:${String(p.second).padStart(2, '0')}`
    : `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;

  if (isPersian) {
    const [jy, jm, jd] = gregorianToJalali(p.year, p.month, p.day);
    const datePart = `${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`;
    return toPersianDigits(`${datePart} - ${timePart}`);
  } else {
    const datePart = `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
    return `${datePart} ${timePart}`;
  }
}

/**
 * Format only the HH:MM time of an ISO timestamp in the user's active timezone.
 */
export function formatTimeOnlyInTimezone(
  isoOrDate: string | number | Date | undefined | null,
  isPersian = true,
  tz?: string
): string {
  if (!isoOrDate) return '';
  const dt = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (isNaN(dt.getTime())) return String(isoOrDate);
  const p = getZonedGregorianParts(dt.getTime(), tz);
  const hhmm = `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
  return isPersian ? toPersianDigits(hhmm) : hhmm;
}

export interface WorkScheduleSettingsLike {
  dailyWorkHours?: number;
  weekendDays?: number[];
  nonWorkingDates?: string[];
  customWorkingDates?: string[];
}

export interface DailyWorkDeficitItem {
  date: string;
  isWorkingDay: boolean;
  expectedMinutes: number;
  workedMinutes: number;
  deficitMinutes: number;
}

export interface WorkDeficitSummary {
  startDate: string;
  endDate: string;
  effectiveEndDate: string;
  workingDaysCount: number;
  dailyExpectedMinutes: number;
  expectedMinutes: number;
  workedMinutes: number;
  deficitMinutes: number;
  dailyBreakdown: DailyWorkDeficitItem[];
}

/**
 * Returns JS Date.getDay() (0=Sunday .. 6=Saturday) for a Jalali date string (YYYY/MM/DD).
 */
export function getJalaliJsDayIndex(dateStr: string | undefined | null): number {
  if (!dateStr) return -1;
  const parts = String(dateStr).trim().split('/').map(Number);
  if (parts.length < 3 || parts.some(isNaN)) return -1;
  const [gy, gm, gd] = jalaliToGregorian(parts[0], parts[1], parts[2]);
  return new Date(Date.UTC(gy, gm - 1, gd)).getUTCDay();
}

/**
 * Expected work minutes per working day based on system settings (default 8h = 480m).
 */
export function getDailyExpectedMinutes(settings?: WorkScheduleSettingsLike | null): number {
  const hrs =
    settings && typeof settings.dailyWorkHours === 'number' && !isNaN(settings.dailyWorkHours) && settings.dailyWorkHours >= 0
      ? settings.dailyWorkHours
      : 8;
  return Math.round(hrs * 60);
}

/**
 * Determines whether a Jalali date (YYYY/MM/DD) is a working day according to system settings.
 */
export function isWorkingDay(dateStr: string | undefined | null, settings?: WorkScheduleSettingsLike | null): boolean {
  if (!dateStr) return false;
  const clean = String(dateStr).trim();
  const nonWorking = Array.isArray(settings?.nonWorkingDates) ? settings!.nonWorkingDates! : [];
  if (nonWorking.includes(clean)) return false;

  const customWorking = Array.isArray(settings?.customWorkingDates) ? settings!.customWorkingDates! : [];
  if (customWorking.includes(clean)) return true;

  const jsDay = getJalaliJsDayIndex(clean);
  if (jsDay < 0) return false;
  const weekendDays = Array.isArray(settings?.weekendDays) ? settings!.weekendDays! : [5];
  return !weekendDays.includes(jsDay);
}

/**
 * Generates an ordered array of Jalali YYYY/MM/DD strings between startDate and endDate inclusive.
 */
export function iterateJalaliDateRange(startDate: string, endDate: string): string[] {
  if (!startDate || !endDate) return [];
  const sParts = startDate.split('/').map(Number);
  const eParts = endDate.split('/').map(Number);
  if (sParts.length < 3 || eParts.length < 3 || sParts.some(isNaN) || eParts.some(isNaN)) return [];

  const [sy, sm, sd] = jalaliToGregorian(sParts[0], sParts[1], sParts[2]);
  const [ey, em, ed] = jalaliToGregorian(eParts[0], eParts[1], eParts[2]);
  let curMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);
  if (curMs > endMs) return [];

  const out: string[] = [];
  const maxDays = 3660;
  let count = 0;
  while (curMs <= endMs && count < maxDays) {
    const dt = new Date(curMs);
    const [jy, jm, jd] = gregorianToJalali(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
    out.push(`${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`);
    curMs += 86400000;
    count += 1;
  }
  return out;
}

/**
 * Computes monthly working days count and expected minutes for a given Jalali year/month.
 */
export function getMonthWorkingSummary(
  jy: number,
  jm: number,
  settings?: WorkScheduleSettingsLike | null
): { daysInMonth: number; workingDaysCount: number; expectedMinutes: number } {
  const daysInMonth = getDaysInJalaliMonth(jy, jm);
  const ym = `${jy}/${String(jm).padStart(2, '0')}`;
  let workingDaysCount = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${ym}/${String(d).padStart(2, '0')}`;
    if (isWorkingDay(dateStr, settings)) workingDaysCount += 1;
  }
  const dailyExpectedMinutes = getDailyExpectedMinutes(settings);
  return {
    daysInMonth,
    workingDaysCount,
    expectedMinutes: workingDaysCount * dailyExpectedMinutes
  };
}

/**
 * Calculates daily and aggregate work deficit ("کسر کار") across a Jalali date range up to todayJalali.
 * Records can optionally be passed as already scoped to a user; dates are converted to active timezone.
 */
export function calculateWorkDeficitSummary(
  records: Array<{ date?: string; startDate?: string; startTime?: string; endDate?: string; endTime?: string; durationMinutes?: number; sourceTimezone?: string }>,
  startDate: string,
  endDate: string,
  settings?: WorkScheduleSettingsLike | null,
  todayJalali?: string
): WorkDeficitSummary {
  const today = todayJalali || getTodayJalali();
  const dailyExpectedMinutes = getDailyExpectedMinutes(settings);

  const dailyWorkedMap = new Map<string, number>();
  let minRecDate = '';
  let maxRecDate = '';
  for (const r of records || []) {
    const d = getRecordInTimezone(r).startDate || r.date || '';
    if (!d) continue;
    dailyWorkedMap.set(d, (dailyWorkedMap.get(d) || 0) + (r.durationMinutes || 0));
    if (!minRecDate || d < minRecDate) minRecDate = d;
    if (!maxRecDate || d > maxRecDate) maxRecDate = d;
  }

  let effStart = startDate || minRecDate || '';
  let rawEnd = endDate || (maxRecDate && maxRecDate > today ? maxRecDate : today);
  let effEnd = rawEnd > today ? today : rawEnd;

  if (!effStart || !effEnd || effStart > effEnd) {
    return {
      startDate: effStart,
      endDate: rawEnd,
      effectiveEndDate: effEnd,
      workingDaysCount: 0,
      dailyExpectedMinutes,
      expectedMinutes: 0,
      workedMinutes: 0,
      deficitMinutes: 0,
      dailyBreakdown: []
    };
  }

  const dates = iterateJalaliDateRange(effStart, effEnd);
  let workingDaysCount = 0;
  let expectedMinutes = 0;
  let workedMinutes = 0;
  const dailyBreakdown: DailyWorkDeficitItem[] = [];

  for (const d of dates) {
    const working = isWorkingDay(d, settings);
    const dayExpected = working ? dailyExpectedMinutes : 0;
    const dayWorked = dailyWorkedMap.get(d) || 0;
    const dayDeficit = Math.max(0, dayExpected - dayWorked);
    if (working) workingDaysCount += 1;
    expectedMinutes += dayExpected;
    workedMinutes += dayWorked;
    dailyBreakdown.push({
      date: d,
      isWorkingDay: working,
      expectedMinutes: dayExpected,
      workedMinutes: dayWorked,
      deficitMinutes: dayDeficit
    });
  }

  const deficitMinutes = Math.max(0, expectedMinutes - workedMinutes);
  return {
    startDate: effStart,
    endDate: rawEnd,
    effectiveEndDate: effEnd,
    workingDaysCount,
    dailyExpectedMinutes,
    expectedMinutes,
    workedMinutes,
    deficitMinutes,
    dailyBreakdown
  };
}
