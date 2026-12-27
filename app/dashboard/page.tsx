'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/ui/Toast';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useServerTime } from '../hooks/useServerTime';
import { getBrowserLocation } from '@/lib/browser-geolocation';
import { todayDatePKT } from '@/lib/pkt-display';

const TZ = 'America/New_York';
function tzHours(d: Date) { return parseInt(d.toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: TZ })); }
function tzMinutes(d: Date) { return parseInt(d.toLocaleString('en-US', { minute: 'numeric', timeZone: TZ })); }
function tzSeconds(d: Date) { return parseInt(d.toLocaleString('en-US', { second: 'numeric', timeZone: TZ })); }
interface TodayRosterRow {
  id: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
  profileImage?: string | null;
  department: string;
  shiftName?: string | null;
  shiftStart?: string | null;
  status: string;
  isLate: boolean;
  lateMinutes: number;
  checkIn?: string | null;
  checkOut?: string | null;
  workLocation?: string | null;
  autoPresent: boolean;
}

interface DepartmentStat {
  department: string;
  totalEmployees: number;
  presentToday: number;
}

interface DashboardStats {
  totalEmployees?: number;
  activeToday?: number;
  lateToday?: number;
  absentToday?: number;
  notInToday?: number;
  notStartedToday?: number;
  halfDayToday?: number;
  onLeave?: number;
  pendingApprovals?: number;
  pendingCorrections?: number;
  todayRoster?: TodayRosterRow[];
  departmentStats?: DepartmentStat[];
  recentActivities?: { id: string; action: string; createdAt: string; user?: { email: string } }[];
  upcomingHolidays?: { id: string; name: string; date: string }[];
  todaysBirthdays?: { id: string; firstName: string; lastName: string }[];
  todayDate?: string;
}

interface Shift {
  name: string;
  startTime: string;
  endTime: string;
  standardWorkHours?: number;
  workDays?: number[];
}

interface AttendanceStatus {
  isCheckedIn: boolean;
  isCheckedOut: boolean;
  checkInTime?: string;
  checkOutTime?: string;
  isOnBreak: boolean;
  breakStartTime?: string;
  totalBreakMinutes: number;
  currentWorkMinutes: number;
  attendanceRecordStatus?: string;
  workHours?: number;
  isLate?: boolean;
  lateMinutes?: number;
  shift?: Shift;
  canCheckInAgain?: boolean;
  remainingGapMinutes?: number;
  minCheckInGap?: number;
  attendanceDate?: string;
}

interface MonthlyStats {
  present: number;
  halfDay: number;
  late: number;
  absent: number;
  onLeave: number;
  workedHours: number;
  weekdayHolidays: number;
  weekdayHolidaysToDate: number;
}

