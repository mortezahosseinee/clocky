/**
 * Timezone management, validation, conversion, and formatting utilities.
 * Supports all standard IANA timezones (via Intl) as well as manual fixed UTC offsets (e.g., UTC+3:30, -05:00).
 */

export const DEFAULT_RECORD_TIMEZONE = 'Asia/Tehran';
export const TIMEZONE_STORAGE_KEY = 'app_timezone';

export interface TimeZoneOption {
  id: string;
  labelFa: string;
  labelEn: string;
  keywords: string;
}

export const CURATED_TIMEZONES: TimeZoneOption[] = [
  { id: 'Asia/Tehran', labelFa: 'تهران (ایران)', labelEn: 'Tehran (Iran)', keywords: 'iran tehran ایران تهران' },
  { id: 'UTC', labelFa: 'ساعت هماهنگ جهانی (UTC / GMT)', labelEn: 'Coordinated Universal Time (UTC)', keywords: 'utc gmt greenwich لندن گرینویچ جهانی' },
  { id: 'Asia/Dubai', labelFa: 'دبی / ابوظبی (امارات)', labelEn: 'Dubai / Abu Dhabi (UAE)', keywords: 'dubai uae abudhabi دبی امارات ابوظبی' },
  { id: 'Europe/Istanbul', labelFa: 'استانبول (ترکیه)', labelEn: 'Istanbul (Turkey)', keywords: 'turkey istanbul استانبول ترکیه آنکارا' },
  { id: 'Asia/Baghdad', labelFa: 'بغداد (عراق)', labelEn: 'Baghdad (Iraq)', keywords: 'iraq baghdad عراق بغداد کربلا نجف' },
  { id: 'Asia/Qatar', labelFa: 'دوحه (قطر)', labelEn: 'Doha (Qatar)', keywords: 'qatar doha قطر دوحه' },
  { id: 'Asia/Riyadh', labelFa: 'ریاض (عربستان)', labelEn: 'Riyadh (Saudi Arabia)', keywords: 'saudi riyadh عربستان ریاض مکه مدینه' },
  { id: 'Asia/Kabul', labelFa: 'کابل (افغانستان)', labelEn: 'Kabul (Afghanistan)', keywords: 'afghanistan kabul افغانستان کابل هرات' },
  { id: 'Asia/Baku', labelFa: 'باکو (آذربایجان)', labelEn: 'Baku (Azerbaijan)', keywords: 'azerbaijan baku باکو آذربایجان' },
  { id: 'Asia/Yerevan', labelFa: 'ایروان (ارمنستان)', labelEn: 'Yerevan (Armenia)', keywords: 'armenia yerevan ارمنستان ایروان' },
  { id: 'Asia/Tbilisi', labelFa: 'تفلیس (گرجستان)', labelEn: 'Tbilisi (Georgia)', keywords: 'georgia tbilisi گرجستان تفلیس' },
  { id: 'Asia/Muscat', labelFa: 'مسقط (عمان)', labelEn: 'Muscat (Oman)', keywords: 'oman muscat عمان مسقط' },
  { id: 'Asia/Kuwait', labelFa: 'کویت', labelEn: 'Kuwait', keywords: 'kuwait کویت' },
  { id: 'Europe/London', labelFa: 'لندن (انگلستان)', labelEn: 'London (UK)', keywords: 'uk london england انگلیس لندن بریتانیا' },
  { id: 'Europe/Berlin', labelFa: 'برلین / فرانکفورت (آلمان)', labelEn: 'Berlin (Germany)', keywords: 'germany berlin frankfurt munich آلمان برلین فرانکفورت مونیخ' },
  { id: 'Europe/Paris', labelFa: 'پاریس (فرانسه)', labelEn: 'Paris (France)', keywords: 'france paris فرانسه پاریس' },
  { id: 'Europe/Amsterdam', labelFa: 'آمستردام (هلند)', labelEn: 'Amsterdam (Netherlands)', keywords: 'netherlands amsterdam هلند آمستردام' },
  { id: 'Europe/Zurich', labelFa: 'زوریخ (سوئیس)', labelEn: 'Zurich (Switzerland)', keywords: 'switzerland zurich geneva سوئیس زوریخ ژنو' },
  { id: 'Europe/Vienna', labelFa: 'وین (اتریش)', labelEn: 'Vienna (Austria)', keywords: 'austria vienna اتریش وین' },
  { id: 'Europe/Rome', labelFa: 'رم / میلان (ایتالیا)', labelEn: 'Rome (Italy)', keywords: 'italy rome milan ایتالیا رم میلان' },
  { id: 'Europe/Madrid', labelFa: 'مادرید (اسپانیا)', labelEn: 'Madrid (Spain)', keywords: 'spain madrid barcelona اسپانیا مادرید بارسلونا' },
  { id: 'Europe/Stockholm', labelFa: 'استکهلم (سوئد)', labelEn: 'Stockholm (Sweden)', keywords: 'sweden stockholm سوئد استکهلم' },
  { id: 'Europe/Moscow', labelFa: 'مسکو (روسیه)', labelEn: 'Moscow (Russia)', keywords: 'russia moscow روسیه مسکو' },
  { id: 'America/New_York', labelFa: 'نیویورک / واشنگتن (شرق آمریکا)', labelEn: 'New York (US Eastern)', keywords: 'usa america new york washington boston آمریکا نیویورک واشنگتن' },
  { id: 'America/Chicago', labelFa: 'شیکاگو (مرکز آمریکا)', labelEn: 'Chicago (US Central)', keywords: 'usa america chicago texas دالاس شیکاگو آمریکا' },
  { id: 'America/Denver', labelFa: 'دنور (کوهستان آمریکا)', labelEn: 'Denver (US Mountain)', keywords: 'usa america denver دنور آمریکا' },
  { id: 'America/Los_Angeles', labelFa: 'لس‌آنجلس / سانفرانسیسکو (غرب آمریکا)', labelEn: 'Los Angeles (US Pacific)', keywords: 'usa california los angeles san francisco seattle لس آنجلس سانفرانسیسکو کالیفرنیا آمریکا' },
  { id: 'America/Toronto', labelFa: 'تورنتو / مونترال (شرق کانادا)', labelEn: 'Toronto (Canada Eastern)', keywords: 'canada toronto montreal ottawa کانادا تورنتو مونترال اتاوا' },
  { id: 'America/Vancouver', labelFa: 'ونکوور (غرب کانادا)', labelEn: 'Vancouver (Canada Pacific)', keywords: 'canada vancouver کانادا ونکوور' },
  { id: 'America/Sao_Paulo', labelFa: 'سائوپائولو (برزیل)', labelEn: 'Sao Paulo (Brazil)', keywords: 'brazil sao paulo برزیل سائوپائولو' },
  { id: 'Asia/Kolkata', labelFa: 'دهلی / بمبئی (هند)', labelEn: 'New Delhi / Mumbai (India)', keywords: 'india delhi mumbai bangalore هند دهلی بمبئی' },
  { id: 'Asia/Karachi', labelFa: 'کراچی / اسلام‌آباد (پاکستان)', labelEn: 'Karachi (Pakistan)', keywords: 'pakistan karachi islamabad پاکستان کراچی اسلام اباد' },
  { id: 'Asia/Shanghai', labelFa: 'پکن / شانگهای (چین)', labelEn: 'Beijing / Shanghai (China)', keywords: 'china beijing shanghai چین پکن شانگهای' },
  { id: 'Asia/Hong_Kong', labelFa: 'هنگ‌کنگ', labelEn: 'Hong Kong', keywords: 'hong kong هنگ کنگ' },
  { id: 'Asia/Tokyo', labelFa: 'توکیو (ژاپن)', labelEn: 'Tokyo (Japan)', keywords: 'japan tokyo ژاپن توکیو' },
  { id: 'Asia/Seoul', labelFa: 'سئول (کره جنوبی)', labelEn: 'Seoul (South Korea)', keywords: 'korea seoul کره سئول' },
  { id: 'Asia/Singapore', labelFa: 'سنگاپور', labelEn: 'Singapore', keywords: 'singapore سنگاپور' },
  { id: 'Asia/Kuala_Lumpur', labelFa: 'کوالالامپور (مالزی)', labelEn: 'Kuala Lumpur (Malaysia)', keywords: 'malaysia kuala lumpur مالزی کوالالامپور' },
  { id: 'Asia/Bangkok', labelFa: 'بانکوک (تایلند)', labelEn: 'Bangkok (Thailand)', keywords: 'thailand bangkok تایلند بانکوک' },
  { id: 'Australia/Sydney', labelFa: 'سیدنی / ملبورن (استرالیا)', labelEn: 'Sydney (Australia)', keywords: 'australia sydney melbourne استرالیا سیدنی ملبورن' },
  { id: 'Pacific/Auckland', labelFa: 'اوکلند (نیوزیلند)', labelEn: 'Auckland (New Zealand)', keywords: 'new zealand auckland نیوزیلند اوکلند' },
  { id: 'Africa/Cairo', labelFa: 'قاهره (مصر)', labelEn: 'Cairo (Egypt)', keywords: 'egypt cairo مصر قاهره' }
];

