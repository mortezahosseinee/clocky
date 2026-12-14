import React, { useState, useRef } from 'react';
import { User, SystemSettings, CustomTypeConfig } from '../types';
import { translations, Language } from '../utils/translations';
import { StorageService } from '../utils/storage';
import { EDITABLE_UI_TITLES } from '../utils/customTitles';
import {
  CURATED_TIMEZONES,
  getAllAvailableTimeZones,
  getActiveTimezone,
  setActiveTimezone,
  resolveTimeZoneInput,
  getTimeZoneDisplayLabel,
  getTimeZoneOffsetMinutes,
  formatOffsetMinutes,
  getBrowserDefaultTimeZone
} from '../utils/timezone';
import {
  getTodayJalali,
  getCurrentJalaliParts,
  getDaysInJalaliMonth,
  getJalaliJsDayIndex,
  isWorkingDay,
  getMonthWorkingSummary,
  getCurrentTimeHHMMSS,
  formatDateWithWeekday,
  formatMinutes,
  toPersianDigits
} from '../utils/jalali';
import {
  Settings,
  Palette,
  Save,
  RotateCcw,
  CheckCircle2,
  CalendarCheck,
  Zap,
  Plus,
  Trash2,
  Clock,
  Sliders,
  Building2,
  Image as ImageIcon,
  Upload,
  X,
  Languages,
  Type,
  HelpCircle,
  Sun,
  Moon,
  Sparkles,
  Check,
  Globe,
  Search,
  ChevronLeft,
  ChevronRight,
  Calendar
} from 'lucide-react';

interface SettingsViewProps {
  user: User;
  lang: Language;
}

function normalizeCustomTypes(items: (string | CustomTypeConfig)[]): CustomTypeConfig[] {
  return items.map((it, idx) => {
    if (typeof it === 'string') {
      return { id: `ct-${idx}-${Date.now()}`, titleFa: it, titleEn: '' };
    }
    return it;
  });
}