export default function DashboardPage() {
  const { user, token } = useAuth();
  const toast = useToast();
  const [stats, setStats] = useState<DashboardStats>({});
  const [attendanceStatus, setAttendanceStatus] = useState<AttendanceStatus>({
    isCheckedIn: false, isCheckedOut: false, isOnBreak: false, totalBreakMinutes: 0, currentWorkMinutes: 0,
  });
  const [monthlyStats, setMonthlyStats] = useState<MonthlyStats>({ present: 0, halfDay: 0, late: 0, absent: 0, onLeave: 0, workedHours: 0, weekdayHolidays: 0, weekdayHolidaysToDate: 0 });
  const [recentRecords, setRecentRecords] = useState<Array<{ date: string; status: string; checkIn?: string; checkOut?: string; workHours?: number; isLate?: boolean; lateMinutes?: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [rosterQuery, setRosterQuery] = useState('');
  const [rosterFilter, setRosterFilter] = useState<'ALL' | 'PRESENT' | 'LATE' | 'ON_LEAVE' | 'ABSENT'>('ALL');
  const [liveAt, setLiveAt] = useState<Date | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [refreshLoading, setRefreshLoading] = useState(false);
  const [checkInLocation, setCheckInLocation] = useState<'OFFICE' | 'REMOTE' | 'HYBRID'>('OFFICE');
  const [geofencingEnabled, setGeofencingEnabled] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());
  const serverTime = useServerTime();
  const [workTimer, setWorkTimer] = useState('00:00:00');
  const [breakTimer, setBreakTimer] = useState('00:00');
  const workTimerRef = useRef<NodeJS.Timeout | null>(null);
  const breakTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Confirmation dialog
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean; title: string; message: string;
    variant: 'danger' | 'warning' | 'info' | 'success';
    confirmText: string; onConfirm: () => void;
  }>({ open: false, title: '', message: '', variant: 'info', confirmText: 'Confirm', onConfirm: () => {} });

  const openConfirm = (opts: Omit<typeof confirmDialog, 'open'>) => setConfirmDialog({ ...opts, open: true });
  const closeConfirm = () => setConfirmDialog(prev => ({ ...prev, open: false }));

  const isAdmin = user?.role === 'ADMIN' || user?.role === 'HR' || user?.role === 'MANAGER';

  useEffect(() => {
    setCurrentTime(serverTime);
  }, [serverTime]);

  const fetchDashboardData = useCallback(async () => {
    try {
      const endpoint = user?.role === 'EMPLOYEE' ? '/api/dashboard/employee' : '/api/dashboard/admin';
      const res = await fetch(endpoint, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        const json = await res.json();
        const data = json.data || json;
        if (data.stats) {
          setStats({
            totalEmployees: data.stats.totalEmployees,
            activeToday: data.stats.presentToday,
            lateToday: data.stats.lateToday,
            absentToday: data.stats.absentToday,
            notInToday: data.stats.notInToday,
            notStartedToday: data.stats.notStartedToday,
            halfDayToday: data.stats.halfDayToday,
            onLeave: data.stats.onLeaveToday,
            pendingApprovals: data.pendingApprovals?.leaveRequests || 0,
            pendingCorrections: data.pendingApprovals?.correctionRequests || 0,
            todayRoster: data.todayRoster || [],
            departmentStats: data.departmentStats || [],
            recentActivities: data.recentActivities,
            upcomingHolidays: data.upcomingHolidays,
            todaysBirthdays: data.upcomingBirthdays,
            todayDate: data.stats.todayDate,
          });
          setLiveAt(new Date());
        } else {
          setStats({ ...data });
        }
      }
    } catch (error) {
      console.error('Failed to fetch dashboard:', error);
    }
  }, [user?.role, token]);

  const fetchAttendanceStatus = useCallback(async () => {
    if (!user?.employee) return;
    try {
      const res = await fetch('/api/attendance/status', { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        const result = await res.json();
        const data = result.data || result;
        const isCheckedIn = data.status === 'CHECKED_IN';
        const isCheckedOut = data.status === 'CHECKED_OUT';
        const activeBreak = data.breaks?.find((b: { endTime?: string }) => !b.endTime);
        setAttendanceStatus({
          isCheckedIn, isCheckedOut,
          checkInTime: data.checkIn, checkOutTime: data.checkOut,
          isOnBreak: data.isOnBreak || !!activeBreak,
          breakStartTime: activeBreak?.startTime,
          totalBreakMinutes: data.totalBreakMinutes || 0,
          currentWorkMinutes: data.currentWorkMinutes || 0,
          workHours: data.workHours,
          isLate: data.isLate, lateMinutes: data.lateMinutes,
          shift: data.shift,
          canCheckInAgain: data.canCheckInAgain,
          remainingGapMinutes: data.remainingGapMinutes,
          minCheckInGap: data.minCheckInGap,
          attendanceDate: data.attendanceDate,
          attendanceRecordStatus: data.attendanceRecordStatus,
        });
      }
    } catch (error) {
      console.error('Failed to fetch attendance:', error);
    }
  }, [token, user?.employee]);

  const fetchMonthlyStats = useCallback(async () => {
    if (!user?.employee || !token) return;
    try {
      const now = new Date();
      const startDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      const endDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      const empId = user.employee.id;
      const res = await fetch(`/api/attendance?startDate=${startDate}&endDate=${endDate}&employeeId=${empId}&limit=100`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const result = await res.json();
        const records = result.data || result.records || result.attendance || [];
        const arr = Array.isArray(records) ? records : [];
        const workedFromStats = Number(result.stats?.totalHours);
        const todayKey = todayDatePKT();
        const weekdayHolidayDates = arr.filter((r: { status: string; date: string }) => {
          if (r.status !== 'HOLIDAY') return false;
          const key = r.date.length > 10 ? r.date.substring(0, 10) : r.date;
          const weekday = new Date(`${key}T12:00:00`).getDay();
          return weekday !== 0 && weekday !== 6;
        }).map((r: { date: string }) => (r.date.length > 10 ? r.date.substring(0, 10) : r.date));
        setMonthlyStats({
          present: arr.filter((r: { status: string }) => r.status === 'PRESENT').length,
          halfDay: arr.filter((r: { status: string }) => r.status === 'HALF_DAY').length,
          late: arr.filter((r: { isLate?: boolean }) => r.isLate).length,
          absent: arr.filter((r: { status: string }) => r.status === 'ABSENT').length,
          onLeave: arr.filter((r: { status: string }) => r.status === 'ON_LEAVE').length,
          workedHours: Number.isFinite(workedFromStats)
            ? workedFromStats
            : arr.reduce((sum: number, r: { workHours?: number }) => sum + (Number(r.workHours) || 0), 0),
          weekdayHolidays: weekdayHolidayDates.length,
          weekdayHolidaysToDate: weekdayHolidayDates.filter((key: string) => key <= todayKey).length,
        });
        // Store last 5 days (most recent first)
        const today = todayDatePKT();
        const last5 = arr
          .filter((r: { date: string }) => (r.date.length > 10 ? r.date.substring(0, 10) : r.date) <= today)
          .sort((a: { date: string }, b: { date: string }) => b.date.localeCompare(a.date))
          .slice(0, 5);
        setRecentRecords(last5);
      }
    } catch { /* */ }
  }, [token, user?.employee]);

  const fetchGeofenceSettings = useCallback(async () => {
    if (!token || !user?.employee) return;
    try {
      const res = await fetch('/api/settings/geofence', { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        const data = await res.json();
        setGeofencingEnabled(!!data.data?.geofencingEnabled);
      }
    } catch {
      /* optional */
    }
  }, [token, user?.employee]);

  const handleRefresh = async () => {
    if (refreshLoading || !token) return;
    setRefreshLoading(true);
    try {
      await Promise.all([
        fetchDashboardData(),
        fetchAttendanceStatus(),
        fetchMonthlyStats(),
        fetchGeofenceSettings(),
      ]);
      toast.success('Dashboard updated');
    } catch {
      toast.error('Failed to refresh dashboard');
    } finally {
      setRefreshLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      Promise.all([fetchDashboardData(), fetchAttendanceStatus(), fetchMonthlyStats(), fetchGeofenceSettings()])
        .finally(() => setLoading(false));

      // Auto-check probation/notice period expiry for admin/HR
      if (user?.role === 'ADMIN' || user?.role === 'HR') {
        fetch('/api/employees/check-periods', {
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => {});
      }
    }
  }, [token, fetchDashboardData, fetchAttendanceStatus, fetchMonthlyStats, fetchGeofenceSettings]);

  useEffect(() => {
    if (!token || user?.role === 'EMPLOYEE') return;
    const timer = setInterval(() => { fetchDashboardData(); }, 30000);
    return () => clearInterval(timer);
  }, [token, user?.role, fetchDashboardData]);

  // Refresh attendance status every 60s when checked out (to update countdown)
  useEffect(() => {
    if (attendanceStatus.isCheckedOut && !attendanceStatus.canCheckInAgain) {
      const interval = setInterval(() => fetchAttendanceStatus(), 60000);
      return () => clearInterval(interval);
    }
  }, [attendanceStatus.isCheckedOut, attendanceStatus.canCheckInAgain, fetchAttendanceStatus]);

  // Work timer
  useEffect(() => {
    if (workTimerRef.current) clearInterval(workTimerRef.current);
    if (attendanceStatus.isCheckedIn && attendanceStatus.checkInTime && !attendanceStatus.isCheckedOut) {
      const updateWorkTimer = () => {
        const checkIn = new Date(attendanceStatus.checkInTime!);
        const now = new Date();
        let diff = Math.floor((now.getTime() - checkIn.getTime()) / 1000);
        diff -= (attendanceStatus.totalBreakMinutes || 0) * 60;
        if (attendanceStatus.isOnBreak && attendanceStatus.breakStartTime) {
          const bs = new Date(attendanceStatus.breakStartTime);
          diff -= Math.floor((now.getTime() - bs.getTime()) / 1000);
        }
        if (diff < 0) diff = 0;
        setWorkTimer(
          `${Math.floor(diff / 3600).toString().padStart(2, '0')}:${Math.floor((diff % 3600) / 60).toString().padStart(2, '0')}:${(diff % 60).toString().padStart(2, '0')}`
        );
      };
      updateWorkTimer();
      workTimerRef.current = setInterval(updateWorkTimer, 1000);
    } else if (attendanceStatus.isCheckedOut && attendanceStatus.workHours) {
      const ts = Math.round(attendanceStatus.workHours * 3600);
      setWorkTimer(`${Math.floor(ts / 3600).toString().padStart(2, '0')}:${Math.floor((ts % 3600) / 60).toString().padStart(2, '0')}:${(ts % 60).toString().padStart(2, '0')}`);
    } else {
      setWorkTimer('00:00:00');
    }
    return () => { if (workTimerRef.current) clearInterval(workTimerRef.current); };
  }, [attendanceStatus]);

  // Break timer
  useEffect(() => {
    if (breakTimerRef.current) clearInterval(breakTimerRef.current);
    if (attendanceStatus.isOnBreak && attendanceStatus.breakStartTime) {
      const update = () => {
        const bs = new Date(attendanceStatus.breakStartTime!);
        const diff = Math.floor((new Date().getTime() - bs.getTime()) / 1000);
        setBreakTimer(`${Math.floor(diff / 60).toString().padStart(2, '0')}:${(diff % 60).toString().padStart(2, '0')}`);
      };
      update();
      breakTimerRef.current = setInterval(update, 1000);
    } else {
      setBreakTimer('00:00');
    }
    return () => { if (breakTimerRef.current) clearInterval(breakTimerRef.current); };
  }, [attendanceStatus.isOnBreak, attendanceStatus.breakStartTime]);

  /* ─── Actions ─── */
  const handleCheckInClick = () => {
    openConfirm({ title: 'Confirm Check In', message: 'Are you sure you want to check in now?', variant: 'success', confirmText: 'Check In', onConfirm: handleCheckIn });
  };
  const handleCheckOutClick = () => {
    openConfirm({ title: 'Confirm Check Out', message: 'Are you sure you want to check out? Make sure you have completed your work.', variant: 'danger', confirmText: 'Check Out', onConfirm: handleCheckOut });
  };

  const handleCheckIn = async () => {
    closeConfirm();
    setActionLoading(true);
    try {
      let payload: Record<string, unknown> = { workLocation: checkInLocation };

      if (checkInLocation === 'OFFICE' && geofencingEnabled) {
        try {
          const location = await getBrowserLocation();
          payload = { ...payload, latitude: location.latitude, longitude: location.longitude };
        } catch (err) {
          toast.error(err instanceof Error ? err.message : 'Location required for office check-in');
          return;
        }
      }

      const res = await fetch('/api/attendance/check-in', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(payload) });
      const data = await res.json();
      if (res.ok) { toast.success(data.message || 'Checked in!'); fetchAttendanceStatus(); fetchMonthlyStats(); }
      else toast.error(data.error || 'Check-in failed');
    } catch { toast.error('Failed to check in.'); } finally { setActionLoading(false); }
  };

  const handleCheckOut = async () => {
    closeConfirm();
    setActionLoading(true);
    try {
      const res = await fetch('/api/attendance/check-out', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` } });
      const data = await res.json();
      if (res.ok) {
        if (data.checkoutMissing) {
          toast.error(data.message || 'Checkout marked as MISSED. Contact HR to correct.');
        } else {
          toast.success(data.message || 'Checked out!');
        }
        fetchAttendanceStatus(); fetchMonthlyStats();
      }
      else toast.error(data.error || 'Check-out failed');
    } catch { toast.error('Failed to check out.'); } finally { setActionLoading(false); }
  };

  const handleStartBreak = async () => {
    closeConfirm();
    setActionLoading(true);
    try {
      const res = await fetch('/api/attendance/break/start', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` } });
      const data = await res.json();
      if (res.ok) { toast.success('Break started'); fetchAttendanceStatus(); }
      else toast.error(data.error || 'Failed');
    } catch { toast.error('Failed'); } finally { setActionLoading(false); }
  };

  const handleEndBreak = async () => {
    closeConfirm();
    setActionLoading(true);
    try {
      const res = await fetch('/api/attendance/break/end', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` } });
      const data = await res.json();
      if (res.ok) { toast.success(data.message || 'Break ended'); fetchAttendanceStatus(); }
      else toast.error(data.error || 'Failed');
    } catch { toast.error('Failed'); } finally { setActionLoading(false); }
  };

  if (loading) {
    return (
      <div className="p-6" suppressHydrationWarning>
        <div className="max-w-7xl mx-auto space-y-6">
          <div className="h-8 w-48 bg-slate-100 rounded-lg animate-pulse" />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 h-64 bg-slate-100 rounded-2xl animate-pulse" />
            <div className="h-64 bg-slate-100 rounded-2xl animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  /* ═══════════════ EMPLOYEE DASHBOARD ═══════════════ */

  // Clock hand angles
  const hours = tzHours(currentTime);
  const mins = tzMinutes(currentTime);
  const secs = tzSeconds(currentTime);
  const secAngle = secs * 6;
  const minAngle = mins * 6 + secs * 0.1;
  const hourAngle = (hours % 12) * 30 + mins * 0.5;

  if (!isAdmin) {
    return (
      <div className="space-y-6" suppressHydrationWarning>

        <EmployeeWelcome
          name={[user?.employee?.firstName, user?.employee?.lastName].filter(Boolean).join(' ') || 'Employee'}
        />

        <div className="@container">
        <div className="grid grid-cols-1 items-stretch gap-5 @min-[42rem]:grid-cols-2">
        {/* ── Tracker Card ── */}
        <div className="h-full">
            <div className="@container relative flex h-full flex-col overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white shadow-2xl">
              {/* Background decorations */}
              <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <div className="absolute -top-24 -right-24 w-72 h-72 bg-emerald-500/10 rounded-full blur-3xl" />
                <div className="absolute -bottom-32 -left-32 w-80 h-80 bg-teal-500/10 rounded-full blur-3xl" />
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-emerald-500/5 rounded-full blur-3xl" />
              </div>

              <div className="relative z-10 flex h-full flex-col p-6 sm:p-7">
                {/* Clock + Status Row */}
                <div className="mb-5 flex flex-col items-center gap-5 text-center @min-[32rem]:flex-row @min-[32rem]:text-left">

                  {/* Analog Clock */}
                  <div className="flex-shrink-0" suppressHydrationWarning>
                    <div className="relative h-52 w-52 sm:h-60 sm:w-60">
                      <svg viewBox="0 0 200 200" className="w-full h-full drop-shadow-2xl">
                        {/* Outer ring */}
                        <circle cx="100" cy="100" r="96" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="2" />
                        {/* Clock face */}
                        <circle cx="100" cy="100" r="90" fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
                        {/* Inner glow ring */}
                        <circle cx="100" cy="100" r="88" fill="none" stroke="url(#clockGlow)" strokeWidth="2" />
                        <defs>
                          <linearGradient id="clockGlow" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stopColor="#34d399" stopOpacity="0.6" />
                            <stop offset="50%" stopColor="#2dd4bf" stopOpacity="0.3" />
                            <stop offset="100%" stopColor="#34d399" stopOpacity="0.6" />
                          </linearGradient>
                        </defs>
                        {/* Hour markers */}
                        {[...Array(12)].map((_, i) => {
                          const angle = (i * 30 - 90) * (Math.PI / 180);
                          const isMain = i % 3 === 0;
                          const outerR = 82;
                          const innerR = isMain ? 72 : 76;
                          return (
                            <line key={`h-${i}`}
                              x1={100 + outerR * Math.cos(angle)} y1={100 + outerR * Math.sin(angle)}
                              x2={100 + innerR * Math.cos(angle)} y2={100 + innerR * Math.sin(angle)}
                              stroke={isMain ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.25)'}
                              strokeWidth={isMain ? 2.5 : 1.2} strokeLinecap="round"
                            />
                          );
                        })}
                        {/* Minute dots */}
                        {[...Array(60)].map((_, i) => {
                          if (i % 5 === 0) return null;
                          const angle = (i * 6 - 90) * (Math.PI / 180);
                          return (
                            <circle key={`m-${i}`}
                              cx={100 + 82 * Math.cos(angle)} cy={100 + 82 * Math.sin(angle)}
                              r="0.7" fill="rgba(255,255,255,0.15)"
                            />
                          );
                        })}
                        {/* Hour numbers */}
                        {[12, 3, 6, 9].map((num) => {
                          const angle = ((num === 12 ? 0 : num * 30) - 90) * (Math.PI / 180);
                          return (
                            <text key={`n-${num}`}
                              x={100 + 62 * Math.cos(angle)} y={100 + 62 * Math.sin(angle)}
                              textAnchor="middle" dominantBaseline="central"
                              fill="rgba(255,255,255,0.5)" fontSize="11" fontWeight="600" fontFamily="system-ui"
                            >
                              {num}
                            </text>
                          );
                        })}
                        {/* Hour hand */}
                        <line
                          x1="100" y1="100"
                          x2={100 + 42 * Math.cos((hourAngle - 90) * (Math.PI / 180))}
                          y2={100 + 42 * Math.sin((hourAngle - 90) * (Math.PI / 180))}
                          stroke="white" strokeWidth="3.5" strokeLinecap="round"
                          style={{ filter: 'drop-shadow(0 0 3px rgba(255,255,255,0.3))' }}
                        />
                        {/* Minute hand */}
                        <line
                          x1="100" y1="100"
                          x2={100 + 58 * Math.cos((minAngle - 90) * (Math.PI / 180))}
                          y2={100 + 58 * Math.sin((minAngle - 90) * (Math.PI / 180))}
                          stroke="white" strokeWidth="2.5" strokeLinecap="round"
                          style={{ filter: 'drop-shadow(0 0 3px rgba(255,255,255,0.3))' }}
                        />
                        {/* Second hand */}
                        <line
                          x1={100 - 12 * Math.cos((secAngle - 90) * (Math.PI / 180))}
                          y1={100 - 12 * Math.sin((secAngle - 90) * (Math.PI / 180))}
                          x2={100 + 65 * Math.cos((secAngle - 90) * (Math.PI / 180))}
                          y2={100 + 65 * Math.sin((secAngle - 90) * (Math.PI / 180))}
                          stroke="#34d399" strokeWidth="1.2" strokeLinecap="round"
                          style={{ filter: 'drop-shadow(0 0 4px rgba(52,211,153,0.5))' }}
                        />
                        {/* Center dot */}
                        <circle cx="100" cy="100" r="4" fill="#34d399" style={{ filter: 'drop-shadow(0 0 6px rgba(52,211,153,0.6))' }} />
                        <circle cx="100" cy="100" r="2" fill="white" />
                      </svg>
                    </div>
                  </div>

                  {/* Digital Time + Status */}
                  <div className="min-w-0 flex-1">
                    <p className="text-[1.65rem] font-bold font-mono leading-none tracking-tight sm:text-3xl" suppressHydrationWarning>
                      {currentTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: TZ })}
                    </p>
                    <p className="text-slate-400 text-sm mt-1">
                      {currentTime.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: TZ })}
                    </p>
                    <button
                      type="button"
                      onClick={handleRefresh}
                      disabled={refreshLoading}
                      className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/15 border border-white/10 text-slate-200 transition-all disabled:opacity-50"
                      aria-label="Refresh dashboard"
                    >
                      <svg
                        className={`w-3.5 h-3.5 ${refreshLoading ? 'animate-spin' : ''}`}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2}
                        viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                      </svg>
                      {refreshLoading ? 'Refreshing…' : 'Refresh'}
                    </button>
                    {/* Status Badge */}
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2 @min-[32rem]:justify-start">
                      <span className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold backdrop-blur-sm ${
                        attendanceStatus.isOnBreak
                          ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/30'
                          : attendanceStatus.isCheckedIn && !attendanceStatus.isCheckedOut
                            ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/30'
                            : attendanceStatus.isCheckedOut
                              ? 'bg-slate-500/20 text-slate-300 ring-1 ring-slate-500/30'
                              : 'bg-slate-500/20 text-slate-400 ring-1 ring-slate-500/20'
                      }`}>
                        <span className={`w-2 h-2 rounded-full ${
                          attendanceStatus.isOnBreak ? 'bg-amber-400 animate-pulse' :
                          attendanceStatus.isCheckedIn && !attendanceStatus.isCheckedOut ? 'bg-emerald-400 animate-pulse' :
                          'bg-slate-500'
                        }`} />
                        {attendanceStatus.isOnBreak ? 'On Break' :
                         attendanceStatus.isCheckedIn && !attendanceStatus.isCheckedOut ? 'Working' :
                         attendanceStatus.isCheckedOut ? `Checked Out${attendanceStatus.checkOutTime ? ' at ' + new Date(attendanceStatus.checkOutTime).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', timeZone: TZ }) : ''}` : 'Not Checked In'}
                      </span>
                      {attendanceStatus.isLate && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-red-500/20 text-red-300 ring-1 ring-red-500/30">
                          <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495zM10 5a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0v-3.5A.75.75 0 0110 5zm0 9a1 1 0 100-2 1 1 0 000 2z" clipRule="evenodd" />
                          </svg>
                          Late {formatHoursMinutes(attendanceStatus.lateMinutes)}
                        </span>
                      )}
                      {attendanceStatus.attendanceRecordStatus === 'HALF_DAY' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-teal-500/20 text-teal-300 ring-1 ring-teal-500/30">
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                          Half Day
                        </span>
                      )}
                    </div>

                    {/* Check-in / Check-out Times */}
                    {(attendanceStatus.checkInTime || attendanceStatus.checkOutTime) && (
                      <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-slate-400 @min-[32rem]:justify-start">
                        {attendanceStatus.checkInTime && (
                          <span className="inline-flex items-center gap-1.5">
                            <svg className="w-3 h-3 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 16l-4-4m0 0l4-4m-4 4h14" /></svg>
                            In: <span className="text-slate-300 font-medium">{new Date(attendanceStatus.checkInTime).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: TZ })}</span>
                          </span>
                        )}
                        {attendanceStatus.checkOutTime && (
                          <span className="inline-flex items-center gap-1.5">
                            <svg className="w-3 h-3 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7" /></svg>
                            Out: <span className="text-slate-300 font-medium">{new Date(attendanceStatus.checkOutTime).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: TZ })}</span>
                          </span>
                        )}
                      </div>
                    )}
                    {/* Attendance Date */}
                    {attendanceStatus.attendanceDate && (
                      <div className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-slate-500 @min-[32rem]:justify-start">
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                        {new Date(attendanceStatus.attendanceDate + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Work Timer + Break Info */}
                <div className="mt-6 grid grid-cols-2 gap-3 mb-5">
                  <div className="bg-white/[0.06] backdrop-blur-md rounded-xl border border-white/10 p-4 text-center">
                    <p className="text-[10px] uppercase tracking-[0.15em] text-slate-400 font-medium mb-1">Work Time</p>
                    <p className="text-xl sm:text-2xl font-semibold text-white tracking-wide" suppressHydrationWarning>{workTimer}</p>
                  </div>
                  <div className="bg-white/[0.06] backdrop-blur-md rounded-xl border border-white/10 p-4 text-center">
                    <p className="text-[10px] uppercase tracking-[0.15em] text-slate-400 font-medium mb-1">
                      {attendanceStatus.isOnBreak ? 'Break' : 'Total Break'}
                    </p>
                    <p className={`text-xl sm:text-2xl font-semibold tracking-wide ${attendanceStatus.isOnBreak ? 'text-amber-300' : 'text-slate-300'}`} suppressHydrationWarning>
                      {attendanceStatus.isOnBreak ? breakTimer : (
                        attendanceStatus.totalBreakMinutes > 0
                          ? `${Math.floor(attendanceStatus.totalBreakMinutes / 60) > 0 ? Math.floor(attendanceStatus.totalBreakMinutes / 60) + 'h ' : ''}${attendanceStatus.totalBreakMinutes % 60}m`
                          : '0m'
                      )}
                    </p>
                  </div>
                </div>

                {/* Location Selector — shown before check-in */}
                {(!attendanceStatus.isCheckedIn && !attendanceStatus.isCheckedOut) || (attendanceStatus.isCheckedOut && attendanceStatus.canCheckInAgain) ? (
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <span className="text-xs text-slate-300 font-medium uppercase tracking-wider mr-1">Location:</span>
                    {([
                      { value: 'OFFICE' as const, label: '🏢 Office', color: 'emerald' },
                      { value: 'REMOTE' as const, label: '🏠 Remote', color: 'sky' },
                      { value: 'HYBRID' as const, label: '🔄 Hybrid', color: 'purple' },
                    ]).map(loc => (
                      <button
                        key={loc.value}
                        type="button"
                        onClick={() => setCheckInLocation(loc.value)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                          checkInLocation === loc.value
                            ? 'bg-white text-slate-800 shadow-md scale-105'
                            : 'bg-white/10 text-white/80 hover:bg-white/20'
                        }`}
                      >
                        {loc.label}
                      </button>
                    ))}
                  </div>
                ) : null}
                {geofencingEnabled && checkInLocation === 'OFFICE' && ((!attendanceStatus.isCheckedIn && !attendanceStatus.isCheckedOut) || (attendanceStatus.isCheckedOut && attendanceStatus.canCheckInAgain)) && (
                  <p className="text-[11px] text-amber-200/90 mb-2">Office check-in requires GPS — allow location when prompted.</p>
                )}

                {/* Action Buttons */}
                <div className={`grid gap-3 ${attendanceStatus.isCheckedIn && !attendanceStatus.isCheckedOut && !attendanceStatus.isOnBreak ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  {!attendanceStatus.isCheckedIn && !attendanceStatus.isCheckedOut && (
                    <Button onClick={handleCheckInClick} loading={actionLoading}
                      className="w-full bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white font-bold px-8 py-3.5 text-base shadow-lg shadow-emerald-500/25 rounded-xl transition-all hover:shadow-emerald-500/40">
                      <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1" />
                      </svg>
                      Check In
                    </Button>
                  )}
                  {attendanceStatus.isCheckedOut && (
                    attendanceStatus.canCheckInAgain ? (
                      <Button onClick={handleCheckInClick} loading={actionLoading}
                        className="w-full bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white font-bold px-8 py-3.5 text-base shadow-lg shadow-emerald-500/25 rounded-xl transition-all hover:shadow-emerald-500/40">
                        <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1" />
                        </svg>
                        Check In
                      </Button>
                    ) : (
                      <div className="flex items-center gap-3 bg-white/[0.08] backdrop-blur-sm rounded-xl px-5 py-3 border border-white/10">
                        <svg className="w-5 h-5 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <div>
                          <p className="text-xs text-slate-400">Next check-in available in</p>
                          <p className="text-lg font-bold text-amber-300 font-mono">
                            {Math.floor((attendanceStatus.remainingGapMinutes || 0) / 60)}h {(attendanceStatus.remainingGapMinutes || 0) % 60}m
                          </p>
                        </div>
                      </div>
                    )
                  )}
                  {attendanceStatus.isCheckedIn && !attendanceStatus.isCheckedOut && !attendanceStatus.isOnBreak && (
                    <>
                      <Button onClick={handleCheckOutClick} loading={actionLoading}
                        className="w-full bg-gradient-to-r from-red-500 to-rose-500 hover:from-red-400 hover:to-rose-400 text-white font-bold px-4 py-3.5 text-base shadow-lg shadow-red-500/25 rounded-xl transition-all hover:shadow-red-500/40">
                        <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                        </svg>
                        Check Out
                      </Button>
                      <Button onClick={() => openConfirm({ title: 'Start Break', message: 'Are you sure you want to start your break?', variant: 'warning', confirmText: 'Start Break', onConfirm: handleStartBreak })} loading={actionLoading}
                        className="w-full bg-white/10 hover:bg-white/15 text-white border border-white/20 font-semibold px-4 py-3.5 rounded-xl transition-all backdrop-blur-sm">
                        <svg className="w-4 h-4 mr-2 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        Start Break
                      </Button>
                    </>
                  )}
                  {attendanceStatus.isOnBreak && (
                    <Button onClick={() => openConfirm({ title: 'End Break', message: 'Are you sure you want to end your break and resume work?', variant: 'info', confirmText: 'End Break', onConfirm: handleEndBreak })} loading={actionLoading}
                      className="w-full bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-white font-bold px-8 py-3.5 text-base shadow-lg shadow-amber-500/25 rounded-xl transition-all">
                      End Break
                    </Button>
                  )}
                </div>
              </div>
            </div>
        </div>

        <div className="space-y-5">
          <MonthWorkHours
            monthlyStats={monthlyStats}
            shift={attendanceStatus.shift}
            liveHours={attendanceStatus.isCheckedIn && !attendanceStatus.isCheckedOut
              ? Math.max(0, (attendanceStatus.currentWorkMinutes || 0) / 60)
              : 0}
          />
        {recentRecords.length > 0 && (
          <div>
            <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3">Recent Attendance</h3>
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden divide-y divide-slate-100">
              {recentRecords.map((r, i) => {
                const d = new Date(r.date);
                const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
                const dayNum = d.getDate();
                const monthName = d.toLocaleDateString('en-US', { month: 'short' });
                const fmtTime = (t?: string) => t ? new Date(t).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', timeZone: TZ }) : '--:--';
                const statusColor = r.status === 'PRESENT' ? 'bg-emerald-100 text-emerald-700' : r.status === 'HALF_DAY' ? 'bg-teal-100 text-teal-700' : r.status === 'ABSENT' ? 'bg-red-100 text-red-700' : r.status === 'WEEKEND' ? 'bg-orange-100 text-orange-600' : r.status === 'HOLIDAY' ? 'bg-blue-100 text-blue-700' : r.status === 'ON_LEAVE' ? 'bg-purple-100 text-purple-700' : 'bg-slate-100 text-slate-600';
                const statusLabel = r.status === 'PRESENT' ? 'Present' : r.status === 'HALF_DAY' ? 'Half Day' : r.status === 'ABSENT' ? 'Absent' : r.status === 'WEEKEND' ? 'Weekend' : r.status === 'HOLIDAY' ? 'Holiday' : r.status === 'ON_LEAVE' ? 'Leave' : r.status;
                const wh = r.workHours ? `${Math.floor(r.workHours)}h ${Math.round((r.workHours % 1) * 60)}m` : null;
                return (
                  <div key={i} className="flex items-center gap-4 px-4 py-3 hover:bg-slate-50 transition-colors">
                    <div className={`w-11 h-11 rounded-xl flex flex-col items-center justify-center text-center flex-shrink-0 ${statusColor}`}>
                      <span className="text-sm font-bold leading-none">{dayNum}</span>
                      <span className="text-[9px] font-semibold uppercase">{dayName}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-slate-800">{dayNum} {monthName}</span>
                        <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${statusColor}`}>{statusLabel}</span>
                        {r.isLate && <span className="text-[10px] font-medium text-red-500">Late {formatHoursMinutes(r.lateMinutes)}</span>}
                        {r.status === 'HALF_DAY' && <span className="text-[10px] font-medium text-teal-600">Half Day</span>}
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {r.checkIn ? `${fmtTime(r.checkIn)} → ${fmtTime(r.checkOut)}` : 'No check-in'}
                        {wh && <span className="ml-2 text-emerald-600 font-medium">{wh}</span>}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        </div>
        </div>
        </div>

        {/* Confirmation Dialog */}
        <ConfirmDialog
          isOpen={confirmDialog.open}
          onClose={closeConfirm}
          onConfirm={() => { confirmDialog.onConfirm(); }}
          title={confirmDialog.title}
          message={confirmDialog.message}
          variant={confirmDialog.variant}
          confirmText={confirmDialog.confirmText}
        />
      </div>
    );
  }

  /* ═══════════════ ADMIN DASHBOARD ═══════════════ */
  const roster = stats.todayRoster || [];
  const expectedToday = roster.filter((row) => !['NOT_JOINED', 'WEEKEND', 'HOLIDAY', 'SHIFT_NOT_STARTED'].includes(row.status)).length;
  const presentCount = stats.activeToday || 0;
  const attendanceRate = expectedToday > 0 ? Math.round((presentCount / expectedToday) * 100) : 0;
  const query = rosterQuery.trim().toLowerCase();
  const visibleRoster = roster
    .filter((row) => row.status !== 'NOT_JOINED')
    .filter((row) => {
      if (rosterFilter === 'PRESENT') return row.status === 'PRESENT' || row.status === 'HALF_DAY';
      if (rosterFilter === 'LATE') return row.isLate;
      if (rosterFilter === 'ON_LEAVE') return row.status === 'ON_LEAVE';
      if (rosterFilter === 'ABSENT') return row.status === 'ABSENT';
      return true;
    })
    .filter((row) => {
      if (!query) return true;
      const haystack = `${row.firstName} ${row.lastName} ${row.employeeCode} ${row.department}`.toLowerCase();
      return haystack.includes(query);
    })
    .sort((a, b) => rosterRank(a) - rosterRank(b) || a.firstName.localeCompare(b.firstName));

  const welcomeName = [user?.employee?.firstName, user?.employee?.lastName].filter(Boolean).join(' ') || 'Admin';
  const onLeaveCount = stats.onLeave || 0;
  const lateCount = stats.lateToday || 0;
  const absentCount = stats.absentToday || 0;
  const statCards = [
    { label: 'Employees', value: stats.totalEmployees || 0, detail: 'On payroll', filter: 'ALL' as const, alert: false, icon: 'M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z' },
    { label: 'Present', value: presentCount, detail: `of ${expectedToday || stats.totalEmployees || 0} in`, filter: 'PRESENT' as const, alert: false, icon: 'M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
    { label: 'On leave', value: onLeaveCount, detail: 'approved today', filter: 'ON_LEAVE' as const, alert: false, icon: 'M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5' },
    { label: 'Late', value: lateCount, detail: 'came in late', filter: 'LATE' as const, alert: true, icon: 'M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z' },
    { label: 'Absent', value: absentCount, detail: 'no check-in', filter: 'ABSENT' as const, alert: true, icon: 'M9.75 9.75l4.5 4.5m0-4.5l-4.5 4.5M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
  ];

  return (
    <div className="space-y-5" suppressHydrationWarning>
      <section className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-700 px-4 py-5 text-white sm:px-5 sm:py-6 lg:px-6 lg:py-7">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.16]"
          style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,0.85) 1px, transparent 1px)', backgroundSize: '16px 16px' }}
        />
        <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full border border-white/20" />
        <div className="pointer-events-none absolute right-8 top-8 h-40 w-40 rounded-full border border-white/10" />

        <div className="relative @container">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-white/20 bg-white/10">
              <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z" />
              </svg>
            </span>
            <span className="rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/90">
              Dashboard · Dummy HRMS
            </span>
          </div>

          <h1 className="mt-5 text-[1.85rem] font-medium leading-tight tracking-tight sm:text-4xl">
            Welcome back, {welcomeName}
          </h1>
          <p className="mt-2 text-sm text-emerald-50/80 sm:text-[15px]">
            {presentCount} checked in across {stats.totalEmployees || 0} employees. {stats.absentToday || 0} absent.
          </p>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {statCards.map((stat) => {
          const selected = rosterFilter === stat.filter;
          return (
            <button
              key={stat.label}
              type="button"
              onClick={() => setRosterFilter(stat.filter)}
              className={`relative flex min-w-0 flex-col overflow-hidden rounded-2xl border px-4 py-4 text-left shadow-sm transition ${
                stat.alert
                  ? selected
                    ? 'border-rose-300 bg-gradient-to-br from-rose-100 via-rose-50 to-white'
                    : 'border-rose-200 bg-gradient-to-br from-rose-100/90 via-rose-50/80 to-white hover:border-rose-300'
                  : selected
                    ? 'border-emerald-300 bg-gradient-to-br from-emerald-100 via-emerald-50 to-white'
                    : 'border-emerald-200 bg-gradient-to-br from-emerald-100/90 via-emerald-50/80 to-white hover:border-emerald-300'
              }`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className={`text-[13px] font-medium ${stat.alert ? 'text-rose-500' : 'text-slate-500'}`}>{stat.label}</span>
                <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/90 shadow-sm ${stat.alert ? 'text-rose-500' : 'text-emerald-600'}`}>
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d={stat.icon} />
                  </svg>
                </span>
              </span>
              <span className={`mt-3 text-[1.85rem] font-semibold leading-none tracking-tight ${stat.alert ? 'text-rose-600' : 'text-slate-900'}`}>{stat.value}</span>
              <span className="mt-1.5 text-xs text-slate-500">{stat.detail}</span>
              <span className={`absolute inset-x-4 bottom-0 h-0.5 rounded-full ${stat.alert ? 'bg-rose-400' : 'bg-emerald-500'}`} />
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
          <div className="flex flex-col gap-3 px-5 pb-4 pt-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h2 className="text-lg font-semibold tracking-tight text-slate-900">Today&apos;s attendance</h2>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Live
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-500">
                {stats.todayDate
                  ? new Date(`${stats.todayDate}T12:00:00+05:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: TZ })
                  : currentTime.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: TZ })}
                {' · '}
                {(stats.notStartedToday || 0) > 0 && presentCount === 0
                  ? `${stats.notStartedToday} employees — shift has not started`
                  : `${presentCount} of ${expectedToday || roster.length} in · ${attendanceRate}%`}
              </p>
            </div>
            <a href="/dashboard/employee-attendance" className="inline-flex shrink-0 items-center rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100">
              Full attendance
            </a>
          </div>

          <div className="px-5">
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${attendanceRate}%` }} />
            </div>
          </div>

          <div className="mx-4 mb-2 mt-4 flex flex-col gap-2 rounded-2xl bg-slate-50 p-1.5 sm:flex-row sm:items-center">
            <div className="relative min-w-0 sm:max-w-xs sm:flex-1">
              <svg className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M11 18a7 7 0 100-14 7 7 0 000 14z" />
              </svg>
              <input
                value={rosterQuery}
                onChange={(e) => setRosterQuery(e.target.value)}
                placeholder="Search name, code, department"
                className="w-full rounded-xl border border-transparent bg-white py-2 pl-9 pr-3 text-sm text-slate-800 shadow-sm outline-none placeholder:text-slate-400 focus:border-emerald-300"
              />
            </div>
            <div className="flex flex-wrap gap-1.5 sm:ml-auto">
              {([
                ['ALL', 'All'],
                ['PRESENT', 'Present'],
                ['ON_LEAVE', 'Leave'],
                ['LATE', 'Late'],
                ['ABSENT', 'Absent'],
              ] as const).map(([id, label]) => {
                const selected = rosterFilter === id;
                const alert = id === 'LATE' || id === 'ABSENT';
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setRosterFilter(id)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      selected
                        ? alert
                          ? 'bg-rose-600 text-white shadow-sm'
                          : 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-white text-slate-600 shadow-sm ring-1 ring-slate-200/80 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="max-h-[560px] overflow-y-auto px-2 pb-2">
            {visibleRoster.length === 0 ? (
              <p className="px-5 py-12 text-center text-sm text-slate-500">No employees match this view.</p>
            ) : visibleRoster.map((row) => (
              <div key={row.id} className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-slate-50">
                <div className={`flex h-10 w-10 flex-shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-semibold ${row.profileImage ? '' : avatarTone(row.firstName)}`}>
                  {row.profileImage ? (
                    <img src={row.profileImage} alt="" className="h-full w-full object-cover" />
                  ) : (
                    `${row.firstName?.[0] || ''}${row.lastName?.[0] || ''}`
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold tracking-tight text-slate-900">{row.firstName} {row.lastName}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">
                    <span className="font-medium text-slate-600">{row.employeeCode}</span>
                    <span className="mx-1.5 text-slate-300">·</span>
                    {row.department}
                  </p>
                </div>
                <div className="flex flex-shrink-0 flex-col items-end gap-1">
                  <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${rosterBadge(row)}`}>
                    {rosterLabel(row)}
                  </span>
                  {row.checkIn && (
                    <p className="text-xs tabular-nums text-slate-400">{formatPktTime(row.checkIn)}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-5">
          {((stats.pendingApprovals || 0) > 0 || (stats.pendingCorrections || 0) > 0) && (
            <div>
              <h2 className="mb-3 text-sm font-semibold text-slate-900">Approvals</h2>
              <div className="space-y-3">
              {(stats.pendingApprovals || 0) > 0 && (
                <a href="/dashboard/leave" className="flex items-center gap-3 rounded-2xl border border-teal-200 bg-gradient-to-r from-teal-100 via-teal-50 to-white px-4 py-3.5 shadow-sm transition hover:border-teal-300">
                  <span className="text-[1.85rem] font-semibold leading-none tracking-tight text-teal-700">{stats.pendingApprovals}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-teal-800">Leave requests</span>
                    <span className="mt-0.5 block text-xs text-teal-700/70">Waiting for approval</span>
                  </span>
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-teal-600 shadow-sm">
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
                    </svg>
                  </span>
                </a>
              )}
              {(stats.pendingCorrections || 0) > 0 && (
                <a href="/dashboard/attendance?tab=corrections" className="flex items-center gap-3 rounded-2xl border border-teal-200 bg-gradient-to-r from-teal-100 via-teal-50 to-white px-4 py-3.5 shadow-sm transition hover:border-teal-300">
                  <span className="text-[1.85rem] font-semibold leading-none tracking-tight text-teal-700">{stats.pendingCorrections}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-teal-800">Attendance corrections</span>
                    <span className="mt-0.5 block text-xs text-teal-700/70">Pending review</span>
                  </span>
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-teal-600 shadow-sm">
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </span>
                </a>
              )}
              </div>
            </div>
          )}

          {stats.departmentStats && stats.departmentStats.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
              <h2 className="text-base font-semibold text-slate-900 mb-3">Departments today</h2>
              <div className="space-y-3">
                {stats.departmentStats.slice(0, 6).map((dept) => {
                  const pct = dept.totalEmployees > 0 ? Math.round((dept.presentToday / dept.totalEmployees) * 100) : 0;
                  return (
                    <div key={dept.department}>
                      <div className="flex items-center justify-between text-sm mb-1">
                        <span className="font-medium text-slate-700 truncate">{dept.department}</span>
                        <span className="text-slate-500">{dept.presentToday}/{dept.totalEmployees}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full bg-teal-500" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {stats.todaysBirthdays && stats.todaysBirthdays.length > 0 && (
            <div className="rounded-2xl border border-purple-200 bg-gradient-to-r from-pink-50 to-indigo-50 p-4">
              <h3 className="text-sm font-semibold text-purple-900 mb-2">Birthdays</h3>
              <div className="flex flex-wrap gap-2">
                {stats.todaysBirthdays.map((b) => (
                  <span key={b.id} className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2.5 py-1 text-xs font-medium text-purple-700 border border-purple-100">
                    {b.firstName} {b.lastName}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100">
              <h2 className="text-sm font-semibold text-slate-900">Upcoming holidays</h2>
            </div>
            <div className="p-3">
              {stats.upcomingHolidays && stats.upcomingHolidays.length > 0 ? (
                <div className="space-y-1">
                  {stats.upcomingHolidays.slice(0, 4).map((holiday, index) => (
                    <div key={holiday.id || `holiday-${index}`} className="flex items-center gap-3 rounded-xl px-2 py-2">
                      <div className="w-10 h-10 bg-amber-50 rounded-lg flex flex-col items-center justify-center border border-amber-100">
                        <span className="text-xs font-bold text-amber-700 leading-none">{new Date(holiday.date).getDate()}</span>
                        <span className="text-[9px] font-medium text-amber-500 mt-0.5">{new Date(holiday.date).toLocaleDateString('en-US', { month: 'short', timeZone: TZ })}</span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-800 truncate">{holiday.name}</p>
                        <p className="text-[11px] text-slate-400">{new Date(holiday.date).toLocaleDateString('en-US', { weekday: 'long', timeZone: TZ })}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500 text-center py-6">No upcoming holidays</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function avatarTone(name: string) {
  const tones = [
    'bg-emerald-100 text-emerald-700',
    'bg-sky-100 text-sky-700',
    'bg-violet-100 text-violet-700',
    'bg-amber-100 text-amber-700',
    'bg-rose-100 text-rose-700',
    'bg-teal-100 text-teal-700',
  ];
  const index = (name?.charCodeAt(0) || 0) % tones.length;
  return tones[index];
}

function formatPktTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ });
}

function countWeekdays(throughDay: number) {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  let weekdays = 0;
  for (let day = 1; day <= throughDay; day++) {
    const weekday = new Date(year, month, day).getDay();
    if (weekday !== 0 && weekday !== 6) weekdays += 1;
  }
  return weekdays;
}

function monthScheduledHours(perDay: number, weekdayHolidays: number) {
  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const days = Math.max(0, countWeekdays(daysInMonth) - weekdayHolidays);
  return { days, hours: days * perDay };
}

function hoursDueThroughToday(perDay: number, weekdayHolidaysToDate: number) {
  const today = new Date().getDate();
  const days = Math.max(0, countWeekdays(today) - weekdayHolidaysToDate);
  return days * perDay;
}

function EmployeeWelcome({ name }: { name: string }) {
  return (
    <section className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-700 px-4 py-5 text-white sm:px-5 sm:py-6 lg:px-6 lg:py-7">
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.12]"
        style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,0.7) 1px, transparent 1px)', backgroundSize: '18px 18px' }}
      />
      <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full border border-white/10" />
      <div className="pointer-events-none absolute right-10 top-10 h-36 w-36 rounded-full border border-white/10" />
      <div className="relative">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-white/20 bg-white/10">
            <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z" />
            </svg>
          </span>
          <span className="rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/90">
            Dashboard · Dummy HRMS
          </span>
        </div>
        <h1 className="mt-5 text-[1.65rem] font-medium leading-tight tracking-tight sm:text-3xl lg:text-4xl">
          Welcome back, {name}
        </h1>
      </div>
    </section>
  );
}

function MonthWorkHours({ monthlyStats, shift, liveHours }: { monthlyStats: MonthlyStats; shift?: Shift; liveHours: number }) {
  const perDay = shift?.standardWorkHours && shift.standardWorkHours > 0 ? shift.standardWorkHours : 9;
  const scheduled = monthScheduledHours(perDay, monthlyStats.weekdayHolidays);
  const doneMinutes = Math.round((monthlyStats.workedHours + liveHours) * 60);
  const totalMinutes = Math.round(scheduled.hours * 60);
  const dueMinutes = Math.round(hoursDueThroughToday(perDay, monthlyStats.weekdayHolidaysToDate) * 60);
  const extraMinutes = Math.max(0, doneMinutes - dueMinutes);
  const hourPct = totalMinutes > 0 ? Math.min(100, Math.round((doneMinutes / totalMinutes) * 100)) : 0;
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">This month work hours</p>
          <p className="mt-1.5 text-lg font-semibold leading-tight tracking-tight text-slate-900">{formatHoursWords(doneMinutes)}</p>
          <p className="mt-0.5 text-sm font-medium text-slate-500">of {formatHoursWords(totalMinutes)}</p>
        </div>
        <p className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-sm font-semibold text-emerald-700">{hourPct}%</p>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-emerald-50">
        <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${hourPct}%` }} />
      </div>
      <dl className="mt-3 divide-y divide-slate-100 border-t border-slate-100">
        <div className="flex items-center justify-between gap-3 py-2">
          <dt className="text-xs text-slate-500">Due till today</dt>
          <dd className="text-right text-sm font-semibold text-slate-800">{formatHoursWords(dueMinutes)}</dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-2">
          <dt className="text-xs text-slate-500">You did</dt>
          <dd className="text-right text-sm font-semibold text-slate-800">{formatHoursAndMinutes(doneMinutes)}</dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-2">
          <dt className="text-xs text-slate-500">Extra hours</dt>
          <dd className={`text-right text-sm font-semibold ${extraMinutes > 0 ? 'text-emerald-600' : 'text-slate-800'}`}>{formatHoursAndMinutes(extraMinutes)}</dd>
        </div>
      </dl>
    </section>
  );
}

function formatHoursWords(total?: number | null) {
  const minutes = Math.max(0, Math.round(total || 0));
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const hourLabel = hours === 1 ? 'hour' : 'hours';
  const minuteLabel = mins === 1 ? 'minute' : 'minutes';
  if (hours === 0) return `${mins} ${minuteLabel}`;
  if (mins === 0) return `${hours} ${hourLabel}`;
  return `${hours} ${hourLabel} ${mins} ${minuteLabel}`;
}

function formatHoursAndMinutes(total?: number | null) {
  const minutes = Math.max(0, Math.round(total || 0));
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const hourLabel = hours === 1 ? 'hour' : 'hours';
  const minuteLabel = mins === 1 ? 'minute' : 'minutes';
  return `${hours} ${hourLabel} ${mins} ${minuteLabel}`;
}

function formatHoursMinutes(total?: number | null) {
  const minutes = Math.max(0, Math.round(total || 0));
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

function rosterRank(row: TodayRosterRow) {
  if (row.status === 'NOT_IN') return 0;
  if (row.isLate) return 1;
  if (row.status === 'ABSENT') return 2;
  if (row.status === 'HALF_DAY') return 3;
  if (row.status === 'PRESENT') return 4;
  if (row.status === 'ON_LEAVE') return 5;
  return 6;
}

function rosterLabel(row: TodayRosterRow) {
  if (row.isLate) return `Late ${formatHoursMinutes(row.lateMinutes)}`;
  if (row.status === 'PRESENT' && row.autoPresent && !row.checkIn) return 'Present';
  if (row.status === 'PRESENT') return 'Present';
  if (row.status === 'HALF_DAY') return 'Half day';
  if (row.status === 'ON_LEAVE') return 'On leave';
  if (row.status === 'ABSENT') return 'Absent';
  if (row.status === 'NOT_IN') return 'Not in yet';
  if (row.status === 'SHIFT_NOT_STARTED') return 'Not started';
  if (row.status === 'WEEKEND') return 'Weekend';
  if (row.status === 'HOLIDAY') return 'Holiday';
  return row.status;
}

function rosterBadge(row: TodayRosterRow) {
  if (row.isLate) return 'border border-rose-100 bg-rose-50 text-rose-600';
  if (row.status === 'PRESENT' || row.status === 'HALF_DAY') return 'border border-emerald-100 bg-emerald-50 text-emerald-700';
  if (row.status === 'ON_LEAVE') return 'border border-violet-100 bg-violet-50 text-violet-700';
  if (row.status === 'ABSENT') return 'border border-rose-100 bg-rose-50 text-rose-600';
  if (row.status === 'NOT_IN') return 'border border-sky-100 bg-sky-50 text-sky-700';
  if (row.status === 'SHIFT_NOT_STARTED') return 'border border-slate-200 bg-slate-50 text-slate-600';
  return 'border border-slate-200 bg-slate-50 text-slate-600';
}
