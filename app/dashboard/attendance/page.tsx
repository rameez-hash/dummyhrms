'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Input';
import { Table } from '../../components/ui/Table';
import { Badge } from '../../components/ui/Badge';
import { useToast } from '../../components/ui/Toast';
import { useServerTime } from '../../hooks/useServerTime';
import { downloadPdfFromApi } from '@/lib/download-blob';
import { getBrowserLocation } from '@/lib/browser-geolocation';
import { countPayrollAbsentDays, formatDate, getEffectiveAttendanceStartDate, isStaleOpenSession } from '@/lib/utils';
import { todayDatePKT } from '@/lib/pkt-display';

const TZ = 'America/New_York';

function formatAttendanceHours(hours: number) {
  const minutes = Math.max(0, Math.round((hours || 0) * 60));
  const wholeHours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (wholeHours === 0) return `${mins}m`;
  if (mins === 0) return `${wholeHours}h`;
  return `${wholeHours}h ${mins}m`;
}
import AttendanceCorrectionTab from './CorrectionTab';
import AttendanceCalendar from './AttendanceCalendar';
import AllEmployeesTable from './AllEmployeesTable';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';

interface AttendanceBreak {
  id: string;
  startTime: string;
  endTime?: string;
  duration?: number;
  reason?: string;
}

interface AttendanceRecord {
  id: string;
  date: string;
  checkIn?: string;
  checkOut?: string;
  status: string;
  workHours?: number;
  isLate?: boolean;
  lateMinutes?: number;
  workLocation?: string;
  modifiedById?: string;
  modifiedAt?: string;
  modifyReason?: string;
  // Shift snapshot from check-in time
  shiftName?: string;
  shiftStartTime?: string;
  shiftEndTime?: string;
  shiftGraceTime?: number;
  shiftStandardWorkHours?: number;
  shiftBreakDuration?: number;
  notes?: string;
  breaks?: AttendanceBreak[];
  employee?: {
    id?: string;
    firstName: string;
    lastName: string;
    employeeCode?: string;
    autoPresentAttendance?: boolean;
    department?: { name: string };
    shift?: { name: string; startTime: string; endTime: string };
  };
}

interface LeaveBalanceOption {
  leaveTypeId: string;
  leaveType: string;
  leaveTypeCode: string;
  remainingDays: number;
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
  workHours?: number;
  isLate?: boolean;
  lateMinutes?: number;
  shift?: Shift;
}

interface Shift {
  id: string;
  name: string;
  code?: string;
  startTime: string;
  endTime: string;
  breakDuration?: number;
  graceTime?: number;
  earlyCheckInGrace?: number;
  checkOutGrace?: number;
  standardWorkHours?: number;
  minCheckInGap?: number;
  halfDayThresholdMins?: number;
  autoHalfDay?: boolean;
  workDays?: number[];
}

interface Employee {
  id: string;
  firstName: string;
  lastName: string;
  employeeCode?: string;
  department?: { name: string };
  shiftId?: string;
  shift?: Shift;
  joiningDate?: string;
  attendanceStartDate?: string;
  autoPresentAttendance?: boolean;
}

interface AttendanceCorrection {
  id: string;
  date: string;
  status: string;
  reason: string;
  requestedCheckIn?: string;
  requestedCheckOut?: string;
  createdAt: string;
  rejectionReason?: string | null;
  employeeId?: string;
  employee?: { id?: string; firstName: string; lastName: string; employeeCode?: string };
  approvedBy?: { firstName: string; lastName: string };
  approvedAt?: string;
}