export const SettingsView: React.FC<SettingsViewProps> = ({ user, lang }) => {
  const t = translations[lang];
  const isPersian = lang === 'fa';

  const [settings, setSettings] = useState<SystemSettings>(() =>
    StorageService.getSettings()
  );

  // If organizationName was never explicitly configured by admin, start with empty string
  const [organizationName, setOrganizationName] = useState(
    settings.organizationName || ''
  );
  const [organizationLogo, setOrganizationLogo] = useState(settings.organizationLogo || '');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [primaryColor, setPrimaryColor] = useState(settings.primaryColor);
  const [secondaryColor, setSecondaryColor] = useState(settings.secondaryColor);
  const [accentColor, setAccentColor] = useState(settings.accentColor);
  const [tempExpiry, setTempExpiry] = useState(settings.tempPasswordExpiryMinutes);

  // Custom UI Titles and Subtitles Dictionary
  const [customTitles, setCustomTitles] = useState<Record<string, string>>(
    () => settings.customTitles || {}
  );
  const [titleSearch, setTitleSearch] = useState('');

  // Custom Leave Types with Persian & English support
  const [leaveTypes, setLeaveTypes] = useState<CustomTypeConfig[]>(() =>
    normalizeCustomTypes(settings.leaveTypes)
  );
  const [newLeaveTitleFa, setNewLeaveTitleFa] = useState('');
  const [newLeaveTitleEn, setNewLeaveTitleEn] = useState('');

  // Custom Special Work Types with Persian & English support
  const [specialWorkTypes, setSpecialWorkTypes] = useState<CustomTypeConfig[]>(() =>
    normalizeCustomTypes(settings.specialWorkTypes)
  );
  const [newSpecialTitleFa, setNewSpecialTitleFa] = useState('');
  const [newSpecialTitleEn, setNewSpecialTitleEn] = useState('');

  // Admin Work Schedule & Monthly Working Calendar state
  const [dailyWorkHours, setDailyWorkHours] = useState<number>(() =>
    typeof settings.dailyWorkHours === 'number' && !isNaN(settings.dailyWorkHours) ? settings.dailyWorkHours : 8
  );
  const [weekendDays, setWeekendDays] = useState<number[]>(() =>
    Array.isArray(settings.weekendDays) ? settings.weekendDays : [5]
  );
  const [nonWorkingDates, setNonWorkingDates] = useState<string[]>(() =>
    Array.isArray(settings.nonWorkingDates) ? settings.nonWorkingDates : []
  );
  const [customWorkingDates, setCustomWorkingDates] = useState<string[]>(() =>
    Array.isArray(settings.customWorkingDates) ? settings.customWorkingDates : []
  );
  const [calendarMonth, setCalendarMonth] = useState<{ year: number; month: number }>(() => {
    const p = getCurrentJalaliParts();
    return { year: p.year, month: p.month };
  });
  const [workScheduleSaved, setWorkScheduleSaved] = useState(false);

  const [savedSuccess, setSavedSuccess] = useState(false);

  // Theme Mode (Light / Dark) - Accessible by every user
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>(() => {
    if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
      return 'dark';
    }
    return (localStorage.getItem('app_theme') as any) || 'light';
  });

  const [activeSettingsTab, setActiveSettingsTab] = useState<'theme' | 'general'>('theme');

  // Timezone Preference - Accessible by every user
  const [selectedTimezone, setSelectedTimezone] = useState<string>(() => getActiveTimezone());
  const [tzQuery, setTzQuery] = useState<string>('');
  const [isTzDropdownOpen, setIsTzDropdownOpen] = useState<boolean>(false);
  const [tzError, setTzError] = useState<string | null>(null);
  const [tzSavedMsg, setTzSavedMsg] = useState<boolean>(false);
  const [livePreviewTick, setLivePreviewTick] = useState<number>(() => Date.now());
  const tzContainerRef = useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const timer = setInterval(() => setLivePreviewTick(Date.now()), 1000);
    const onTzChanged = (e: any) => {
      if (e?.detail?.timezone) {
        setSelectedTimezone(e.detail.timezone);
      } else {
        setSelectedTimezone(getActiveTimezone());
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (tzContainerRef.current && !tzContainerRef.current.contains(e.target as Node)) {
        setIsTzDropdownOpen(false);
      }
    };
    window.addEventListener('app_timezone_changed', onTzChanged);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      clearInterval(timer);
      window.removeEventListener('app_timezone_changed', onTzChanged);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, []);

  const allTimezoneItems = React.useMemo(() => {
    const allIds = getAllAvailableTimeZones();
    const curatedIds = new Set(CURATED_TIMEZONES.map(c => c.id));
    const list = CURATED_TIMEZONES.map(c => ({
      id: c.id,
      labelFa: c.labelFa,
      labelEn: c.labelEn,
      keywords: `${c.id} ${c.labelFa} ${c.labelEn} ${c.keywords}`.toLowerCase()
    }));
    for (const id of allIds) {
      if (!curatedIds.has(id)) {
        list.push({
          id,
          labelFa: id.replace(/_/g, ' '),
          labelEn: id.replace(/_/g, ' '),
          keywords: id.toLowerCase().replace(/_/g, ' ') + ' ' + id.toLowerCase()
        });
      }
    }
    return list;
  }, []);

  const filteredTimezones = React.useMemo(() => {
    const q = tzQuery.trim().toLowerCase();
    if (!q) return allTimezoneItems.slice(0, 80);
    return allTimezoneItems.filter(item => item.keywords.includes(q)).slice(0, 80);
  }, [tzQuery, allTimezoneItems]);

  const applyTimezoneSelection = (rawTz: string | null) => {
    setTzError(null);
    if (rawTz === null) {
      const sysTz = setActiveTimezone(null, user.id);
      setSelectedTimezone(sysTz);
      const latestUser = StorageService.getUserById(user.id) || user;
      StorageService.saveUser({
        ...latestUser,
        timezone: undefined,
        updatedAt: new Date().toISOString()
      });
      setTzQuery('');
      setIsTzDropdownOpen(false);
      setTzSavedMsg(true);
      setTimeout(() => setTzSavedMsg(false), 3000);
      return;
    }

    const resolved = resolveTimeZoneInput(rawTz);
    if (!resolved) {
      setTzError(
        isPersian
          ? 'منطقه زمانی وارد شده معتبر نیست. مثال معتبر: Asia/Tehran، Europe/London یا +03:30'
          : 'Invalid timezone. Try Asia/Tehran, Europe/London, UTC, or +03:30'
      );
      return;
    }
    const applied = setActiveTimezone(resolved, user.id);
    setSelectedTimezone(applied);
    const latestUser = StorageService.getUserById(user.id) || user;
    StorageService.saveUser({
      ...latestUser,
      timezone: applied,
      updatedAt: new Date().toISOString()
    });
    setTzQuery('');
    setIsTzDropdownOpen(false);
    setTzSavedMsg(true);
    setTimeout(() => setTzSavedMsg(false), 3000);
  };

  const activeTzInfo = getTimeZoneDisplayLabel(selectedTimezone, isPersian);
  const browserDefaultTz = getBrowserDefaultTimeZone();
  const previewJalali = getTodayJalali(selectedTimezone);
  const previewTime = getCurrentTimeHHMMSS(selectedTimezone);

  const handleThemeChange = (mode: 'light' | 'dark') => {
    setThemeMode(mode);
    localStorage.setItem('app_theme', mode);
    if (mode === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    window.dispatchEvent(new CustomEvent('app_theme_changed', { detail: { theme: mode } }));
  };

  // Handle Logo file upload
  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        alert(isPersian ? 'حجم تصویر نباید بیشتر از ۲ مگابایت باشد.' : 'Logo image must be under 2MB.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        setOrganizationLogo(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveLogo = () => {
    setOrganizationLogo('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Real-time preview of theme colors
  const handlePrimaryChange = (color: string) => {
    setPrimaryColor(color);
    document.documentElement.style.setProperty('--primary-color', color);
  };

  const handleSecondaryChange = (color: string) => {
    setSecondaryColor(color);
    document.documentElement.style.setProperty('--secondary-color', color);
  };

  const handleAccentChange = (color: string) => {
    setAccentColor(color);
    document.documentElement.style.setProperty('--accent-color', color);
  };

  const handleSaveAll = (e: React.FormEvent) => {
    e.preventDefault();
    const updated: SystemSettings = {
      ...settings,
      organizationName: organizationName.trim(),
      organizationLogo,
      primaryColor,
      secondaryColor,
      accentColor,
      tempPasswordExpiryMinutes: Number(tempExpiry) || 60,
      leaveTypes,
      specialWorkTypes,
      customTitles,
      dailyWorkHours: Number(dailyWorkHours) >= 0 ? Number(dailyWorkHours) : 8,
      weekendDays,
      nonWorkingDates,
      customWorkingDates
    };

    StorageService.saveSettings(updated);
    setSettings(updated);
    StorageService.addLog('UPDATE_SETTINGS', 'تنظیمات سراسری سامانه، عناوین و زیرعناوین و نام/لوگوی سازمان به‌روزرسانی شد.');

    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const handleResetColors = () => {
    handlePrimaryChange('#2563eb');
    handleSecondaryChange('#0d9488');
    handleAccentChange('#f59e0b');
  };

  const handleAddLeaveType = () => {
    if (newLeaveTitleFa.trim()) {
      const newType: CustomTypeConfig = {
        id: `lt-${Date.now()}`,
        titleFa: newLeaveTitleFa.trim(),
        titleEn: newLeaveTitleEn.trim() || undefined
      };
      setLeaveTypes([...leaveTypes, newType]);
      setNewLeaveTitleFa('');
      setNewLeaveTitleEn('');
    }
  };

  const handleRemoveLeaveType = (id: string) => {
    setLeaveTypes(leaveTypes.filter(lt => lt.id !== id));
  };

  const handleAddSpecialType = () => {
    if (newSpecialTitleFa.trim()) {
      const newType: CustomTypeConfig = {
        id: `st-${Date.now()}`,
        titleFa: newSpecialTitleFa.trim(),
        titleEn: newSpecialTitleEn.trim() || undefined
      };
      setSpecialWorkTypes([...specialWorkTypes, newType]);
      setNewSpecialTitleFa('');
      setNewSpecialTitleEn('');
    }
  };

  const handleRemoveSpecialType = (id: string) => {
    setSpecialWorkTypes(specialWorkTypes.filter(st => st.id !== id));
  };

  const handleTitleChange = (key: string, val: string) => {
    setCustomTitles(prev => ({
      ...prev,
      [key]: val
    }));
  };

  const handleResetSingleTitle = (key: string) => {
    setCustomTitles(prev => {
      const copy = { ...prev };
      delete copy[key];
      delete copy[`${key}_fa`];
      delete copy[`${key}_en`];
      return copy;
    });
  };

  const filteredTitles = EDITABLE_UI_TITLES.filter(item => {
    if (!titleSearch) return true;
    const q = titleSearch.toLowerCase();
    return (
      item.descriptionFa.toLowerCase().includes(q) ||
      item.descriptionEn.toLowerCase().includes(q) ||
      item.defaultFa.toLowerCase().includes(q) ||
      item.defaultEn.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    );
  });

  const isAdmin = user.role === 'admin';

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">{t.settings}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-b-nazanin mt-0.5">
              {isAdmin
                ? (isPersian
                    ? 'شخصی‌سازی پوسته و تم نرم‌افزار، نام و لوگوی سازمان، عناوین و زیرعناوین و انواع کارکرد و مرخصی'
                    : 'Personalize theme (Dark/Light mode), corporate branding, titles, and work types')
                : (isPersian
                    ? 'تنظیمات شخصی‌سازی پوسته (حالت روشن / تاریک) و منطقه زمانی (Timezone) کل نرم‌افزار'
                    : 'Personalize software theme mode (Light / Dark) and global application timezone')}
            </p>
          </div>
        </div>

        {isAdmin && (
          <button
            onClick={handleSaveAll}
            className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{t.saveSettings}</span>
          </button>
        )}
      </div>

      {savedSuccess && (
        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-semibold rounded-xl flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{t.settingsSaved}</span>
        </div>
      )}

      {/* SECTION: Theme Mode (Accessible to every user: Light / Dark Mode) */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Palette className="w-4 h-4 text-indigo-600" />
            <span>{isPersian ? 'پوسته و تم نرم‌افزار (حالت روشن / تاریک)' : 'Software Theme (Light / Dark Mode)'}</span>
          </h3>
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800">
            {themeMode === 'dark' ? (isPersian ? 'تم فعال: تاریک' : 'Active: Dark') : (isPersian ? 'تم فعال: روشن' : 'Active: Light')}
          </span>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 font-b-nazanin leading-relaxed">
          {isPersian
            ? 'حالت نمایش نرم‌افزار را متناسب با سلیقه یا نور محیط انتخاب نمایید. این تنظیم بلافاصله روی تمام بخش‌های سامانه اعمال می‌شود.'
            : 'Select your preferred visual appearance. Changes apply instantly across the entire application.'}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          {/* Light Mode Card */}
          <button
            type="button"
            onClick={() => handleThemeChange('light')}
            className={`p-4 rounded-2xl border-2 text-right transition-all cursor-pointer relative flex flex-col justify-between gap-3 ${
              themeMode === 'light'
                ? 'border-blue-600 bg-blue-50/50 dark:bg-slate-800 shadow-md ring-2 ring-blue-400/30'
                : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900/60'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/50 text-amber-600 flex items-center justify-center shadow-2xs">
                  <Sun className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100">
                    {isPersian ? 'حالت روشن (Light Mode)' : 'Light Mode'}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-b-nazanin">
                    {isPersian ? 'پس‌زمینه سفید، تمیز و استاندارد اداری' : 'Clean, bright office appearance'}
                  </p>
                </div>
              </div>
              {themeMode === 'light' && (
                <div className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-xs">
                  <Check className="w-3.5 h-3.5" />
                </div>
              )}
            </div>

            {/* Visual mini mockup */}
            <div className="w-full h-16 rounded-xl bg-slate-50 border border-slate-200 p-2 flex flex-col gap-1.5 overflow-hidden pointer-events-none">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-md bg-blue-600"></div>
                <div className="h-2 w-16 bg-slate-300 rounded-full"></div>
              </div>
              <div className="grid grid-cols-3 gap-1.5 mt-0.5">
                <div className="h-6 rounded-md bg-white border border-slate-200 shadow-2xs"></div>
                <div className="h-6 rounded-md bg-white border border-slate-200 shadow-2xs"></div>
                <div className="h-6 rounded-md bg-white border border-slate-200 shadow-2xs"></div>
              </div>
            </div>
          </button>

          {/* Dark Mode Card */}
          <button
            type="button"
            onClick={() => handleThemeChange('dark')}
            className={`p-4 rounded-2xl border-2 text-right transition-all cursor-pointer relative flex flex-col justify-between gap-3 ${
              themeMode === 'dark'
                ? 'border-indigo-500 bg-slate-800 text-white shadow-md ring-2 ring-indigo-400/30'
                : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900/60'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-950/70 text-indigo-400 border border-indigo-800/50 flex items-center justify-center shadow-2xs">
                  <Moon className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100">
                    {isPersian ? 'حالت تاریک (Dark Mode)' : 'Dark Mode'}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-b-nazanin">
                    {isPersian ? 'کاهش خستگی چشم در محیط‌های کم‌نور' : 'Deep dark aesthetic, low-light friendly'}
                  </p>
                </div>
              </div>
              {themeMode === 'dark' && (
                <div className="w-6 h-6 rounded-full bg-indigo-500 text-white flex items-center justify-center shadow-xs">
                  <Check className="w-3.5 h-3.5" />
                </div>
              )}
            </div>

            {/* Visual mini mockup */}
            <div className="w-full h-16 rounded-xl bg-slate-950 border border-slate-800 p-2 flex flex-col gap-1.5 overflow-hidden pointer-events-none">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-md bg-indigo-500"></div>
                <div className="h-2 w-16 bg-slate-700 rounded-full"></div>
              </div>
              <div className="grid grid-cols-3 gap-1.5 mt-0.5">
                <div className="h-6 rounded-md bg-slate-900 border border-slate-800 shadow-2xs"></div>
                <div className="h-6 rounded-md bg-slate-900 border border-slate-800 shadow-2xs"></div>
                <div className="h-6 rounded-md bg-slate-900 border border-slate-800 shadow-2xs"></div>
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* SECTION: Application Timezone (Accessible to every user) */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Globe className="w-4 h-4 text-blue-600" />
            <span>{isPersian ? 'منطقه زمانی کل نرم‌افزار (Timezone)' : 'Application Timezone'}</span>
          </h3>
          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 font-mono" dir="ltr">
            {selectedTimezone} ({activeTzInfo.offset})
          </span>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 font-b-nazanin leading-relaxed">
          {isPersian
            ? 'با جستجو یا تایپ نام شهر، کشور، شناسه منطقه زمانی (مانند Asia/Tehran یا Europe/London) یا اختلاف ساعت (مانند +03:30)، کل ساعت‌ها و تاریخ‌های سامانه را به زمان همان منطقه تغییر دهید.'
            : 'Search or type any city, IANA timezone (e.g. Europe/London, America/New_York) or UTC offset (e.g. +03:30) to adjust all dates and clocks across the app.'}
        </p>

        {/* Live Zoned Clock Preview */}
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-b-nazanin">
              {isPersian ? 'منطقه زمانی فعال شما:' : 'Active Timezone:'}{' '}
              <span className="font-bold text-slate-800 dark:text-slate-100">{activeTzInfo.name}</span>
            </div>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200 font-b-nazanin">
              {formatDateWithWeekday(previewJalali)}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xs flex items-center gap-2" dir="ltr">
              <Clock className="w-4 h-4 text-blue-600 shrink-0" />
              <span className="font-mono font-bold text-base text-slate-900 dark:text-slate-100">
                {isPersian ? toPersianDigits(previewTime) : previewTime}
              </span>
              <span className="text-[10px] font-mono text-slate-400 border-l border-slate-200 dark:border-slate-700 pl-2">
                {activeTzInfo.offset}
              </span>
            </div>
            <button
              type="button"
              onClick={() => applyTimezoneSelection(null)}
              className="px-3 py-2 text-[11px] font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
              title={isPersian ? `بازنشانی به پیش‌فرض ایران (${browserDefaultTz})` : `Reset to Iran default (${browserDefaultTz})`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isPersian ? 'پیش‌فرض (ایران)' : 'Default (Iran)'}</span>
            </button>
          </div>
        </div>

        {/* Searchable / Typeable Timezone Combobox */}
        <div className="relative" ref={tzContainerRef}>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
              <input
                type="text"
                value={tzQuery}
                onFocus={() => setIsTzDropdownOpen(true)}
                onChange={e => {
                  setTzQuery(e.target.value);
                  setTzError(null);
                  setIsTzDropdownOpen(true);
                }}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (tzQuery.trim()) {
                      const direct = resolveTimeZoneInput(tzQuery.trim());
                      if (direct) {
                        applyTimezoneSelection(direct);
                      } else if (filteredTimezones.length > 0) {
                        applyTimezoneSelection(filteredTimezones[0].id);
                      } else {
                        applyTimezoneSelection(tzQuery.trim());
                      }
                    }
                  }
                }}
                placeholder={
                  isPersian
                    ? 'جستجو یا تایپ منطقه زمانی (مثلاً: تهران، لندن، برلین، America/New_York یا +03:30)...'
                    : 'Search or type timezone (e.g. Tehran, London, America/New_York, +03:30)...'
                }
                className="w-full pr-9 pl-9 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
              />
              {tzQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setTzQuery('');
                    setTzError(null);
                  }}
                  className="absolute left-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                if (tzQuery.trim()) {
                  const direct = resolveTimeZoneInput(tzQuery.trim());
                  if (direct) {
                    applyTimezoneSelection(direct);
                  } else if (filteredTimezones.length === 1) {
                    applyTimezoneSelection(filteredTimezones[0].id);
                  } else {
                    applyTimezoneSelection(tzQuery.trim());
                  }
                } else {
                  setIsTzDropdownOpen(!isTzDropdownOpen);
                }
              }}
              className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer shrink-0"
            >
              {tzQuery.trim()
                ? (isPersian ? 'اعمال منطقه زمانی' : 'Apply Timezone')
                : (isPersian ? 'مشاهده لیست مناطق' : 'Browse Timezones')}
            </button>
          </div>

          {/* Searchable Dropdown List */}
          {isTzDropdownOpen && (
            <div className="absolute left-0 right-0 mt-1.5 z-50 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {tzQuery.trim() && resolveTimeZoneInput(tzQuery.trim()) && (
                <button
                  type="button"
                  onClick={() => applyTimezoneSelection(tzQuery.trim())}
                  className="w-full px-4 py-2.5 text-right hover:bg-blue-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2 bg-blue-50/40 dark:bg-blue-950/30 cursor-pointer"
                >
                  <div className="text-xs font-bold text-blue-700 dark:text-blue-300">
                    {isPersian ? `اعمال مستقیم: "${tzQuery.trim()}"` : `Apply direct: "${tzQuery.trim()}"`}
                  </div>
                  <span className="text-[11px] font-mono text-blue-600 dark:text-blue-400" dir="ltr">
                    {resolveTimeZoneInput(tzQuery.trim())}
                  </span>
                </button>
              )}

              {filteredTimezones.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-400 font-b-nazanin">
                  {isPersian
                    ? 'نتیجه‌ای یافت نشد. می‌توانید یک نام استاندارد IANA (مثل Asia/Tehran) یا اختلاف ساعت (مثل +03:30) تایپ و اعمال کنید.'
                    : 'No matches found. You can type a valid IANA zone or offset like +03:30.'}
                </div>
              ) : (
                filteredTimezones.map(item => {
                  const isSelected = item.id === selectedTimezone;
                  const offsetStr = formatOffsetMinutes(getTimeZoneOffsetMinutes(item.id, livePreviewTick));
                  const localTimeStr = getCurrentTimeHHMMSS(item.id).slice(0, 5);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => applyTimezoneSelection(item.id)}
                      className={`w-full px-4 py-2.5 text-right flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-200'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">
                          {isPersian ? item.labelFa : item.labelEn}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 truncate" dir="ltr">
                          {item.id}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0" dir="ltr">
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          {isPersian ? toPersianDigits(localTimeStr) : localTimeStr}
                        </span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {offsetStr}
                        </span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-blue-600" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Quick Preset Chips */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 ml-1">
            {isPersian ? 'انتخاب سریع:' : 'Quick select:'}
          </span>
          {[
            { id: 'Asia/Tehran', fa: 'تهران', en: 'Tehran' },
            { id: 'UTC', fa: 'UTC جهانی', en: 'UTC' },
            { id: 'Asia/Dubai', fa: 'دبی', en: 'Dubai' },
            { id: 'Europe/Istanbul', fa: 'استانبول', en: 'Istanbul' },
            { id: 'Europe/London', fa: 'لندن', en: 'London' },
            { id: 'Europe/Berlin', fa: 'برلین', en: 'Berlin' },
            { id: 'America/New_York', fa: 'نیویورک', en: 'New York' },
            { id: 'America/Toronto', fa: 'تورنتو', en: 'Toronto' }
          ].map(p => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyTimezoneSelection(p.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                selectedTimezone === p.id
                  ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              {isPersian ? p.fa : p.en}
            </button>
          ))}
        </div>

        {tzError && (
          <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold rounded-xl">
            {tzError}
          </div>
        )}

        {tzSavedMsg && (
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold rounded-xl flex items-center gap-2 animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {isPersian
                ? `منطقه زمانی به ${selectedTimezone} (${activeTzInfo.offset}) تغییر یافت و کل ساعت‌ها و تاریخ‌های برنامه به‌روزرسانی شدند.`
                : `Timezone updated to ${selectedTimezone} (${activeTzInfo.offset}) across the entire application.`}
            </span>
          </div>
        )}
      </div>

      {/* Admin-only System Configuration Sections */}
      {isAdmin && (
        <>
          {/* Section 0: Organization Name and Logo (Branding) */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100 pb-3 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-blue-600" />
          <span>{isPersian ? 'نام و لوگوی اختصاصی شرکت یا سازمان' : 'Corporate Identity & Branding'}</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          {/* Organization Name */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700">
              {isPersian ? 'نام شرکت / سازمان / موسسه' : 'Organization / Company Name'}
            </label>
            <input
              type="text"
              value={organizationName}
              onChange={e => setOrganizationName(e.target.value)}
              placeholder={isPersian ? 'در صورت خالی بودن، عبارت «نرم افزار ثبت تردد» نمایش می‌یابد' : 'Default: Attendance Tracking Software'}
              className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
            />
            <p className="text-[11px] text-slate-400 font-b-nazanin leading-relaxed">
              {isPersian
                ? 'تا زمانی که این فیلد تکمیل نشده باشد، در بالای منو، گزارشات و صفحه ورود عبارت «نرم افزار ثبت تردد» درج می‌گردد.'
                : 'Until configured, the software displays "Attendance Tracking Software" across all headers.'}
            </p>
          </div>

          {/* Organization Logo */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700">
              {isPersian ? 'لوگوی سازمانی (اختیاری)' : 'Corporate Logo (Optional)'}
            </label>

            <div className="flex items-center gap-4">
              {/* Preview */}
              <div className="w-20 h-20 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 flex items-center justify-center p-2 overflow-hidden shrink-0">
                {organizationLogo ? (
                  <img
                    src={organizationLogo}
                    alt="Uploaded Logo"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <div className="text-center p-1">
                    <ImageIcon className="w-6 h-6 text-slate-300 mx-auto" />
                    <span className="text-[9px] text-slate-400 font-b-nazanin block mt-1">
                      {isPersian ? 'تنظیم نشده' : 'No Logo'}
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/png, image/jpeg, image/svg+xml, image/webp"
                  onChange={handleLogoUpload}
                  className="hidden"
                />

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isPersian ? 'انتخاب تصویر لوگو' : 'Upload Logo'}</span>
                  </button>

                  {organizationLogo && (
                    <button
                      type="button"
                      onClick={handleRemoveLogo}
                      className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                      title={isPersian ? 'حذف لوگو' : 'Remove logo'}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <p className="text-[10px] text-slate-400 font-b-nazanin">
                  {isPersian
                    ? 'تا زمانی که لوگویی آپلود نشده باشد، هیچ آیکون یا لوگویی در منو، هدر و صفحه ورود نمایش داده نمی‌شود.'
                    : 'No logo will be rendered until explicitly uploaded.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Section: Comprehensive Custom Titles & Subtitles Management */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2">
              <Type className="w-4 h-4 text-indigo-600" />
              <span>{isPersian ? 'مدیریت و ویرایش کلیه عناوین و زیرعناوین سامانه' : 'Custom Titles & Subtitles Management'}</span>
            </h3>
            <p className="text-xs text-slate-500 font-b-nazanin mt-0.5">
              {isPersian
                ? 'مدیر می‌تواند تمامی عناوین صفحات، منوها، کارت‌ها و زیرعناوین را مطابق نیاز سازمان خود تغییر دهد.'
                : 'Modify and customize any fixed title, tab label, or subtitle throughout the platform.'}
            </p>
          </div>

          <div className="w-full sm:w-64">
            <input
              type="text"
              value={titleSearch}
              onChange={e => setTitleSearch(e.target.value)}
              placeholder={isPersian ? 'جستجو در عناوین...' : 'Search titles...'}
              className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
            />
          </div>
        </div>

        <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto pr-1">
          {filteredTitles.map(def => {
            const currentFa = customTitles[`${def.key}_fa`] ?? customTitles[def.key] ?? '';
            const currentEn = customTitles[`${def.key}_en`] ?? '';

            return (
              <div key={def.key} className="py-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-800">
                      {isPersian ? def.descriptionFa : def.descriptionEn}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-mono">
                      {def.key}
                    </span>
                  </div>

                  {(currentFa || currentEn) && (
                    <button
                      type="button"
                      onClick={() => handleResetSingleTitle(def.key)}
                      className="text-[11px] text-rose-600 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{isPersian ? 'بازگردانی به پیش‌فرض' : 'Reset'}</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      {isPersian ? 'عنوان فارسی سفارشی:' : 'Custom Persian Title:'}
                    </label>
                    <input
                      type="text"
                      value={currentFa}
                      onChange={e => handleTitleChange(`${def.key}_fa`, e.target.value)}
                      placeholder={def.defaultFa}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      {isPersian ? 'عنوان انگلیسی سفارشی (اختیاری):' : 'Custom English Title (Optional):'}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={currentEn}
                      onChange={e => handleTitleChange(`${def.key}_en`, e.target.value)}
                      placeholder={def.defaultEn}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Section 1: Color Themes */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2">
            <Palette className="w-4 h-4 text-blue-600" />
            <span>{t.themeColors}</span>
          </h3>

          <button
            type="button"
            onClick={handleResetColors}
            className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isPersian ? 'بازنشانی رنگ‌ها' : 'Reset Colors'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-3.5 border border-slate-200 rounded-xl space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              {t.primaryColor}
            </label>
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={primaryColor}
                onChange={e => handlePrimaryChange(e.target.value)}
                className="w-9 h-9 rounded-lg border border-slate-300 cursor-pointer p-0.5"
              />
              <span className="font-mono text-xs text-slate-600">{primaryColor}</span>
            </div>
          </div>

          <div className="p-3.5 border border-slate-200 rounded-xl space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              {t.secondaryColor}
            </label>
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={secondaryColor}
                onChange={e => handleSecondaryChange(e.target.value)}
                className="w-9 h-9 rounded-lg border border-slate-300 cursor-pointer p-0.5"
              />
              <span className="font-mono text-xs text-slate-600">{secondaryColor}</span>
            </div>
          </div>

          <div className="p-3.5 border border-slate-200 rounded-xl space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              {t.accentColor}
            </label>
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={accentColor}
                onChange={e => handleAccentChange(e.target.value)}
                className="w-9 h-9 rounded-lg border border-slate-300 cursor-pointer p-0.5"
              />
              <span className="font-mono text-xs text-slate-600">{accentColor}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Section 2: Security & Password Expiry */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <h3 className="font-bold text-sm text-slate-800 pb-3 border-b border-slate-100 flex items-center gap-2">
          <Clock className="w-4 h-4 text-amber-600" />
          <span>{t.tempPasswordExpiry}</span>
        </h3>

        <div className="max-w-md space-y-2">
          <label className="block text-xs font-semibold text-slate-700">
            {isPersian
              ? 'مدت زمان اعتبار رمزهای عبور یکبارمصرف یا موقت (دقیقه)'
              : 'Temporary password validity (Minutes)'}
          </label>
          <input
            type="number"
            min={5}
            max={1440}
            value={tempExpiry}
            onChange={e => setTempExpiry(Number(e.target.value))}
            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
          />
          <p className="text-[11px] text-slate-400 font-b-nazanin leading-relaxed">
            {isPersian
              ? 'پس از این بازه، رمزهای موقت صادرشده توسط مدیر منقضی می‌شوند و کاربر باید رمز جدید درخواست کند.'
              : 'Temporary credentials generated by admin expire after this duration.'}
          </p>
        </div>
      </div>

      {/* Section 3 & 4: Bilingual Leave & Special Types */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Section 3: Bilingual Leave Types Management */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2">
              <CalendarCheck className="w-4 h-4 text-emerald-600" />
              <span>{t.leaveTypesManagement}</span>
            </h3>
            <span className="text-[10px] text-slate-400 font-b-nazanin">
              {leaveTypes.length} {isPersian ? 'نوع تعریف‌شده' : 'types'}
            </span>
          </div>

          <div className="space-y-2 bg-slate-50/70 p-3 rounded-xl border border-slate-200">
            <input
              type="text"
              value={newLeaveTitleFa}
              onChange={e => setNewLeaveTitleFa(e.target.value)}
              placeholder={isPersian ? 'عنوان فارسی نوع مرخصی (اجباری)...' : 'Persian title (Required)...'}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs focus:outline-hidden"
            />
            <div className="flex gap-2">
              <input
                type="text"
                dir="ltr"
                value={newLeaveTitleEn}
                onChange={e => setNewLeaveTitleEn(e.target.value)}
                placeholder={isPersian ? 'عنوان انگلیسی (اختیاری): Sick Leave...' : 'English title (Optional)...'}
                className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono focus:outline-hidden"
              />
              <button
                type="button"
                onClick={handleAddLeaveType}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isPersian ? 'افزودن' : 'Add'}</span>
              </button>
            </div>
            <p className="text-[10px] text-slate-400 font-b-nazanin">
              {isPersian
                ? 'در صورتی که عنوان انگلیسی وارد شود، در حالت زبان انگلیسی نمایش داده خواهد شد؛ در غیر اینصورت عنوان فارسی نمایش داده می‌شود.'
                : 'English title will be shown when system language is English, falling back to Persian.'}
            </p>
          </div>

          <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
            {leaveTypes.map(lt => (
              <div key={lt.id} className="py-2.5 flex items-center justify-between text-xs">
                <div className="space-y-0.5">
                  <div className="font-semibold text-slate-800">{lt.titleFa}</div>
                  {lt.titleEn && (
                    <div className="text-[10px] font-mono text-slate-500" dir="ltr">
                      {lt.titleEn}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveLeaveType(lt.id)}
                  className="p-1 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                  title={isPersian ? 'حذف نوع مرخصی' : 'Delete'}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Section 4: Bilingual Special Work Types Management */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2">
              <Zap className="w-4 h-4 text-rose-600" />
              <span>{t.specialWorkTypesManagement}</span>
            </h3>
            <span className="text-[10px] text-slate-400 font-b-nazanin">
              {specialWorkTypes.length} {isPersian ? 'نوع تعریف‌شده' : 'types'}
            </span>
          </div>

          <div className="space-y-2 bg-slate-50/70 p-3 rounded-xl border border-slate-200">
            <input
              type="text"
              value={newSpecialTitleFa}
              onChange={e => setNewSpecialTitleFa(e.target.value)}
              placeholder={isPersian ? 'عنوان فارسی کارکرد خاص (اجباری)...' : 'Persian title (Required)...'}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs focus:outline-hidden"
            />
            <div className="flex gap-2">
              <input
                type="text"
                dir="ltr"
                value={newSpecialTitleEn}
                onChange={e => setNewSpecialTitleEn(e.target.value)}
                placeholder={isPersian ? 'عنوان انگلیسی (اختیاری): Power Outage...' : 'English title (Optional)...'}
                className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono focus:outline-hidden"
              />
              <button
                type="button"
                onClick={handleAddSpecialType}
                className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isPersian ? 'افزودن' : 'Add'}</span>
              </button>
            </div>
            <p className="text-[10px] text-slate-400 font-b-nazanin">
              {isPersian
                ? 'در صورتی که عنوان انگلیسی وارد شود، در حالت زبان انگلیسی نمایش داده خواهد شد؛ در غیر اینصورت عنوان فارسی نمایش داده می‌شود.'
                : 'English title will be shown when system language is English, falling back to Persian.'}
            </p>
          </div>

          <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
            {specialWorkTypes.map(st => (
              <div key={st.id} className="py-2.5 flex items-center justify-between text-xs">
                <div className="space-y-0.5">
                  <div className="font-semibold text-slate-800">{st.titleFa}</div>
                  {st.titleEn && (
                    <div className="text-[10px] font-mono text-slate-500" dir="ltr">
                      {st.titleEn}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveSpecialType(st.id)}
                  className="p-1 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                  title={isPersian ? 'حذف نوع کارکرد خاص' : 'Delete'}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Admin Work Hours & Monthly Working Calendar */}
      {(() => {
        const JALALI_MONTH_NAMES = isPersian
          ? ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند']
          : ['Farvardin', 'Ordibehesht', 'Khordad', 'Tir', 'Mordad', 'Shahrivar', 'Mehr', 'Aban', 'Azar', 'Dey', 'Bahman', 'Esfand'];
        const WEEKDAYS_LIST = [
          { jsDay: 6, fa: 'شنبه', shortFa: 'ش', en: 'Sat' },
          { jsDay: 0, fa: 'یکشنبه', shortFa: 'ی', en: 'Sun' },
          { jsDay: 1, fa: 'دوشنبه', shortFa: 'د', en: 'Mon' },
          { jsDay: 2, fa: 'سه‌شنبه', shortFa: 'س', en: 'Tue' },
          { jsDay: 3, fa: 'چهارشنبه', shortFa: 'چ', en: 'Wed' },
          { jsDay: 4, fa: 'پنج‌شنبه', shortFa: 'پ', en: 'Thu' },
          { jsDay: 5, fa: 'جمعه', shortFa: 'ج', en: 'Fri' }
        ];
        const ym = `${calendarMonth.year}/${String(calendarMonth.month).padStart(2, '0')}`;
        const firstDayJs = getJalaliJsDayIndex(`${ym}/01`);
        const leadingBlanks = firstDayJs >= 0 ? (firstDayJs + 1) % 7 : 0;
        const daysInMonth = getDaysInJalaliMonth(calendarMonth.year, calendarMonth.month);
        const scheduleDraft = { dailyWorkHours, weekendDays, nonWorkingDates, customWorkingDates };
        const monthSummary = getMonthWorkingSummary(calendarMonth.year, calendarMonth.month, scheduleDraft);
        const holidayDaysCount = daysInMonth - monthSummary.workingDaysCount;
        const todayJalali = getTodayJalali();

        const handlePrevMonth = () => {
          setCalendarMonth(prev => (prev.month === 1 ? { year: prev.year - 1, month: 12 } : { year: prev.year, month: prev.month - 1 }));
        };
        const handleNextMonth = () => {
          setCalendarMonth(prev => (prev.month === 12 ? { year: prev.year + 1, month: 1 } : { year: prev.year, month: prev.month + 1 }));
        };
        const handleToggleWeekendDay = (jsDay: number) => {
          setWeekendDays(prev => (prev.includes(jsDay) ? prev.filter(d => d !== jsDay) : [...prev, jsDay]));
        };
        const handleToggleCalendarDate = (dateStr: string) => {
          const jsDay = getJalaliJsDayIndex(dateStr);
          const isDefaultWeekend = weekendDays.includes(jsDay);
          const currentlyWorking = isWorkingDay(dateStr, scheduleDraft);
          if (currentlyWorking) {
            setCustomWorkingDates(prev => prev.filter(d => d !== dateStr));
            if (!isDefaultWeekend) {
              setNonWorkingDates(prev => (prev.includes(dateStr) ? prev : [...prev, dateStr]));
            }
          } else {
            setNonWorkingDates(prev => prev.filter(d => d !== dateStr));
            if (isDefaultWeekend) {
              setCustomWorkingDates(prev => (prev.includes(dateStr) ? prev : [...prev, dateStr]));
            }
          }
        };
        const handleSaveWorkScheduleOnly = () => {
          const updated: SystemSettings = {
            ...settings,
            organizationName: organizationName.trim(),
            organizationLogo,
            primaryColor,
            secondaryColor,
            accentColor,
            tempPasswordExpiryMinutes: Number(tempExpiry) || 60,
            leaveTypes,
            specialWorkTypes,
            customTitles,
            dailyWorkHours: Number(dailyWorkHours) >= 0 ? Number(dailyWorkHours) : 8,
            weekendDays,
            nonWorkingDates,
            customWorkingDates
          };
          StorageService.saveSettings(updated);
          setSettings(updated);
          StorageService.addLog('UPDATE_WORK_CALENDAR', 'ساعت کاری روزانه و تقویم روزهای کاری ماه به‌روزرسانی شد.');
          setWorkScheduleSaved(true);
          setTimeout(() => setWorkScheduleSaved(false), 3000);
        };

        return (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {isPersian ? 'ساعت کاری روزانه و تقویم روزهای کاری' : 'Daily Work Hours & Working Calendar'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {isPersian
                      ? 'ساعت موظف هر روز کاری را مشخص کنید و روی هر روز از تقویم کلیک کنید تا از روزهای کاری حذف (قرمز) یا به آن اضافه شود.'
                      : 'Configure expected hours per working day and click dates on the calendar to mark company holidays (red) or working days.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSaveWorkScheduleOnly}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white shadow-xs transition-all cursor-pointer"
                style={{ backgroundColor: primaryColor }}
              >
                {workScheduleSaved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                <span>
                  {workScheduleSaved
                    ? (isPersian ? 'تقویم ذخیره شد' : 'Calendar Saved')
                    : (isPersian ? 'ذخیره تقویم کاری' : 'Save Calendar')}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Daily Hours & Weekly Off Days */}
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <label className="block text-xs font-bold text-slate-700">
                    {isPersian ? 'ساعت موظف هر روز کاری (ساعت)' : 'Required Hours per Working Day'}
                  </label>
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                    <input
                      type="number"
                      min="0"
                      max="24"
                      step="0.25"
                      value={dailyWorkHours}
                      onChange={e => setDailyWorkHours(Math.max(0, Math.min(24, Number(e.target.value) || 0)))}
                      className="w-full px-3 py-2 text-sm font-mono font-bold border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      dir="ltr"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {isPersian
                      ? `معادل ${toPersianDigits(formatMinutes(Math.round((dailyWorkHours || 0) * 60), true))} در روز`
                      : `Equals ${formatMinutes(Math.round((dailyWorkHours || 0) * 60), false)} per day`}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <label className="block text-xs font-bold text-slate-700">
                    {isPersian ? 'روزهای تعطیل هفتگی پیش‌فرض' : 'Default Weekly Off Days'}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {WEEKDAYS_LIST.map(wd => {
                      const isOff = weekendDays.includes(wd.jsDay);
                      return (
                        <button
                          key={wd.jsDay}
                          type="button"
                          onClick={() => handleToggleWeekendDay(wd.jsDay)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                            isOff
                              ? 'bg-red-50 border-red-300 text-red-700'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {isPersian ? wd.fa : wd.en}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Selected Month Summary */}
                <div className="p-4 rounded-xl border border-blue-100 bg-blue-50 space-y-2 text-xs">
                  <div className="font-bold text-blue-900">
                    {isPersian
                      ? `خلاصه ${JALALI_MONTH_NAMES[calendarMonth.month - 1]} ${toPersianDigits(calendarMonth.year)}`
                      : `${JALALI_MONTH_NAMES[calendarMonth.month - 1]} ${calendarMonth.year} Summary`}
                  </div>
                  <div className="flex items-center justify-between text-slate-700">
                    <span>{isPersian ? 'تعداد روز کاری:' : 'Working days:'}</span>
                    <span className="font-bold text-emerald-700">
                      {isPersian ? `${toPersianDigits(monthSummary.workingDaysCount)} روز` : `${monthSummary.workingDaysCount} days`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-700">
                    <span>{isPersian ? 'تعطیل / حذف‌شده:' : 'Non-working days:'}</span>
                    <span className="font-bold text-red-700">
                      {isPersian ? `${toPersianDigits(holidayDaysCount)} روز` : `${holidayDaysCount} days`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-900 pt-1.5 border-t border-blue-200">
                    <span className="font-bold">{isPersian ? 'جمع ساعت موظف ماه:' : 'Total Required Hours:'}</span>
                    <span className="font-bold text-blue-800">
                      {formatMinutes(monthSummary.expectedMinutes, isPersian)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Interactive Jalali Monthly Calendar */}
              <div className="lg:col-span-2 p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={handlePrevMonth}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
                    title={isPersian ? 'ماه قبل' : 'Previous month'}
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <div className="text-sm font-bold text-slate-800">
                    {JALALI_MONTH_NAMES[calendarMonth.month - 1]}{' '}
                    {isPersian ? toPersianDigits(calendarMonth.year) : calendarMonth.year}
                  </div>
                  <button
                    type="button"
                    onClick={handleNextMonth}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
                    title={isPersian ? 'ماه بعد' : 'Next month'}
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>

                {/* Weekday Headers */}
                <div className="grid grid-cols-7 gap-1.5 text-center">
                  {WEEKDAYS_LIST.map(wd => (
                    <div key={wd.jsDay} className="text-[11px] font-bold text-slate-500 py-1">
                      {isPersian ? wd.shortFa : wd.en}
                    </div>
                  ))}
                </div>

                {/* Calendar Days Grid */}
                <div className="grid grid-cols-7 gap-1.5">
                  {Array.from({ length: leadingBlanks }).map((_, idx) => (
                    <div key={`blank-${idx}`} className="h-12" />
                  ))}
                  {Array.from({ length: daysInMonth }).map((_, idx) => {
                    const dayNum = idx + 1;
                    const dateStr = `${ym}/${String(dayNum).padStart(2, '0')}`;
                    const working = isWorkingDay(dateStr, scheduleDraft);
                    const isToday = dateStr === todayJalali;
                    const isRemovedCompanyHoliday = !working && nonWorkingDates.includes(dateStr);

                    return (
                      <button
                        key={dateStr}
                        type="button"
                        onClick={() => handleToggleCalendarDate(dateStr)}
                        title={
                          isPersian
                            ? `${dateStr} — ${working ? 'روز کاری (کلیک برای حذف/تعطیلی)' : 'غیرکاری (کلیک برای تبدیل به روز کاری)'}`
                            : `${dateStr} — ${working ? 'Working day (click to remove)' : 'Non-working (click to enable)'}`
                        }
                        className={`h-12 rounded-xl border flex flex-col items-center justify-center transition-all cursor-pointer relative ${
                          working
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                            : 'bg-red-50 border-red-300 text-red-700 hover:bg-red-100'
                        } ${isToday ? 'ring-2 ring-blue-500' : ''}`}
                      >
                        <span
                          className="text-xs font-bold"
                          style={!working ? { textDecoration: 'line-through' } : undefined}
                        >
                          {isPersian ? toPersianDigits(dayNum) : dayNum}
                        </span>
                        <span className="text-[9px] font-medium opacity-80">
                          {working
                            ? (isPersian ? `${toPersianDigits(dailyWorkHours)}س` : `${dailyWorkHours}h`)
                            : isRemovedCompanyHoliday
                              ? (isPersian ? 'حذف' : 'Off')
                              : (isPersian ? 'تعطیل' : 'Off')}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-2 text-[11px] text-slate-600">
                  <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-emerald-50 border border-emerald-200 inline-block" />
                    <span>{isPersian ? 'روز کاری' : 'Working day'}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-red-50 border border-red-300 inline-block" />
                    <span>{isPersian ? 'تعطیل / حذف‌شده از روز کاری' : 'Holiday / Removed'}</span>
                  </div>
                  <span className="text-slate-400">
                    {isPersian ? '(با کلیک روی هر روز وضعیت آن تغییر می‌کند)' : '(Click any day to toggle)'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
        </>
      )}
    </div>
  );
};