const CURATED_MAP = new Map<string, TimeZoneOption>(
  CURATED_TIMEZONES.map(item => [item.id.toLowerCase(), item])
);

/**
 * Parse a manual fixed UTC offset such as "UTC+3:30", "+03:30", "GMT-5", "-04:00", "UTC"
 * Returns offset in minutes from UTC, or null if not a fixed offset string.
 */
export function parseFixedOffsetMinutes(tz: string | undefined | null): number | null {
  if (!tz) return null;
  const trimmed = tz.trim();
  const upper = trimmed.toUpperCase();
  if (upper === 'UTC' || upper === 'GMT' || upper === 'Z' || upper === 'ETC/UTC' || upper === 'ETC/GMT') {
    return 0;
  }
  const m = upper.match(/^(?:UTC|GMT)?\s*([+-])\s*(\d{1,2})(?::?(\d{2}))?$/);
  if (!m) return null;
  const sign = m[1] === '-' ? -1 : 1;
  const hours = parseInt(m[2], 10);
  const mins = m[3] ? parseInt(m[3], 10) : 0;
  if (isNaN(hours) || isNaN(mins) || hours > 14 || mins >= 60) return null;
  const total = sign * (hours * 60 + mins);
  if (total < -12 * 60 || total > 14 * 60) return null;
  return total;
}