export default function AttendancePage() {
  const { token, user, hasPermission, getPermissionScope } = useAuth();
  const toast = useToast();

  // Tab state
  const [activeTab, setActiveTab] = useState<'records' | 'corrections'>('records');

  // Records state
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [apiStats, setApiStats] = useState<{
    present: number;
    halfDay: number;
    late: number;
    absent: number;
    onLeave: number;
    weekend: number;
    holiday: number;
    totalHours: number;
    office?: number;
    remote?: number;
    hybrid?: number;
  } | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  });
  const [statusFilter, setStatusFilter] = useState('');
  const [employeeFilter, setEmployeeFilter] = useState('');
  const [selectedMonth, setSelectedMonth] = useState(
    `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`
  );

  // Attendance tracker state
  const [currentTime, setCurrentTime] = useState(new Date());
  const serverTime = useServerTime();
  const [attendanceStatus, setAttendanceStatus] = useState<AttendanceStatus>({
    isCheckedIn: false,
    isCheckedOut: false,
    isOnBreak: false,
    totalBreakMinutes: 0,
    currentWorkMinutes: 0,
  });
  const [workTimer, setWorkTimer] = useState('00:00:00');
  const [breakTimer, setBreakTimer] = useState('00:00');
  const [actionLoading, setActionLoading] = useState(false);
  const [geofencingEnabled, setGeofencingEnabled] = useState(false);
  const [deleteLoadingId, setDeleteLoadingId] = useState<string | null>(null);
  const workTimerRef = useRef<NodeJS.Timeout | null>(null);
  const breakTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Generic confirmation dialog
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean; title: string; message: string;
    variant: 'danger' | 'warning' | 'info' | 'success';
    confirmText: string; onConfirm: (input?: string) => void;
    showInput?: boolean; inputPlaceholder?: string; inputRequired?: boolean; inputLabel?: string;
  }>({ open: false, title: '', message: '', variant: 'info', confirmText: 'Confirm', onConfirm: () => {} });

  const openConfirm = (opts: Omit<typeof confirmDialog, 'open'>) => setConfirmDialog({ ...opts, open: true });
  const closeConfirm = () => setConfirmDialog(prev => ({ ...prev, open: false }));

  // Corrections state
  const [corrections, setCorrections] = useState<AttendanceCorrection[]>([]);
  const [correctionsLoading, setCorrectionsLoading] = useState(false);
  const [correctionsStatus, setCorrectionsStatus] = useState('');

  // Edit attendance modal
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState<AttendanceRecord | null>(null);
  const [editForm, setEditForm] = useState({
    checkIn: '',
    checkOut: '',
    status: '',
    waiveLate: false,
    leaveTypeId: '',
    notes: '',
    workLocation: 'OFFICE',
    modifyReason: '',
  });
  const [editLoading, setEditLoading] = useState(false);
  const [leaveBalanceOptions, setLeaveBalanceOptions] = useState<LeaveBalanceOption[]>([]);
  const [leaveBalancesLoading, setLeaveBalancesLoading] = useState(false);
  const [existingApprovedLeave, setExistingApprovedLeave] = useState<{
    leaveTypeId: string;
    leaveTypeName: string;
    isHrGranted: boolean;
  } | null>(null);

  // Add attendance modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [addForm, setAddForm] = useState({
    employeeId: '',
    date: '',
    checkIn: '',
    checkOut: '',
    status: 'PRESENT',
    isLate: false,
    leaveTypeId: '',
    workLocation: 'OFFICE',
    notes: '',
    modifyReason: '',
  });
  const [addLoading, setAddLoading] = useState(false);
  const [addFormIsWeekend, setAddFormIsWeekend] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [employeeMonth, setEmployeeMonth] = useState<{
    totalHours: number;
    weekdayHolidays: number;
    weekdayHolidaysToDate: number;
    openCheckIn: string | null;
  } | null>(null);
  const [employeeMonthRefresh, setEmployeeMonthRefresh] = useState(0);

  const isAdmin = user?.role === 'ADMIN';
  const isHR = user?.role === 'HR';
  const attendanceScope = getPermissionScope('attendance', 'view');
  const canViewOthers = attendanceScope === 'ALL' || attendanceScope === 'DEPARTMENT';
  const canManage = hasPermission('attendance', 'manage');
  const canCheckInOut = !!user?.employee;

  // Update clock every second (from server time)
  useEffect(() => {
    setCurrentTime(serverTime);
  }, [serverTime]);

  const fetchEmployeeLeaveOptions = useCallback(async (employeeId: string, dateStr: string) => {
    if (!token || !employeeId || !dateStr) return;
    setLeaveBalancesLoading(true);
    try {
      const year = new Date(dateStr).getFullYear();
      const [balRes, leaveRes] = await Promise.all([
        fetch(`/api/leave/balance?employeeId=${employeeId}&year=${year}`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`/api/leave/requests?employeeId=${employeeId}&onDate=${dateStr}&limit=1`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      if (balRes.ok) {
        const balData = await balRes.json();
        setLeaveBalanceOptions(balData.data || []);
      }

      if (leaveRes.ok) {
        const leaveData = await leaveRes.json();
        const req = leaveData.data?.[0];
        if (req) {
          const isHrGranted = typeof req.reason === 'string' && req.reason.startsWith('[HR Granted via Attendance]');
          setExistingApprovedLeave({
            leaveTypeId: req.leaveTypeId,
            leaveTypeName: req.leaveType?.name || 'Leave',
            isHrGranted,
          });
          setEditForm((prev) => ({ ...prev, leaveTypeId: req.leaveTypeId }));
          setAddForm((prev) => ({ ...prev, leaveTypeId: req.leaveTypeId }));
        } else {
          setExistingApprovedLeave(null);
        }
      }
    } catch (error) {
      console.error('Failed to fetch leave options:', error);
    } finally {
      setLeaveBalancesLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!showEditModal || !editingRecord || editForm.status !== 'ON_LEAVE') return;
    const empId =
      editingRecord.employee?.id ||
      employees.find(
        (e) =>
          `${e.firstName} ${e.lastName}`.trim() ===
          `${editingRecord.employee?.firstName || ''} ${editingRecord.employee?.lastName || ''}`.trim()
      )?.id;
    if (!empId) return;
    const dateStr = editingRecord.date.split('T')[0];
    fetchEmployeeLeaveOptions(empId, dateStr);
  }, [showEditModal, editingRecord, editForm.status, employees, fetchEmployeeLeaveOptions]);

  useEffect(() => {
    if (!showAddModal || addForm.status !== 'ON_LEAVE' || !addForm.employeeId || !addForm.date) return;
    fetchEmployeeLeaveOptions(addForm.employeeId, addForm.date);
  }, [showAddModal, addForm.status, addForm.employeeId, addForm.date, fetchEmployeeLeaveOptions]);

  // ===== FETCH FUNCTIONS =====

  const fetchAttendanceStatus = useCallback(async () => {
    if (!user?.employee || !token) return;
    try {
      const res = await fetch('/api/attendance/status', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const result = await res.json();
        const data = result.data || result;

        const isCheckedIn = data.status === 'CHECKED_IN';
        const isCheckedOut = data.status === 'CHECKED_OUT';
        const activeBreak = data.breaks?.find((b: { endTime?: string }) => !b.endTime);

        setAttendanceStatus({
          isCheckedIn,
          isCheckedOut,
          checkInTime: data.checkIn,
          checkOutTime: data.checkOut,
          isOnBreak: data.isOnBreak || !!activeBreak,
          breakStartTime: activeBreak?.startTime,
          totalBreakMinutes: data.totalBreakMinutes || 0,
          currentWorkMinutes: data.currentWorkMinutes || 0,
          workHours: data.workHours,
          isLate: data.isLate,
          lateMinutes: data.lateMinutes,
          shift: data.shift,
        });
      }
    } catch (error) {
      console.error('Failed to fetch status:', error);
    }
  }, [token, user?.employee]);

  // Work timer - separate ref from break timer
  useEffect(() => {
    if (workTimerRef.current) clearInterval(workTimerRef.current);

    if (attendanceStatus.isCheckedIn && attendanceStatus.checkInTime && !attendanceStatus.isCheckedOut) {
      const updateWorkTimer = () => {
        const checkIn = new Date(attendanceStatus.checkInTime!);
        const now = new Date();
        let diff = Math.floor((now.getTime() - checkIn.getTime()) / 1000);
        // Subtract completed break minutes
        diff -= (attendanceStatus.totalBreakMinutes || 0) * 60;
        // If currently on break, subtract current break time too
        if (attendanceStatus.isOnBreak && attendanceStatus.breakStartTime) {
          const breakStart = new Date(attendanceStatus.breakStartTime);
          diff -= Math.floor((now.getTime() - breakStart.getTime()) / 1000);
        }
        if (diff < 0) diff = 0;
        const hours = Math.floor(diff / 3600).toString().padStart(2, '0');
        const minutes = Math.floor((diff % 3600) / 60).toString().padStart(2, '0');
        const seconds = (diff % 60).toString().padStart(2, '0');
        setWorkTimer(`${hours}:${minutes}:${seconds}`);
      };
      updateWorkTimer();
      workTimerRef.current = setInterval(updateWorkTimer, 1000);
    } else if (attendanceStatus.isCheckedOut && attendanceStatus.workHours) {
      const totalSec = Math.round(attendanceStatus.workHours * 3600);
      const hours = Math.floor(totalSec / 3600).toString().padStart(2, '0');
      const minutes = Math.floor((totalSec % 3600) / 60).toString().padStart(2, '0');
      const seconds = (totalSec % 60).toString().padStart(2, '0');
      setWorkTimer(`${hours}:${minutes}:${seconds}`);
    } else {
      setWorkTimer('00:00:00');
    }

    return () => {
      if (workTimerRef.current) clearInterval(workTimerRef.current);
    };
  }, [attendanceStatus]);

  // Break timer - separate ref
  useEffect(() => {
    if (breakTimerRef.current) clearInterval(breakTimerRef.current);

    if (attendanceStatus.isOnBreak && attendanceStatus.breakStartTime) {
      const updateBreakTimer = () => {
        const breakStart = new Date(attendanceStatus.breakStartTime!);
        const now = new Date();
        const diff = Math.floor((now.getTime() - breakStart.getTime()) / 1000);
        const minutes = Math.floor(diff / 60).toString().padStart(2, '0');
        const seconds = (diff % 60).toString().padStart(2, '0');
        setBreakTimer(`${minutes}:${seconds}`);
      };
      updateBreakTimer();
      breakTimerRef.current = setInterval(updateBreakTimer, 1000);
    } else {
      setBreakTimer('00:00');
    }

    return () => {
      if (breakTimerRef.current) clearInterval(breakTimerRef.current);
    };
  }, [attendanceStatus.isOnBreak, attendanceStatus.breakStartTime]);

  const fetchEmployees = useCallback(async () => {
    if (!canViewOthers || !token) return;
    try {
      const deptParam = attendanceScope === 'DEPARTMENT' && user?.employee?.department?.id
        ? `&departmentId=${user.employee.department.id}` : '';
      const res = await fetch(`/api/employees?limit=500${deptParam}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const result = await res.json();
        setEmployees(result.data || []);
      }
    } catch (error) {
      console.error('Failed to fetch employees:', error);
    }
  }, [token, canViewOthers, attendanceScope, user?.employee?.department?.id]);

  const fetchShifts = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/shifts', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const result = await res.json();
        setShifts(result.data || []);
      }
    } catch (error) {
      console.error('Failed to fetch shifts:', error);
    }
  }, [token]);

  const fetchCorrections = useCallback(async () => {
    if (!canManage || !token) return;
    setCorrectionsLoading(true);
    try {
      const params = new URLSearchParams();
      if (correctionsStatus) params.append('status', correctionsStatus);
      const res = await fetch(`/api/attendance/corrections?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setCorrections(data.data || []);
      }
    } catch (error) {
      console.error('Failed to fetch corrections:', error);
    } finally {
      setCorrectionsLoading(false);
    }
  }, [token, canManage, correctionsStatus]);

  const fetchAttendance = useCallback(async () => {
    if (!token) return;
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (startDate) params.append('startDate', startDate);
      if (endDate) params.append('endDate', endDate);
      if (statusFilter) params.append('status', statusFilter);
      if (employeeFilter) params.append('employeeId', employeeFilter);
      params.append('limit', '100');

      const endpoint = (isAdmin || isHR) ? `/api/attendance/monitor?${params}` : `/api/attendance?${params}`;

      const res = await fetch(endpoint, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) {
        const result = await res.json();
        const recordsData = result.data || result.records || result.attendance || result;
        setRecords(Array.isArray(recordsData) ? recordsData : []);
        // Use API-provided stats (computed from ALL records, not just paginated)
        if (result.stats) {
          setApiStats(result.stats);
        } else {
          setApiStats(null);
        }
      } else {
        setRecords([]);
        setApiStats(null);
      }
    } catch (error) {
      console.error('Failed to fetch attendance:', error);
      setRecords([]);
      setApiStats(null);
    } finally {
      setLoading(false);
    }
  }, [token, startDate, endDate, statusFilter, employeeFilter, isAdmin, isHR]);

  // Get selected shift for calendar props
  const getSelectedShift = useCallback((): Shift | null => {
    // If admin/HR selected a specific employee, use their shift
    if (employeeFilter) {
      const employee = employees.find(e => e.id === employeeFilter);
      if (employee?.shiftId) {
        return shifts.find(s => s.id === employee.shiftId) || null;
      }
    }
    // For regular employees viewing own attendance, use their shift from status API
    if (!canViewOthers && attendanceStatus.shift) {
      return attendanceStatus.shift;
    }
    return shifts.length > 0 ? shifts[0] : null;
  }, [employeeFilter, employees, shifts, canViewOthers, attendanceStatus.shift]);

  const selectedShift = getSelectedShift();

  useEffect(() => {
    if (!token || !canViewOthers || !employeeFilter) {
      setEmployeeMonth(null);
      return;
    }
    let cancelled = false;
    const now = new Date();
    const start = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const end = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    const todayKey = todayDatePKT(now);
    (async () => {
      try {
        const res = await fetch(`/api/attendance?startDate=${start}&endDate=${end}&employeeId=${employeeFilter}&limit=100`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const result = await res.json();
        const records = result.data || result.records || result.attendance || [];
        const arr = Array.isArray(records) ? records : [];
        const workedFromStats = Number(result.stats?.totalHours);
        const weekdayHolidayDates = arr.filter((r: { status: string; date: string }) => {
          if (r.status !== 'HOLIDAY') return false;
          const key = r.date.length > 10 ? r.date.substring(0, 10) : r.date;
          const weekday = new Date(`${key}T12:00:00`).getDay();
          return weekday !== 0 && weekday !== 6;
        }).map((r: { date: string }) => (r.date.length > 10 ? r.date.substring(0, 10) : r.date));
        const open = arr.find((r: { date: string; checkIn?: string; checkOut?: string; workHours?: number }) => {
          const key = r.date.length > 10 ? r.date.substring(0, 10) : r.date;
          return key === todayKey && r.checkIn && !r.checkOut && !r.workHours;
        });
        if (!cancelled) {
          setEmployeeMonth({
            totalHours: Number.isFinite(workedFromStats)
              ? workedFromStats
              : arr.reduce((sum: number, r: { workHours?: number }) => sum + (Number(r.workHours) || 0), 0),
            weekdayHolidays: weekdayHolidayDates.length,
            weekdayHolidaysToDate: weekdayHolidayDates.filter((key: string) => key <= todayKey).length,
            openCheckIn: open?.checkIn || null,
          });
        }
      } catch {
        if (!cancelled) setEmployeeMonth(null);
      }
    })();
    return () => { cancelled = true; };
  }, [token, canViewOthers, employeeFilter, employeeMonthRefresh]);

  // Month handling
  const handleMonthChange = (monthValue: string) => {
    setSelectedMonth(monthValue);
    if (monthValue) {
      const [year, month] = monthValue.split('-').map(Number);
      const lastDayNum = new Date(year, month, 0).getDate();
      setStartDate(`${year}-${String(month).padStart(2, '0')}-01`);
      setEndDate(`${year}-${String(month).padStart(2, '0')}-${String(lastDayNum).padStart(2, '0')}`);
    }
  };

  const getMonthOptions = () => {
    const options = [];
    const currentYear = new Date().getFullYear();
    for (let month = 1; month <= 12; month++) {
      const monthDate = new Date(currentYear, month - 1, 1);
      options.push({
        value: `${currentYear}-${String(month).padStart(2, '0')}`,
        label: monthDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
      });
    }
    for (let month = 1; month <= 12; month++) {
      const monthDate = new Date(currentYear - 1, month - 1, 1);
      options.push({
        value: `${currentYear - 1}-${String(month).padStart(2, '0')}`,
        label: monthDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
      });
    }
    return options.reverse();
  };

  // Sync month selector with date range
  useEffect(() => {
    if (startDate && endDate) {
      const start = new Date(startDate);
      const end = new Date(endDate);
      const isFirstDay = start.getDate() === 1;
      const isLastDay = end.getDate() === new Date(end.getFullYear(), end.getMonth() + 1, 0).getDate();
      if (isFirstDay && isLastDay && start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear()) {
        setSelectedMonth(`${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}`);
      }
    }
  }, [startDate, endDate]);

  const fetchGeofenceSettings = useCallback(async () => {
    if (!token || !canCheckInOut) return;
    try {
      const res = await fetch('/api/settings/geofence', { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        const data = await res.json();
        setGeofencingEnabled(!!data.data?.geofencingEnabled);
      }
    } catch {
      /* optional */
    }
  }, [token, canCheckInOut]);

  // Initial load
  useEffect(() => {
    if (token) {
      fetchAttendance();
      fetchAttendanceStatus();
      fetchEmployees();
      fetchCorrections();
      fetchShifts();
      fetchGeofenceSettings();
    }
  }, [token, fetchAttendance, fetchAttendanceStatus, fetchEmployees, fetchCorrections, fetchShifts, fetchGeofenceSettings]);

  useEffect(() => {
    const tab = new URLSearchParams(window.location.search).get('tab');
    setActiveTab(tab === 'corrections' ? 'corrections' : 'records');
  }, []);

  // ===== ACTION HANDLERS =====

  const handleCheckInClick = () => {
    openConfirm({ title: 'Confirm Check In', message: 'Ready to start your work day?', variant: 'success', confirmText: '✓ Check In', onConfirm: handleCheckIn });
  };

  const handleCheckOutClick = () => {
    openConfirm({ title: 'Confirm Check Out', message: 'Done for the day? Make sure you have completed your work.', variant: 'danger', confirmText: '✓ Check Out', onConfirm: handleCheckOut });
  };

  const handleCheckIn = async () => {
    closeConfirm();
    setActionLoading(true);
    try {
      let payload: Record<string, unknown> = { workLocation: 'OFFICE' };

      if (geofencingEnabled) {
        try {
          const location = await getBrowserLocation();
          payload = { ...payload, latitude: location.latitude, longitude: location.longitude };
        } catch (err) {
          toast.error(err instanceof Error ? err.message : 'Location required for office check-in');
          return;
        }
      }

      const res = await fetch('/api/attendance/check-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(data.message || 'Checked in successfully!');
        fetchAttendanceStatus();
        fetchAttendance();
      } else {
        toast.error(data.error || 'Check-in failed');
      }
    } catch {
      toast.error('Failed to check in. Please try again.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCheckOut = async () => {
    closeConfirm();
    setActionLoading(true);
    try {
      const res = await fetch('/api/attendance/check-out', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(data.message || 'Checked out successfully!');
        fetchAttendanceStatus();
        fetchAttendance();
      } else {
        toast.error(data.error || 'Check-out failed');
      }
    } catch {
      toast.error('Failed to check out. Please try again.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleStartBreak = async () => {
    setActionLoading(true);
    try {
      const res = await fetch('/api/attendance/break/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        toast.success('Break started');
        fetchAttendanceStatus();
      } else {
        toast.error(data.error || 'Failed to start break');
      }
    } catch {
      toast.error('Failed to start break.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleEndBreak = async () => {
    setActionLoading(true);
    try {
      const res = await fetch('/api/attendance/break/end', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(data.message || 'Break ended');
        fetchAttendanceStatus();
      } else {
        toast.error(data.error || 'Failed to end break');
      }
    } catch {
      toast.error('Failed to end break.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCorrectionDecision = (correction: AttendanceCorrection, status: 'APPROVED' | 'REJECTED') => {
    if (!canManage) return;
    const isReject = status === 'REJECTED';
    openConfirm({
      title: isReject ? 'Reject Correction' : 'Approve Correction',
      message: isReject ? 'Please provide a reason for rejecting this correction request.' : 'Add optional remarks for this approval.',
      variant: isReject ? 'danger' : 'success',
      confirmText: isReject ? 'Reject' : 'Approve',
      showInput: true,
      inputPlaceholder: isReject ? 'Rejection reason...' : 'Approval remarks (optional)...',
      inputRequired: isReject,
      inputLabel: isReject ? 'Rejection Reason' : 'Remarks',
      onConfirm: async (remarks?: string) => {
        closeConfirm();
        try {
          const res = await fetch(`/api/attendance/corrections/${correction.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ status, rejectionReason: remarks || undefined }),
          });
          const data = await res.json();
          if (res.ok) {
            toast.success(data.message || `Request ${status.toLowerCase()}`);
            fetchCorrections();
          } else {
            toast.error(data.error || 'Failed to update request');
          }
        } catch {
          toast.error('Failed to update request');
        }
      },
    });
  };

  const handleDeleteCorrection = (correction: AttendanceCorrection) => {
    openConfirm({
      title: 'Delete Correction Record',
      message: `Delete this correction record for ${correction.employee ? correction.employee.firstName + ' ' + correction.employee.lastName : '—'}? This action cannot be undone.`,
      variant: 'danger',
      confirmText: 'Delete',
      onConfirm: async () => {
        closeConfirm();
        try {
          const res = await fetch(`/api/attendance/corrections/${correction.id}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          });
          const data = await res.json();
          if (res.ok) {
            toast.success(data.message || 'Correction record deleted');
            fetchCorrections();
          } else {
            toast.error(data.error || 'Failed to delete correction');
          }
        } catch {
          toast.error('Failed to delete correction');
        }
      },
    });
  };

  const handleDeleteAttendance = async (record: AttendanceRecord) => {
    if (!record.id || record.id.startsWith('weekend-')) {
      toast.error('This record cannot be deleted.');
      return;
    }
    openConfirm({
      title: 'Delete Attendance Record',
      message: 'Delete this attendance record? This action cannot be undone.',
      variant: 'danger',
      confirmText: 'Delete Record',
      onConfirm: () => executeDeleteAttendance(record),
    });
  };

  const executeDeleteAttendance = async (record: AttendanceRecord) => {
    closeConfirm();
    setDeleteLoadingId(record.id);
    try {
      const res = await fetch(`/api/attendance?id=${record.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        setRecords(prev => prev.filter(r => r.id !== record.id));
        toast.success(data.message || 'Record deleted');
        setEmployeeMonthRefresh((n) => n + 1);
      } else {
        toast.error(data.error || 'Failed to delete');
      }
    } catch {
      toast.error('Failed to delete record');
    } finally {
      setDeleteLoadingId(null);
    }
  };

  const handleEditAttendance = (record: AttendanceRecord) => {
    if (!record.id || record.id.startsWith('weekend-')) {
      toast.error('This record cannot be edited.');
      return;
    }
    setEditingRecord(record);
    setEditForm({
      checkIn: record.checkIn ? toLocalDatetimeStr(record.checkIn) : '',
      checkOut: record.checkOut ? toLocalDatetimeStr(record.checkOut) : '',
      status: record.status || 'PRESENT',
      waiveLate: false,
      leaveTypeId: '',
      notes: record.notes || '',
      workLocation: record.workLocation || 'OFFICE',
      modifyReason: '',
    });
    setExistingApprovedLeave(null);
    setLeaveBalanceOptions([]);
    setShowEditModal(true);
  };

  const executeSaveEdit = async () => {
    closeConfirm();
    if (!editingRecord) return;
    setEditLoading(true);
    try {
      const payload: Record<string, unknown> = {
        id: editingRecord.id,
        checkIn: editForm.checkIn ? new Date(editForm.checkIn).toISOString() : null,
        checkOut: editForm.checkOut ? new Date(editForm.checkOut).toISOString() : null,
        status: editForm.status,
        notes: editForm.notes.trim() || null,
        workLocation: editForm.workLocation,
        modifyReason: editForm.modifyReason,
      };

      if (editForm.waiveLate) {
        payload.isLate = false;
        payload.lateMinutes = 0;
      } else if (editingRecord.isLate) {
        payload.isLate = true;
        payload.lateMinutes = editingRecord.lateMinutes || 0;
      }

      if (editForm.status === 'ON_LEAVE') {
        const hasEmployeeLeave = existingApprovedLeave && !existingApprovedLeave.isHrGranted;
        if (!hasEmployeeLeave && editForm.leaveTypeId) {
          payload.leaveTypeId = editForm.leaveTypeId;
        }
      }

      const res = await fetch('/api/attendance', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok) {
        setRecords(prev => prev.map(r => (r.id === editingRecord.id ? data.data : r)));
        toast.success('Record updated');
        setEmployeeMonthRefresh((n) => n + 1);
        setShowEditModal(false);
        setEditingRecord(null);
      } else {
        toast.error(data.error || 'Failed to update');
      }
    } catch {
      toast.error('Failed to update record');
    } finally {
      setEditLoading(false);
    }
  };

  const handleSaveEdit = () => {
    if (!editingRecord) return;
    if (!editForm.modifyReason?.trim()) {
      toast.error('Please provide a reason for modification');
      return;
    }
    if (editForm.status === 'ON_LEAVE') {
      const hasEmployeeLeave = existingApprovedLeave && !existingApprovedLeave.isHrGranted;
      if (!hasEmployeeLeave && !editForm.leaveTypeId) {
        toast.error('Please select a leave type');
        return;
      }
    }
    openConfirm({
      title: 'Confirm Edit',
      message: `Save changes to this attendance record? Status: ${editForm.status.replace('_', ' ')}`,
      variant: 'warning',
      confirmText: 'Save Changes',
      onConfirm: executeSaveEdit,
    });
  };

  const handleAddAttendance = (date: string, employeeId?: string) => {
    const dateObj = new Date(date);
    const dateStr = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dateObj.getDate()).padStart(2, '0')}`;
    const localDay = new Date(`${dateStr}T12:00:00`).getDay();
    const isWeekendDay = localDay === 0 || localDay === 6;
    
    // Default check-in/check-out from selected shift (for night shift: check-out is next day)
    const shiftStart = selectedShift?.startTime || '09:00';
    const shiftEnd = selectedShift?.endTime || '18:00';
    const [sH] = shiftStart.split(':').map(Number);
    const [eH] = shiftEnd.split(':').map(Number);
    const isNight = sH > eH;
    
    let checkOutDateStr = dateStr;
    if (isNight) {
      const nextDay = new Date(dateObj);
      nextDay.setDate(nextDay.getDate() + 1);
      checkOutDateStr = `${nextDay.getFullYear()}-${String(nextDay.getMonth() + 1).padStart(2, '0')}-${String(nextDay.getDate()).padStart(2, '0')}`;
    }
    
    setAddForm({
      employeeId: employeeId || employeeFilter || '',
      date: dateStr,
      checkIn: `${dateStr}T${shiftStart}`,
      checkOut: `${checkOutDateStr}T${shiftEnd}`,
      status: 'PRESENT',
      isLate: false,
      leaveTypeId: '',
      workLocation: 'OFFICE',
      notes: '',
      modifyReason: isWeekendDay ? 'Weekend duty (HR manual)' : '',
    });
    setAddFormIsWeekend(isWeekendDay);
    setExistingApprovedLeave(null);
    setLeaveBalanceOptions([]);
    setShowAddModal(true);
  };

  const executeSaveAdd = async () => {
    closeConfirm();
    if (!addForm.employeeId || !addForm.date) {
      toast.error('Employee and date are required');
      return;
    }
    setAddLoading(true);
    try {
      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          employeeId: addForm.employeeId,
          date: addForm.date,
          checkIn: addForm.checkIn ? new Date(addForm.checkIn).toISOString() : null,
          checkOut: addForm.checkOut ? new Date(addForm.checkOut).toISOString() : null,
          status: addForm.status,
          workLocation: addForm.workLocation,
          notes: addForm.notes,
          leaveTypeId: addForm.status === 'ON_LEAVE' ? addForm.leaveTypeId : undefined,
          modifyReason: addForm.modifyReason || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success('Record created');
        setShowAddModal(false);
        setEmployeeMonthRefresh((n) => n + 1);
        fetchAttendance();
      } else {
        toast.error(data.error || 'Failed to create record');
      }
    } catch {
      toast.error('Failed to create record');
    } finally {
      setAddLoading(false);
    }
  };

  const handleSaveAdd = () => {
    if (!addForm.employeeId || !addForm.date) {
      toast.error('Employee and date are required');
      return;
    }
    if (addForm.status === 'ON_LEAVE') {
      if (!addForm.leaveTypeId) {
        toast.error('Please select a leave type');
        return;
      }
      if (!addForm.modifyReason?.trim()) {
        toast.error('Please provide a reason for granting leave');
        return;
      }
    }
    const emp = employees.find(e => e.id === addForm.employeeId);
    const empName = emp ? `${emp.firstName} ${emp.lastName}` : 'this employee';
    openConfirm({
      title: 'Confirm Add Record',
      message: `Create ${addForm.status.replace('_', ' ')} attendance record for ${empName} on ${addForm.date}?`,
      variant: 'info',
      confirmText: 'Add Record',
      onConfirm: executeSaveAdd,
    });
  };

  const handleDownload = async (format: 'csv' | 'pdf' = 'csv') => {
    try {
      const params = new URLSearchParams();
      if (startDate) params.append('startDate', startDate);
      if (endDate) params.append('endDate', endDate);
      if (employeeFilter) params.append('employeeId', employeeFilter);
      if (statusFilter) params.append('status', statusFilter);
      params.append('format', format);

      if (format === 'pdf') {
        if (!token) {
          toast.error('Please sign in again');
          return;
        }
        setDownloadingPdf(true);
        toast.success('Preparing PDF…');
        await downloadPdfFromApi(
          `/api/attendance/download?${params}`,
          `attendance_${startDate || 'export'}_to_${endDate || 'export'}.pdf`,
          token
        );
        toast.success('Attendance PDF downloaded');
        return;
      }

      const res = await fetch(`/api/attendance/download?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `attendance-${startDate}-to-${endDate}.csv`;
        a.click();
        window.URL.revokeObjectURL(url);
        toast.success('CSV downloaded');
      } else {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error || 'Download failed');
      }
    } catch (error) {
      console.error('Failed to download:', error);
      toast.error(error instanceof Error ? error.message : 'Download failed');
    } finally {
      setDownloadingPdf(false);
    }
  };

  // ===== HELPERS =====

  const getStatusBadge = (status: string) => {
    const variants: Record<string, 'success' | 'warning' | 'danger' | 'default' | 'info'> = {
      PRESENT: 'success', LATE: 'warning', HALF_DAY: 'info',
      ABSENT: 'danger', ON_LEAVE: 'default', WEEKEND: 'default', HOLIDAY: 'default', NOT_JOINED: 'default',
    };
    const labels: Record<string, string> = { WEEKEND: 'Weekend Off', HOLIDAY: 'Holiday', NOT_JOINED: 'Not Joined' };
    return <Badge variant={variants[status] || 'default'}>{labels[status] || status.replace('_', ' ')}</Badge>;
  };

  // Convert a UTC date string to PKT "YYYY-MM-DDTHH:MM" for datetime-local inputs
  const toLocalDatetimeStr = (dateStr: string) => {
    const d = new Date(dateStr);
    const parts = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: TZ }).formatToParts(d);
    const get = (t: string) => parts.find(p => p.type === t)?.value || '00';
    return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
  };

  const formatTimeStr = (dateString?: string) => {
    if (!dateString) return '--:--:--';
    return new Date(dateString).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: TZ });
  };

  const countLocationFromRecords = (items: AttendanceRecord[]) => {
    let office = 0;
    let remote = 0;
    let hybrid = 0;
    for (const record of items) {
      if (record.status !== 'PRESENT' && record.status !== 'HALF_DAY') continue;
      const loc = (record.workLocation || 'OFFICE').toUpperCase();
      if (loc === 'REMOTE') remote++;
      else if (loc === 'HYBRID') hybrid++;
      else office++;
    }
    return { office, remote, hybrid };
  };

  const recordsArray = Array.isArray(records) ? records : [];
  // Use server-computed stats (from ALL records) when available, fallback to client-side
  const computedLateCount = recordsArray.filter(
    r => r.isLate === true && r.employee?.autoPresentAttendance !== true
  ).length;
  const fallbackLocation = countLocationFromRecords(recordsArray);
  const stats = apiStats ? {
    present: apiStats.present ?? 0,
    halfDay: apiStats.halfDay ?? 0,
    late: apiStats.late ?? 0,
    absent: apiStats.absent ?? 0,
    onLeave: apiStats.onLeave ?? 0,
    weekend: apiStats.weekend ?? 0,
    holiday: apiStats.holiday ?? 0,
    totalHours: apiStats.totalHours ?? 0,
    office: apiStats.office ?? fallbackLocation.office,
    remote: apiStats.remote ?? fallbackLocation.remote,
    hybrid: apiStats.hybrid ?? fallbackLocation.hybrid,
  } : {
    present: recordsArray.filter(r => r.status === 'PRESENT').length,
    halfDay: recordsArray.filter(r => r.status === 'HALF_DAY').length,
    late: computedLateCount,
    absent: countPayrollAbsentDays(recordsArray),
    onLeave: recordsArray.filter(r => r.status === 'ON_LEAVE').length,
    weekend: recordsArray.filter(r => r.status === 'WEEKEND').length,
    holiday: recordsArray.filter(r => r.status === 'HOLIDAY').length,
    totalHours: recordsArray.reduce((sum, r) => sum + (r.workHours || 0), 0),
    ...fallbackLocation,
  };

  // ===== RENDER =====

  return (
    <>
      <div className="space-y-6" suppressHydrationWarning>
        {/* Page Header */}
        <div className="relative overflow-hidden bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-700 rounded-2xl p-6 text-white">
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full -translate-y-1/2 translate-x-1/3" />
          <div className="absolute bottom-0 left-0 w-32 h-32 bg-white/5 rounded-full translate-y-1/2 -translate-x-1/3" />
          <div className="relative flex items-center gap-4">
            <div className="w-12 h-12 bg-white/20 backdrop-blur-sm rounded-xl flex items-center justify-center">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            </div>
            <div>
              <h1 className="text-2xl font-bold">{canViewOthers ? 'Attendance Management' : 'My Attendance'}</h1>
              <p className="text-teal-100 text-sm mt-0.5">{canViewOthers ? 'Monitor and manage employee attendance' : 'Track your attendance and work hours'}</p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 bg-slate-100 p-1 rounded-xl w-fit">
          <button
            onClick={() => setActiveTab('records')}
            className={`px-5 py-2 rounded-lg text-sm font-semibold transition-all flex items-center gap-2 ${
              activeTab === 'records' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            Records
          </button>
          <button
            onClick={() => setActiveTab('corrections')}
            className={`px-5 py-2 rounded-lg text-sm font-semibold transition-all flex items-center gap-2 ${
              activeTab === 'corrections' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
            Corrections
          </button>
        </div>

        {/* ===== RECORDS TAB ===== */}
        {activeTab === 'records' && (
          <div className="space-y-5">
            {(!canViewOthers || employeeFilter) && (
            <div className="@container">
            <div className="grid grid-cols-2 gap-3 @min-[40rem]:grid-cols-5">
              {[
                { label: 'Present', detail: 'checked in', value: String(stats.present), alert: false, icon: 'M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
                { label: 'Half day', detail: 'partial day', value: String(stats.halfDay), alert: false, icon: 'M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998z' },
                { label: 'On leave', detail: 'approved', value: String(stats.onLeave), alert: false, icon: 'M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5' },
                { label: 'Late', detail: 'came in late', value: String(stats.late), alert: true, icon: 'M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z' },
                { label: 'Absent', detail: 'no check-in', value: Number.isInteger(stats.absent) ? String(stats.absent) : stats.absent.toFixed(1), alert: true, icon: 'M9.75 9.75l4.5 4.5m0-4.5l-4.5 4.5M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
                { label: 'Weekend', detail: 'off days', value: String(stats.weekend), alert: false, icon: 'M12 3v2.25m6.364.386l-1.591 1.591M21 12h-2.25m-.386 6.364l-1.591-1.591M12 18.75V21m-4.773-4.227l-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z' },
                { label: 'Office', detail: 'at office', value: String(stats.office), alert: false, icon: 'M3.75 21h16.5M4.5 3h15M5.25 3v18m13.5-18v18M9 6.75h1.5m-1.5 3h1.5m-1.5 3h1.5m3-6H15m-1.5 3H15m-1.5 3H15M9 21v-3.375c0-.621.504-1.125 1.125-1.125h3.75c.621 0 1.125.504 1.125 1.125V21' },
                { label: 'Remote', detail: 'from home', value: String(stats.remote), alert: false, icon: 'M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25' },
                { label: 'Hybrid', detail: 'mixed', value: String(stats.hybrid), alert: false, icon: 'M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5' },
                ...(!canViewOthers ? [{ label: 'Hours', detail: 'worked', value: formatAttendanceHours(stats.totalHours), alert: false, icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z' }] : []),
              ].map((stat) => (
                <div
                  key={stat.label}
                  className={`relative flex min-w-0 flex-col overflow-hidden rounded-2xl border px-4 py-4 shadow-sm ${
                    stat.alert
                      ? 'border-rose-200 bg-gradient-to-br from-rose-100/90 via-rose-50/80 to-white'
                      : 'border-emerald-200 bg-gradient-to-br from-emerald-100/90 via-emerald-50/80 to-white'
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
                </div>
              ))}
            </div>
            </div>
            )}

            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm">
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  {canViewOthers && (
                    <div>
                      <label className="mb-1.5 block text-[11px] font-medium text-slate-500">Employee</label>
                      <Select
                        value={employeeFilter}
                        onChange={(e) => setEmployeeFilter(e.target.value)}
                        options={[
                          { value: '', label: 'All Employees' },
                          ...employees.map(emp => ({
                            value: emp.id,
                            label: `${emp.employeeCode || ''} - ${emp.firstName} ${emp.lastName}`,
                          })),
                        ]}
                      />
                    </div>
                  )}
                  <div>
                    <label className="mb-1.5 block text-[11px] font-medium text-slate-500">Month</label>
                    <Select
                      value={selectedMonth}
                      onChange={(e) => handleMonthChange(e.target.value)}
                      options={[{ value: '', label: 'Custom Range' }, ...getMonthOptions()]}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[11px] font-medium text-slate-500">From</label>
                    <Input type="date" value={startDate} onChange={(e) => { setStartDate(e.target.value); setSelectedMonth(''); }} />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[11px] font-medium text-slate-500">To</label>
                    <Input type="date" value={endDate} onChange={(e) => { setEndDate(e.target.value); setSelectedMonth(''); }} />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[11px] font-medium text-slate-500">Status</label>
                    <Select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      options={[
                        { value: '', label: 'All Status' },
                        { value: 'PRESENT', label: 'Present' },
                        { value: 'LATE', label: 'Late' },
                        { value: 'HALF_DAY', label: 'Half Day' },
                        { value: 'ABSENT', label: 'Absent' },
                        { value: 'ON_LEAVE', label: 'On Leave' },
                        { value: 'WEEKEND', label: 'Weekend' },
                        { value: 'HOLIDAY', label: 'Holiday' },
                      ]}
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button onClick={fetchAttendance} className="rounded-full bg-emerald-600 px-4 text-sm text-white hover:bg-emerald-700">
                    Apply filters
                  </Button>
                </div>
              </div>
            </div>

            {/* Export Bar — shows context about what will be downloaded */}
            {canViewOthers && recordsArray.length > 0 && (
              <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white px-4 py-3 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">
                    {employeeFilter
                      ? `${employees.find(e => e.id === employeeFilter)?.firstName || ''} ${employees.find(e => e.id === employeeFilter)?.lastName || ''}`.trim()
                      : 'All employees'}
                    {statusFilter && <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">{statusFilter.replace('_', ' ')}</span>}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {new Date(startDate + 'T00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – {new Date(endDate + 'T00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    {' · '}{recordsArray.length} record{recordsArray.length !== 1 ? 's' : ''}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => handleDownload('csv')} className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                    CSV
                  </button>
                  <button
                    onClick={() => handleDownload('pdf')}
                    disabled={downloadingPdf}
                    className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-3.5 py-1.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" /></svg>
                    {downloadingPdf ? 'Preparing…' : 'PDF'}
                  </button>
                </div>
              </div>
            )}

            {canViewOthers && employeeFilter && employeeMonth && (
              <EmployeeMonthHours
                totalHours={employeeMonth.totalHours}
                weekdayHolidays={employeeMonth.weekdayHolidays}
                weekdayHolidaysToDate={employeeMonth.weekdayHolidaysToDate}
                standardWorkHours={selectedShift?.standardWorkHours}
                liveHours={employeeMonth.openCheckIn && !isStaleOpenSession(new Date(employeeMonth.openCheckIn), selectedShift?.standardWorkHours, currentTime)
                  ? Math.max(0, (currentTime.getTime() - new Date(employeeMonth.openCheckIn).getTime()) / (1000 * 60 * 60))
                  : 0}
              />
            )}

            {/* Records View */}
            <Card padding={false} className="overflow-hidden">
              <CardHeader>
                <div className="flex items-center justify-between w-full">
                  <CardTitle className="text-base">
                    {canViewOthers
                      ? employeeFilter
                        ? `${employees.find(e => e.id === employeeFilter)?.firstName || ''} ${employees.find(e => e.id === employeeFilter)?.lastName || ''}`
                        : 'All Employees'
                      : 'My Attendance'}
                  </CardTitle>

                </div>
              </CardHeader>
              <CardContent>
                {/* All Employees flat table — when no specific employee selected */}
                {canViewOthers && !employeeFilter ? (
                  <AllEmployeesTable
                    records={recordsArray}
                    onEdit={handleEditAttendance}
                    onDelete={handleDeleteAttendance}
                    canEdit={canManage}
                    deleteLoadingId={deleteLoadingId}
                    formatTimeStr={formatTimeStr}
                    getStatusBadge={getStatusBadge}
                  />
                ) : (
                  <AttendanceCalendar
                    records={recordsArray}
                    startDate={startDate}
                    endDate={endDate}
                    onEdit={handleEditAttendance}
                    onDelete={handleDeleteAttendance}
                    onAddAttendance={handleAddAttendance}
                    canEdit={canManage}
                    deleteLoadingId={deleteLoadingId}
                    selectedEmployeeId={employeeFilter}
                    shiftName={selectedShift?.name || 'General'}
                    shiftStartTime={selectedShift?.startTime || '09:00'}
                    shiftEndTime={selectedShift?.endTime || '18:00'}
                    standardWorkHours={selectedShift?.standardWorkHours || 9}
                    graceTime={selectedShift?.graceTime || 15}
                    earlyCheckInGrace={selectedShift?.earlyCheckInGrace || 30}
                    checkOutGrace={selectedShift?.checkOutGrace || 15}
                    breakDuration={selectedShift?.breakDuration || 60}
                    workDays={selectedShift?.workDays}
                    employeeEffectiveStartDate={(() => {
                      const emp = employeeFilter
                        ? employees.find((e) => e.id === employeeFilter)
                        : null;
                      const start = getEffectiveAttendanceStartDate(emp ?? undefined);
                      return start ? formatDate(start) : null;
                    })()}
                    autoPresentAttendance={
                      employeeFilter
                        ? employees.find(e => e.id === employeeFilter)?.autoPresentAttendance === true
                        : user?.employee?.autoPresentAttendance === true
                    }
                  />
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* ===== CORRECTIONS TAB ===== */}
        {activeTab === 'corrections' && (
          canManage ? (
            <div className="space-y-4">
              {/* Status filters - pill style like leave page */}
              <div className="flex gap-2 flex-wrap">
                {[
                  { value: '', label: 'All' },
                  { value: 'PENDING', label: 'Pending' },
                  { value: 'APPROVED', label: 'Approved' },
                  { value: 'REJECTED', label: 'Rejected' },
                ].map(f => (
                  <button key={f.value} onClick={() => setCorrectionsStatus(f.value)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      correctionsStatus === f.value
                        ? 'bg-emerald-100 text-emerald-700 ring-1 ring-emerald-300'
                        : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50'
                    }`}>
                    {f.label} ({f.value === '' ? corrections.length : corrections.filter(c => c.status === f.value).length})
                  </button>
                ))}
              </div>

              {/* Correction cards */}
              {correctionsLoading ? (
                <div className="space-y-3">
                  {[1,2,3].map(i => (
                    <div key={i} className="bg-white border border-slate-200 rounded-2xl p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex items-center gap-2"><div className="skeleton h-4 w-32 rounded-lg" /><div className="skeleton h-4 w-16 rounded-lg" /></div>
                          <div className="flex items-center gap-3"><div className="skeleton h-3 w-20 rounded-lg" /><div className="skeleton h-3 w-36 rounded-lg" /></div>
                        </div>
                        <div className="skeleton h-6 w-20 rounded-full" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : corrections.length > 0 ? (
                <div className="space-y-3">
                  {corrections.map(c => {
                    const fmtTime = (iso?: string | null) => {
                      if (!iso) return null;
                      try { return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: TZ }); } catch { return iso; }
                    };
                    return (
                      <div key={c.id} className="bg-white border border-slate-200 rounded-2xl p-4 hover:shadow-md transition-all">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            {/* Employee name + code + date */}
                            <div className="flex items-center gap-2 mb-1">
                              <h3 className="font-bold text-slate-900 text-sm">
                                {c.employee ? `${c.employee.firstName} ${c.employee.lastName}` : '—'}
                              </h3>
                              {c.employee?.employeeCode && <Badge variant="info" size="sm">{c.employee.employeeCode}</Badge>}
                              <span className="text-xs text-slate-400">•</span>
                              <span className="text-xs text-slate-500 font-medium">
                                {new Date(c.date).toLocaleDateString('en-PK', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}
                              </span>
                            </div>

                            {/* Reason */}
                            <p className="text-xs text-slate-500 mt-1">{c.reason}</p>

                            {/* Requested times */}
                            {(c.requestedCheckIn || c.requestedCheckOut) && (
                              <div className="flex items-center gap-3 mt-2 text-xs">
                                {c.requestedCheckIn && (
                                  <span className="inline-flex items-center gap-1 bg-blue-50 text-blue-600 px-2 py-0.5 rounded-full">
                                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 16l-4-4m0 0l4-4m-4 4h14" /></svg>
                                    In: {fmtTime(c.requestedCheckIn)}
                                  </span>
                                )}
                                {c.requestedCheckOut && (
                                  <span className="inline-flex items-center gap-1 bg-orange-50 text-orange-600 px-2 py-0.5 rounded-full">
                                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16l4-4m0 0l-4-4m4 4H3" /></svg>
                                    Out: {fmtTime(c.requestedCheckOut)}
                                  </span>
                                )}
                              </div>
                            )}

                            {/* Approved info with approver name */}
                            {c.status === 'APPROVED' && c.approvedBy && (
                              <div className="flex items-center gap-1.5 mt-2">
                                <span className="inline-flex items-center gap-1 text-[10px] text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                                  {c.approvedBy.firstName} {c.approvedBy.lastName}
                                </span>
                                {c.approvedAt && <span className="text-[10px] text-slate-400">on {new Date(c.approvedAt).toLocaleDateString('en-PK', { day: '2-digit', month: 'short' })}</span>}
                                {c.rejectionReason && <span className="text-[10px] text-emerald-600 italic">&ldquo;{c.rejectionReason}&rdquo;</span>}
                              </div>
                            )}
                            {/* Rejected info with rejecter name */}
                            {c.status === 'REJECTED' && (
                              <div className="flex items-center gap-1.5 mt-2">
                                {c.approvedBy && (
                                  <span className="inline-flex items-center gap-1 text-[10px] text-red-600 bg-red-50 px-2 py-0.5 rounded-full">
                                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                                    {c.approvedBy.firstName} {c.approvedBy.lastName}
                                  </span>
                                )}
                                {c.rejectionReason && <span className="text-[10px] text-red-600 italic">&ldquo;{c.rejectionReason}&rdquo;</span>}
                              </div>
                            )}
                          </div>

                          {/* Right side: status + actions */}
                          <div className="flex flex-col items-end gap-2 shrink-0">
                            <Badge variant={c.status === 'PENDING' ? 'warning' : c.status === 'APPROVED' ? 'success' : 'danger'}>{c.status}</Badge>
                            {c.status === 'PENDING' && c.employee?.id !== user?.employee?.id ? (
                              <div className="flex gap-1">
                                <button onClick={() => handleCorrectionDecision(c, 'APPROVED')}
                                  className="w-8 h-8 bg-emerald-100 hover:bg-emerald-200 text-emerald-700 rounded-lg flex items-center justify-center text-sm transition-colors">✓</button>
                                <button onClick={() => handleCorrectionDecision(c, 'REJECTED')}
                                  className="w-8 h-8 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg flex items-center justify-center text-sm transition-colors">✕</button>
                              </div>
                            ) : c.status === 'PENDING' ? (
                              <span className="text-[10px] text-slate-400 italic">Own request</span>
                            ) : null}
                            {c.status !== 'PENDING' && (
                              <button onClick={() => handleDeleteCorrection(c)}
                                className="w-8 h-8 bg-slate-100 hover:bg-red-100 text-slate-400 hover:text-red-600 rounded-lg flex items-center justify-center text-sm transition-colors" title="Delete record">
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                              </button>
                            )}
                            <span className="text-[10px] text-slate-400">{new Date(c.createdAt).toLocaleDateString('en-PK', { day: '2-digit', month: 'short' })}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-12 text-center">
                  <svg className="w-10 h-10 text-slate-400 mx-auto mb-2" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15a2.251 2.251 0 012.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25z" /></svg>
                  <h3 className="font-semibold text-slate-700">No Correction Requests</h3>
                  <p className="text-sm text-slate-500">{correctionsStatus ? 'Try a different filter' : 'No correction requests found'}</p>
                </div>
              )}
            </div>
          ) : (
            <AttendanceCorrectionTab employeeId={user?.employee?.id || ''} />
          )
        )}
      </div>

      {/* ===== MODALS ===== */}

      {/* Confirmation Dialog */}
      <ConfirmDialog
        isOpen={confirmDialog.open}
        onClose={closeConfirm}
        onConfirm={(input) => { confirmDialog.onConfirm(input); }}
        title={confirmDialog.title}
        message={confirmDialog.message}
        variant={confirmDialog.variant}
        confirmText={confirmDialog.confirmText}
        showInput={confirmDialog.showInput}
        inputPlaceholder={confirmDialog.inputPlaceholder}
        inputRequired={confirmDialog.inputRequired}
        inputLabel={confirmDialog.inputLabel}
      />

      {/* Edit Modal */}
      {showEditModal && editingRecord && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-slate-900 mb-4">Edit Attendance Record</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Employee</label>
                <input type="text" value={`${editingRecord.employee?.firstName || ''} ${editingRecord.employee?.lastName || ''}`.trim() || 'Unknown'} disabled className="w-full px-3 py-2 bg-slate-100 border border-slate-300 rounded-lg text-slate-600" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Date</label>
                <input type="text" value={editingRecord.date ? new Date(editingRecord.date).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : ''} disabled className="w-full px-3 py-2 bg-slate-100 border border-slate-300 rounded-lg text-slate-600" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
                <select value={editForm.status} onChange={(e) => {
                  const newStatus = e.target.value;
                  const noTimeNeeded = ['ON_LEAVE', 'ABSENT', 'HOLIDAY', 'WEEKEND'].includes(newStatus);
                  setEditForm({ ...editForm, status: newStatus, ...(noTimeNeeded ? { checkIn: '', checkOut: '', waiveLate: false, leaveTypeId: '' } : {}) });
                }} className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 hover:border-slate-300 transition-all duration-200 appearance-none cursor-pointer" style={{ backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e")`, backgroundPosition: 'right 0.5rem center', backgroundSize: '1.5em 1.5em', backgroundRepeat: 'no-repeat', paddingRight: '2.5rem' }}>
                  <option value="PRESENT">Present</option>
                  <option value="ABSENT">Absent</option>
                  <option value="ON_LEAVE">On Leave</option>
                  <option value="HALF_DAY">Half Day</option>
                  <option value="HOLIDAY">Holiday</option>
                </select>
              </div>
              {editForm.status === 'HALF_DAY' && (() => {
                const emp = employees.find(e => `${e.firstName} ${e.lastName}` === `${editingRecord.employee?.firstName || ''} ${editingRecord.employee?.lastName || ''}`);
                const threshold = emp?.shift?.halfDayThresholdMins ?? 240;
                const thresholdH = Math.floor(threshold / 60);
                const thresholdM = threshold % 60;
                let workedMins = 0;
                if (editForm.checkIn && editForm.checkOut) {
                  workedMins = Math.round((new Date(editForm.checkOut).getTime() - new Date(editForm.checkIn).getTime()) / 60000);
                } else if (editingRecord.workHours) {
                  workedMins = Math.round(editingRecord.workHours * 60);
                }
                const workedH = Math.floor(workedMins / 60);
                const workedM = workedMins % 60;
                const isOverThreshold = workedMins >= threshold;
                return (
                  <div className={`rounded-lg p-3 text-sm ${isOverThreshold ? 'bg-amber-50 border border-amber-200 text-amber-700' : 'bg-teal-50 border border-teal-200 text-teal-700'}`}>
                    <div className="flex items-start gap-2">
                      <svg className="w-4 h-4 mt-0.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z" clipRule="evenodd" /></svg>
                      <div>
                        <p className="font-semibold">Half Day Threshold: {thresholdH}h {thresholdM > 0 ? `${thresholdM}m` : ''}</p>
                        {workedMins > 0 && (
                          <p className="mt-0.5">
                            Employee worked <span className="font-bold">{workedH}h {workedM}m</span>
                            {isOverThreshold
                              ? ' — exceeds threshold, consider marking as Present instead'
                              : ' — below threshold, Half Day is appropriate'}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}
              {editForm.status === 'ON_LEAVE' && (
                <div className="rounded-lg border border-purple-200 bg-purple-50 p-3 space-y-3">
                  <div>
                    <p className="text-sm font-semibold text-purple-900">HR Granted Leave</p>
                    <p className="text-xs text-purple-700 mt-1">
                      Selected leave type will be deducted from employee balance. HR can grant leave even when balance is 0.
                    </p>
                  </div>
                  {leaveBalancesLoading ? (
                    <p className="text-sm text-slate-500">Loading leave types...</p>
                  ) : existingApprovedLeave && !existingApprovedLeave.isHrGranted ? (
                    <div className="rounded-md bg-white border border-purple-100 p-3 text-sm text-slate-700">
                      Employee already has approved leave on this date:
                      <span className="font-semibold text-purple-800"> {existingApprovedLeave.leaveTypeName}</span>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">
                        Leave Type <span className="text-rose-500">*</span>
                      </label>
                      <select
                        value={editForm.leaveTypeId}
                        onChange={(e) => setEditForm({ ...editForm, leaveTypeId: e.target.value })}
                        className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500"
                      >
                        <option value="">Select leave type...</option>
                        {leaveBalanceOptions.map((b) => (
                          <option key={b.leaveTypeId} value={b.leaveTypeId}>
                            {b.leaveType} ({b.leaveTypeCode}) — {b.remainingDays} remaining
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}
              {['ON_LEAVE', 'ABSENT', 'HOLIDAY', 'WEEKEND'].includes(editForm.status) ? (
                <div className="bg-slate-50 rounded-lg p-3 text-sm text-slate-500 text-center">
                  {editForm.status === 'ON_LEAVE' ? '📋 Leave day — no check-in/check-out required' : editForm.status === 'ABSENT' ? '❌ Absent — no check-in/check-out required' : editForm.status === 'HOLIDAY' ? '🎉 Holiday — no check-in/check-out required' : '🏖️ Weekend — no check-in/check-out required'}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">Check In</label>
                      <input type="datetime-local" value={editForm.checkIn} onChange={(e) => setEditForm({ ...editForm, checkIn: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">Check Out</label>
                      <input type="datetime-local" value={editForm.checkOut} onChange={(e) => setEditForm({ ...editForm, checkOut: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">Location</label>
                      <select value={editForm.workLocation} onChange={(e) => setEditForm({ ...editForm, workLocation: e.target.value })} className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 hover:border-slate-300 transition-all duration-200 appearance-none cursor-pointer" style={{ backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e")`, backgroundPosition: 'right 0.5rem center', backgroundSize: '1.5em 1.5em', backgroundRepeat: 'no-repeat', paddingRight: '2.5rem' }}>
                        <option value="OFFICE">Office</option>
                        <option value="REMOTE">Remote</option>
                        <option value="HYBRID">Hybrid</option>
                      </select>
                    </div>
                  </div>
                  {editingRecord?.isLate && (editForm.status === 'PRESENT' || editForm.status === 'HALF_DAY') && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-3">
                      <div className="flex items-start gap-2">
                        <input
                          type="checkbox"
                          id="editWaiveLate"
                          checked={editForm.waiveLate}
                          onChange={(e) => setEditForm({ ...editForm, waiveLate: e.target.checked })}
                          className="w-4 h-4 mt-0.5"
                        />
                        <div>
                          <label htmlFor="editWaiveLate" className="text-sm font-medium text-slate-800">
                            Waive Late (HR Approved)
                          </label>
                          <p className="text-xs text-slate-600 mt-0.5">
                            Check-in time stays the same; late mark and late minutes will be removed for payroll and reports.
                          </p>
                        </div>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Late Remark</label>
                        <textarea
                          value={editForm.notes}
                          onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                          placeholder="Optional note for late / waived late (shown in attendance PDF)"
                          rows={2}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white"
                        />
                      </div>
                    </div>
                  )}
                </>
              )}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Reason <span className="text-rose-500">*</span></label>
                <textarea value={editForm.modifyReason} onChange={(e) => setEditForm({ ...editForm, modifyReason: e.target.value })} placeholder="Why are you modifying this record?" rows={2} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500" />
              </div>
            </div>
            <div className="flex gap-3 mt-5">
              <Button variant="secondary" className="flex-1" onClick={() => { setShowEditModal(false); setEditingRecord(null); }}>Cancel</Button>
              <Button className="flex-1 bg-blue-600 hover:bg-blue-700 text-white" onClick={handleSaveEdit} loading={editLoading}>Save Changes</Button>
            </div>
          </div>
        </div>
      )}

      {/* Add Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-slate-900 mb-4">
              {addFormIsWeekend ? 'Add Weekend Attendance' : 'Add Attendance Record'}
            </h3>
            {addFormIsWeekend && (
              <p className="mb-4 text-sm text-orange-800 bg-orange-50 border border-orange-200 rounded-lg px-3 py-2">
                This date is normally an off day. The record will count as present in attendance and payroll.
              </p>
            )}
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Employee <span className="text-rose-500">*</span></label>
                <select value={addForm.employeeId} onChange={(e) => setAddForm({ ...addForm, employeeId: e.target.value })} className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 hover:border-slate-300 transition-all duration-200 appearance-none cursor-pointer" style={{ backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e")`, backgroundPosition: 'right 0.5rem center', backgroundSize: '1.5em 1.5em', backgroundRepeat: 'no-repeat', paddingRight: '2.5rem' }} required>
                  <option value="">Select Employee</option>
                  {employees.map(emp => (
                    <option key={emp.id} value={emp.id}>{emp.employeeCode} - {emp.firstName} {emp.lastName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Date <span className="text-rose-500">*</span></label>
                <input type="date" value={addForm.date} onChange={(e) => {
                  const d = e.target.value;
                  const dow = d ? new Date(`${d}T12:00:00`).getDay() : -1;
                  const isWeekendDay = dow === 0 || dow === 6;
                  setAddFormIsWeekend(isWeekendDay);
                  setAddForm({
                    ...addForm,
                    date: d,
                    checkIn: `${d}T09:00`,
                    checkOut: `${d}T18:00`,
                    ...(isWeekendDay && !addForm.modifyReason
                      ? { modifyReason: 'Weekend duty (HR manual)' }
                      : {}),
                  });
                }} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500" required />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
                <select value={addForm.status} onChange={(e) => {
                  const newStatus = e.target.value;
                  const noTimeNeeded = ['ON_LEAVE', 'ABSENT'].includes(newStatus);
                  setAddForm({ ...addForm, status: newStatus, ...(noTimeNeeded ? { checkIn: '', checkOut: '', leaveTypeId: '' } : {}) });
                }} className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 hover:border-slate-300 transition-all duration-200 appearance-none cursor-pointer" style={{ backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e")`, backgroundPosition: 'right 0.5rem center', backgroundSize: '1.5em 1.5em', backgroundRepeat: 'no-repeat', paddingRight: '2.5rem' }}>
                  <option value="PRESENT">Present</option>
                  <option value="ABSENT">Absent</option>
                  <option value="ON_LEAVE">On Leave</option>
                  <option value="HALF_DAY">Half Day</option>
                </select>
              </div>
              {addForm.status === 'HALF_DAY' && (() => {
                const emp = employees.find(e => e.id === addForm.employeeId);
                const threshold = emp?.shift?.halfDayThresholdMins ?? 240;
                const thresholdH = Math.floor(threshold / 60);
                const thresholdM = threshold % 60;
                let workedMins = 0;
                if (addForm.checkIn && addForm.checkOut) {
                  workedMins = Math.round((new Date(addForm.checkOut).getTime() - new Date(addForm.checkIn).getTime()) / 60000);
                }
                const workedH = Math.floor(workedMins / 60);
                const workedM = workedMins % 60;
                const isOverThreshold = workedMins > 0 && workedMins >= threshold;
                return (
                  <div className={`rounded-lg p-3 text-sm ${isOverThreshold ? 'bg-amber-50 border border-amber-200 text-amber-700' : 'bg-teal-50 border border-teal-200 text-teal-700'}`}>
                    <div className="flex items-start gap-2">
                      <svg className="w-4 h-4 mt-0.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z" clipRule="evenodd" /></svg>
                      <div>
                        <p className="font-semibold">Half Day Threshold: {thresholdH}h {thresholdM > 0 ? `${thresholdM}m` : ''}</p>
                        {workedMins > 0 && (
                          <p className="mt-0.5">
                            Work time: <span className="font-bold">{workedH}h {workedM}m</span>
                            {isOverThreshold
                              ? ' — exceeds threshold, consider marking as Present instead'
                              : ' — below threshold, Half Day is appropriate'}
                          </p>
                        )}
                        {!addForm.employeeId && <p className="mt-0.5 text-slate-400">Select employee to see their shift threshold</p>}
                      </div>
                    </div>
                  </div>
                );
              })()}
              {addForm.status === 'ON_LEAVE' && (
                <div className="rounded-lg border border-purple-200 bg-purple-50 p-3 space-y-3">
                  <div>
                    <p className="text-sm font-semibold text-purple-900">HR Granted Leave</p>
                    <p className="text-xs text-purple-700 mt-1">
                      Selected leave type will be deducted from employee balance. HR can grant leave even when balance is 0.
                    </p>
                  </div>
                  {leaveBalancesLoading ? (
                    <p className="text-sm text-slate-500">Loading leave types...</p>
                  ) : (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">
                          Leave Type <span className="text-rose-500">*</span>
                        </label>
                        <select
                          value={addForm.leaveTypeId}
                          onChange={(e) => setAddForm({ ...addForm, leaveTypeId: e.target.value })}
                          className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500"
                        >
                          <option value="">Select leave type...</option>
                          {leaveBalanceOptions.map((b) => (
                            <option key={b.leaveTypeId} value={b.leaveTypeId}>
                              {b.leaveType} ({b.leaveTypeCode}) — {b.remainingDays} remaining
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">
                          Reason <span className="text-rose-500">*</span>
                        </label>
                        <textarea
                          value={addForm.modifyReason}
                          onChange={(e) => setAddForm({ ...addForm, modifyReason: e.target.value })}
                          placeholder="Why is HR granting this leave?"
                          rows={2}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 bg-white"
                        />
                      </div>
                    </>
                  )}
                </div>
              )}
              {['ON_LEAVE', 'ABSENT'].includes(addForm.status) ? (
                <div className="bg-slate-50 rounded-lg p-3 text-sm text-slate-500 text-center">
                  {addForm.status === 'ON_LEAVE' ? '📋 Leave day — no check-in/check-out required' : '❌ Absent — no check-in/check-out required'}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">Check In</label>
                      <input type="datetime-local" value={addForm.checkIn} onChange={(e) => setAddForm({ ...addForm, checkIn: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">Check Out</label>
                      <input type="datetime-local" value={addForm.checkOut} onChange={(e) => setAddForm({ ...addForm, checkOut: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Location</label>
                    <select value={addForm.workLocation} onChange={(e) => setAddForm({ ...addForm, workLocation: e.target.value })} className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 hover:border-slate-300 transition-all duration-200 appearance-none cursor-pointer" style={{ backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e")`, backgroundPosition: 'right 0.5rem center', backgroundSize: '1.5em 1.5em', backgroundRepeat: 'no-repeat', paddingRight: '2.5rem' }}>
                      <option value="OFFICE">Office</option>
                      <option value="REMOTE">Remote</option>
                      <option value="HYBRID">Hybrid</option>
                    </select>
                  </div>
                </>
              )}
            </div>
            <div className="flex gap-3 mt-5">
              <Button variant="secondary" className="flex-1" onClick={() => setShowAddModal(false)}>Cancel</Button>
              <Button className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white" onClick={handleSaveAdd} loading={addLoading}>Add Record</Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function EmployeeMonthHours({
  totalHours,
  weekdayHolidays,
  weekdayHolidaysToDate,
  standardWorkHours,
  liveHours,
}: {
  totalHours: number;
  weekdayHolidays: number;
  weekdayHolidaysToDate: number;
  standardWorkHours?: number;
  liveHours: number;
}) {
  const perDay = standardWorkHours && standardWorkHours > 0 ? standardWorkHours : 9;
  const scheduled = monthScheduledHours(perDay, weekdayHolidays);
  const doneMinutes = Math.round((totalHours + liveHours) * 60);
  const totalMinutes = Math.round(scheduled.hours * 60);
  const dueMinutes = Math.round(hoursDueThroughToday(perDay, weekdayHolidaysToDate) * 60);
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