export function formatOffsetMinutes(totalMinutes: number): string {
  if (totalMinutes === 0) return 'UTC+00:00';
  const sign = totalMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(totalMinutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `UTC${sign}${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * List all available IANA timezones supported by the runtime, merged with curated list.
 */
let _cachedAllTimeZones: string[] | null = null;
export function getAllAvailableTimeZones(): string[] {
  if (_cachedAllTimeZones) return _cachedAllTimeZones;
  const set = new Set<string>();
  CURATED_TIMEZONES.forEach(c => set.add(c.id));
  try {
    const intlAny = Intl as any;
    if (typeof intlAny.supportedValuesOf === 'function') {
      const supported: string[] = intlAny.supportedValuesOf('timeZone');
      supported.forEach(z => set.add(z));
    }
  } catch {}
  _cachedAllTimeZones = Array.from(set);
  return _cachedAllTimeZones;
}

/**
 * Validate or resolve user-typed timezone input into a canonical timezone identifier (IANA or UTC±HH:MM).
 * Returns null if invalid.
 */
export function resolveTimeZoneInput(input: string | undefined | null): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  // 1. Fixed offset like "+03:30", "UTC+3:30", "GMT-5", "UTC"
  const fixedMins = parseFixedOffsetMinutes(trimmed);
  if (fixedMins !== null) {
    if (trimmed.toUpperCase() === 'UTC' || trimmed.toUpperCase() === 'ETC/UTC') return 'UTC';
    return formatOffsetMinutes(fixedMins);
  }

  // 2. Direct IANA test
  try {
    const dtf = new Intl.DateTimeFormat('en-US', { timeZone: trimmed });
    const resolved = dtf.resolvedOptions().timeZone;
    return resolved || trimmed;
  } catch {}

  // 3. Case-insensitive match against all supported timezones or curated keywords/city names
  const q = trimmed.toLowerCase();
  const all = getAllAvailableTimeZones();
  const exactCi = all.find(z => z.toLowerCase() === q);
  if (exactCi) return exactCi;

  const curatedHit = CURATED_TIMEZONES.find(
    c =>
      c.labelFa.toLowerCase() === q ||
      c.labelEn.toLowerCase() === q ||
      c.id.toLowerCase().endsWith('/' + q.replace(/\s+/g, '_'))
  );
  if (curatedHit) return curatedHit.id;

  const suffixHit = all.find(z => z.toLowerCase().endsWith('/' + q.replace(/\s+/g, '_')));
  if (suffixHit) return suffixHit;

  return null;
}

export function isValidTimeZone(tz: string | undefined | null): boolean {
  return resolveTimeZoneInput(tz) !== null;
}

export function getBrowserDefaultTimeZone(): string {
  try {
    const sysTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (sysTz && isValidTimeZone(sysTz)) return sysTz;
  } catch {}
  return DEFAULT_RECORD_TIMEZONE;
}

export function getActiveTimezone(): string {
  if (typeof window !== 'undefined') {
    try {
      const uid = localStorage.getItem('emp_att_current_user_id_v2');
      if (uid) {
        const userTz = localStorage.getItem(`${TIMEZONE_STORAGE_KEY}_${uid}`);
        if (userTz && isValidTimeZone(userTz)) {
          return resolveTimeZoneInput(userTz) || userTz;
        }
      }
      const globalTz = localStorage.getItem(TIMEZONE_STORAGE_KEY);
      if (globalTz && isValidTimeZone(globalTz)) {
        return resolveTimeZoneInput(globalTz) || globalTz;
      }
    } catch {}
  }
  return getBrowserDefaultTimeZone();
}

export function setActiveTimezone(tz: string | null | undefined, userId?: string): string {
  const resolved = tz ? resolveTimeZoneInput(tz) : null;
  if (typeof window !== 'undefined') {
    try {
      const uid = userId || localStorage.getItem('emp_att_current_user_id_v2');
      if (resolved) {
        localStorage.setItem(TIMEZONE_STORAGE_KEY, resolved);
        if (uid) {
          localStorage.setItem(`${TIMEZONE_STORAGE_KEY}_${uid}`, resolved);
        }
      } else {
        localStorage.removeItem(TIMEZONE_STORAGE_KEY);
        if (uid) {
          localStorage.removeItem(`${TIMEZONE_STORAGE_KEY}_${uid}`);
        }
      }
      window.dispatchEvent(
        new CustomEvent('app_timezone_changed', {
          detail: { timezone: resolved || getBrowserDefaultTimeZone() }
        })
      );
    } catch {}
  }
  return resolved || getBrowserDefaultTimeZone();
}

export interface ZonedGregorianParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hour: number; // 0..23
  minute: number; // 0..59
  second: number; // 0..59
}

/**
 * Extract Gregorian date/time parts in any timezone (IANA or UTC±HH:MM).
 */
export function getZonedGregorianParts(dateOrMs: Date | number | string, tz?: string): ZonedGregorianParts {
  const effectiveTz = tz ? (resolveTimeZoneInput(tz) || getActiveTimezone()) : getActiveTimezone();
  const dt = dateOrMs instanceof Date ? dateOrMs : new Date(dateOrMs);
  const ms = isNaN(dt.getTime()) ? Date.now() : dt.getTime();

  const fixedMins = parseFixedOffsetMinutes(effectiveTz);
  if (fixedMins !== null) {
    const shifted = new Date(ms + fixedMins * 60000);
    return {
      year: shifted.getUTCFullYear(),
      month: shifted.getUTCMonth() + 1,
      day: shifted.getUTCDate(),
      hour: shifted.getUTCHours(),
      minute: shifted.getUTCMinutes(),
      second: shifted.getUTCSeconds()
    };
  }

  try {
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone: effectiveTz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    });
    const parts = dtf.formatToParts(new Date(ms));
    const map: Record<string, number> = {};
    for (const p of parts) {
      if (p.type !== 'literal') {
        map[p.type] = parseInt(p.value, 10);
      }
    }
    const hour = map.hour === 24 ? 0 : (map.hour || 0);
    return {
      year: map.year,
      month: map.month,
      day: map.day,
      hour,
      minute: map.minute || 0,
      second: map.second || 0
    };
  } catch {
    const fallback = new Date(ms);
    return {
      year: fallback.getFullYear(),
      month: fallback.getMonth() + 1,
      day: fallback.getDate(),
      hour: fallback.getHours(),
      minute: fallback.getMinutes(),
      second: fallback.getSeconds()
    };
  }
}

/**
 * Convert wall-clock Gregorian date+time in a given timezone to UTC epoch ms (DST-aware).
 */
export function zonedWallClockToEpochMs(
  gy: number,
  gm: number,
  gd: number,
  hour: number,
  minute: number,
  second: number,
  tz?: string
): number {
  const effectiveTz = tz ? (resolveTimeZoneInput(tz) || getActiveTimezone()) : getActiveTimezone();
  const targetUtcMs = Date.UTC(gy, gm - 1, gd, hour || 0, minute || 0, second || 0);

  const fixedMins = parseFixedOffsetMinutes(effectiveTz);
  if (fixedMins !== null) {
    return targetUtcMs - fixedMins * 60000;
  }

  // Two-pass fixed-point iteration resolves DST transitions accurately
  let guess = targetUtcMs;
  for (let i = 0; i < 2; i++) {
    const p = getZonedGregorianParts(guess, effectiveTz);
    const representedUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    const diff = targetUtcMs - representedUtc;
    if (diff === 0) break;
    guess += diff;
  }
  return guess;
}

/**
 * Compute live UTC offset in minutes for a timezone at a given timestamp.
 */
export function getTimeZoneOffsetMinutes(tz?: string, dateOrMs: Date | number = Date.now()): number {
  const effectiveTz = tz ? (resolveTimeZoneInput(tz) || getActiveTimezone()) : getActiveTimezone();
  const fixedMins = parseFixedOffsetMinutes(effectiveTz);
  if (fixedMins !== null) return fixedMins;

  const ms = dateOrMs instanceof Date ? dateOrMs.getTime() : dateOrMs;
  const p = getZonedGregorianParts(ms, effectiveTz);
  const zonedAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const baseSec = Math.floor(ms / 1000) * 1000;
  return Math.round((zonedAsUtc - baseSec) / 60000);
}

export function getTimeZoneDisplayLabel(tz: string, isPersian = true): { name: string; offset: string } {
  const resolved = resolveTimeZoneInput(tz) || tz;
  const offsetMins = getTimeZoneOffsetMinutes(resolved);
  const offset = formatOffsetMinutes(offsetMins);
  const curated = CURATED_MAP.get(resolved.toLowerCase());
  if (curated) {
    return {
      name: isPersian ? curated.labelFa : curated.labelEn,
      offset
    };
  }
  return {
    name: resolved.replace(/_/g, ' '),
    offset
  };
}
