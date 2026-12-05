import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Clock3,
  HeartPulse,
  RefreshCw,
  Send,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import AttendanceAnalytics from './AttendanceAnalytics';
import {
  fetchAttendance,
  fetchAttendanceAnalytics,
  fetchAttendanceNotifications,
  fetchLeaveRequests,
  markAttendanceNotificationRead,
  submitLeaveApplication,
} from './attendance-api';
import './attendance-page.css';

const STATUS_OPTIONS = [
  { id: 'PRESENT', label: 'Present', icon: Check, color: 'green' },
  { id: 'ABSENT', label: 'Absent', icon: XCircle, color: 'red' },
  { id: 'HALF_DAY', label: 'Half day', icon: Clock3, color: 'amber' },
  { id: 'MEDICAL', label: 'Medical', icon: HeartPulse, color: 'blue' },
];

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const NO_RECORDS = Object.freeze([]);
const MONTH_FORMAT = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' });
const DATE_FORMAT = new Intl.DateTimeFormat('en', {
  month: 'long',
  day: 'numeric',
  year: 'numeric',
});
const HISTORY_DATE_FORMAT = new Intl.DateTimeFormat('en', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

function AttendanceOverviewCard({ label, value, note, icon: Icon, tone = 'blue' }) {
  return (
    <article className={`attendance-overview-card tone-${tone}`}>
      <span className="attendance-overview-icon"><Icon size={17} /></span>
      <span className="attendance-overview-label">{label}</span>
      <strong>{value}</strong>
      {note && <small>{note}</small>}
    </article>
  );
}

function localDate(year, monthIndex, day) {
  return new Date(year, monthIndex, day);
}

function dateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function monthInputValue(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function inclusiveDuration(start, end) {
  if (!start || !end || start > end) return 0;
  const [startYear, startMonth, startDay] = start.split('-').map(Number);
  const [endYear, endMonth, endDay] = end.split('-').map(Number);
  const startUtc = Date.UTC(startYear, startMonth - 1, startDay);
  const endUtc = Date.UTC(endYear, endMonth - 1, endDay);
  return Math.floor((endUtc - startUtc) / 86400000) + 1;
}

function statusLabel(status) {
  if (status === 'PRESENT') return 'Present';
  if (status === 'LATE') return 'Present';
  if (status === 'ABSENT') return 'Absent';
  if (status === 'HALF_DAY') return 'Half day';
  if (status === 'MEDICAL') return 'Medical';
  return 'Recorded';
}

function makeCalendarDays(monthDate, records) {
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const firstDayOffset = (localDate(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = localDate(year, month + 1, 0).getDate();
  const weeks = Math.ceil((firstDayOffset + daysInMonth) / 7);
  const byDate = new Map(records.map((record) => [record.date, record]));
  const days = Array.from({ length: weeks * 7 }, (_, index) => {
    const dayNumber = index - firstDayOffset + 1;
    if (dayNumber < 1 || dayNumber > daysInMonth) return null;
    const date = localDate(year, month, dayNumber);
    return { date, record: byDate.get(dateKey(date)) || null };
  });
  return { days, weeks };
}

function getCounts(records) {
  return records.reduce(
    (counts, record) => {
      const status = record.status.toUpperCase();
      if (status === 'PRESENT' || status === 'LATE') counts.present += 1;
      else if (status === 'ABSENT') counts.absent += 1;
      else if (status === 'HALF_DAY') counts.halfDay += 1;
      else if (status === 'MEDICAL') counts.medical += 1;
      return counts;
    },
    { present: 0, absent: 0, halfDay: 0, medical: 0 },
  );
}

function StatusSummaryCard({ option, count, percentage, isTracked, isSelected, onClick }) {
  const Icon = option.icon;
  return (
    <button
      type="button"
      className={`attendance-summary-card status-${option.color}${isSelected ? ' is-selected' : ''}`}
      onClick={onClick}
      aria-pressed={isSelected}
      title={`Filter attendance by ${option.label.toLowerCase()}`}
    >
      <span className="attendance-summary-icon"><Icon size={18} /></span>
      <span className="attendance-summary-label">{option.label}</span>
      <strong className="attendance-summary-value">{isTracked ? count : '—'}</strong>
      <span className="attendance-summary-foot">
        {isTracked ? `${percentage}% of recorded days` : 'Not tracked in records'}
      </span>
    </button>
  );
}

function AttendanceDonut({ segments, percentage }) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  let offset = 0;

  return (
    <div
      className="attendance-donut-wrap"
      role="img"
      aria-label={percentage === null ? 'Attendance percentage unavailable' : `${percentage}% attendance`}
    >
      <svg className="attendance-donut" viewBox="0 0 128 128" aria-hidden="true">
        <circle className="attendance-donut-track" cx="64" cy="64" r={radius} />
        {total > 0 && segments.map((segment) => {
          if (!segment.value) return null;
          const length = (segment.value / total) * circumference;
          const circle = (
            <circle
              key={segment.id}
              className={`attendance-donut-segment segment-${segment.color}`}
              cx="64"
              cy="64"
              r={radius}
              strokeDasharray={`${length} ${circumference - length}`}
              strokeDashoffset={-offset}
            />
          );
          offset += length;
          return circle;
        })}
      </svg>
      <div className="attendance-donut-center">
        <strong>{percentage === null ? '—' : `${percentage}%`}</strong>
        <span>Attendance</span>
      </div>
    </div>
  );
}

export default function AttendancePage({ onBack }) {
  const [today] = useState(() => new Date());
  const [monthDate, setMonthDate] = useState(() => {
    return localDate(today.getFullYear(), today.getMonth(), 1);
  });
  const [monthData, setMonthData] = useState(null);
  const [overallData, setOverallData] = useState(null);
  const [overallLoading, setOverallLoading] = useState(true);
  const [overallError, setOverallError] = useState('');
  const [analyticsData, setAnalyticsData] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [analyticsError, setAnalyticsError] = useState('');
  const [leaveApplications, setLeaveApplications] = useState([]);
  const [leavesLoading, setLeavesLoading] = useState(true);
  const [leavesError, setLeavesError] = useState('');
  const [notifications, setNotifications] = useState([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [notificationsError, setNotificationsError] = useState('');
  const [notificationBusyId, setNotificationBusyId] = useState(null);
  const [leaveForm, setLeaveForm] = useState({
    startDate: '',
    endDate: '',
    leaveType: 'MEDICAL',
    description: '',
  });
  const [leaveSubmitting, setLeaveSubmitting] = useState(false);
  const [leaveSubmitError, setLeaveSubmitError] = useState('');
  const [leaveSubmitSuccess, setLeaveSubmitSuccess] = useState('');
  const [historySubject, setHistorySubject] = useState('all');
  const [historyStatus, setHistoryStatus] = useState('all');
  const [historyDate, setHistoryDate] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [activeFilter, setActiveFilter] = useState(null);
  const [selectedDate, setSelectedDate] = useState(null);

  useEffect(() => {
    const controller = new AbortController();

    fetchAttendance(monthDate, controller.signal)
      .then(setMonthData)
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError(requestError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [monthDate, reloadKey]);

  useEffect(() => {
    const controller = new AbortController();

    fetchAttendance(null, controller.signal)
      .then(setOverallData)
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setOverallError(requestError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setOverallLoading(false);
      });

    fetchAttendanceAnalytics('', controller.signal)
      .then(setAnalyticsData)
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setAnalyticsError(requestError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setAnalyticsLoading(false);
      });

    fetchLeaveRequests('', controller.signal)
      .then((result) => {
        setLeaveApplications(result);
        setLeavesError('');
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setLeavesError(requestError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLeavesLoading(false);
      });

    fetchAttendanceNotifications(controller.signal)
      .then((result) => {
        setNotifications(result.notifications);
        setUnreadNotifications(result.unread_count);
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setNotificationsError(requestError.message);
      });

    return () => controller.abort();
  }, [reloadKey]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setInterval(() => {
      fetchLeaveRequests('', controller.signal)
        .then(setLeaveApplications)
        .catch((requestError) => {
          if (requestError.name !== 'AbortError') setLeavesError(requestError.message);
        });
      fetchAttendanceNotifications(controller.signal)
        .then((result) => {
          setNotifications(result.notifications);
          setUnreadNotifications(result.unread_count);
          setNotificationsError('');
        })
        .catch((requestError) => {
          if (requestError.name !== 'AbortError') setNotificationsError(requestError.message);
        });
    }, 30000);
    return () => {
      window.clearInterval(timer);
      controller.abort();
    };
  }, []);

  const records = monthData?.records || NO_RECORDS;
  const subjectRecords = monthData?.subjectRecords || NO_RECORDS;
  const counts = useMemo(() => getCounts(records), [records]);
  const totalDays = monthData?.totalDays ?? records.length;
  const knownRecordDays = records.length;
  const attendanceUnits = counts.present + counts.halfDay * 0.5;
  const attendancePercentage = totalDays > 0
    ? Math.round((attendanceUnits / totalDays) * 100)
    : null;
  const isDataAvailable = !isLoading && !error;
  const { days, weeks } = useMemo(() => makeCalendarDays(monthDate, records), [monthDate, records]);
  const selectedRecord = selectedDate
    ? records.find((record) => record.date === dateKey(selectedDate)) || null
    : null;
  const selectedDateIsFuture = selectedDate ? selectedDate > today : false;
  const trackedCount = (option) => {
    if (option.id === 'PRESENT') return counts.present;
    if (option.id === 'ABSENT') return counts.absent;
    if (option.id === 'HALF_DAY') return counts.halfDay;
    return counts.medical;
  };
  const isStatusTracked = (option) => ['PRESENT', 'ABSENT'].includes(option.id)
    || records.some((record) => record.status.toUpperCase() === option.id);
  const chartSegments = [
    { id: 'present', label: 'Present', color: 'green', value: counts.present },
    { id: 'absent', label: 'Absent', color: 'red', value: counts.absent },
    { id: 'half-day', label: 'Half day', color: 'amber', value: counts.halfDay },
    { id: 'medical', label: 'Medical', color: 'blue', value: counts.medical },
  ];
  const monthName = MONTH_FORMAT.format(monthDate);
  const isCurrentMonth = monthDate.getFullYear() === today.getFullYear()
    && monthDate.getMonth() === today.getMonth();
  const isFutureMonth = monthDate > localDate(today.getFullYear(), today.getMonth(), 1);
  const isEmpty = !isLoading && !error && knownRecordDays === 0;
  const approvedLeaveDays = leaveApplications
    .filter((application) => application.status === 'APPROVED')
    .reduce((days, application) => days + Number(application.total_days || 0), 0);
  const overallPercentage = overallData?.totalDays
    ? Number(overallData.attendancePercentage)
    : null;
  const historySubjects = [...new Set(subjectRecords.map((record) => record.subject).filter(Boolean))].sort();
  const historyRows = [
    ...records.map((record) => ({ ...record, subject: 'Daily attendance', key: `daily-${record.date}` })),
    ...subjectRecords.map((record, index) => ({ ...record, key: `subject-${record.date}-${record.subject}-${index}` })),
  ]
    .filter((record) => historySubject === 'all' || record.subject === historySubject)
    .filter((record) => historyStatus === 'all' || record.status.toUpperCase() === historyStatus)
    .filter((record) => !historyDate || record.date === historyDate)
    .sort((left, right) => right.date.localeCompare(left.date) || left.subject.localeCompare(right.subject));
  const leaveDuration = inclusiveDuration(leaveForm.startDate, leaveForm.endDate);

  function resetMonthView() {
    setMonthData(null);
    setIsLoading(true);
    setError('');
    setActiveFilter(null);
    setSelectedDate(null);
  }

  function selectMonth(date) {
    const firstOfMonth = localDate(date.getFullYear(), date.getMonth(), 1);
    if (firstOfMonth > localDate(today.getFullYear(), today.getMonth(), 1)) return;
    setMonthDate(firstOfMonth);
    resetMonthView();
  }

  function changeMonth(offset) {
    setMonthDate((current) => {
      const next = localDate(current.getFullYear(), current.getMonth() + offset, 1);
      return next > localDate(today.getFullYear(), today.getMonth(), 1) ? current : next;
    });
    resetMonthView();
  }

  function handleMonthChange(value) {
    const match = /^(\d{4})-(\d{2})$/.exec(value);
    if (!match) return;
    const year = Number(match[1]);
    const month = Number(match[2]);
    if (month < 1 || month > 12) return;
    selectMonth(localDate(year, month - 1, 1));
  }

  function showCurrentMonth() {
    selectMonth(today);
  }

  function selectFilter(status) {
    setActiveFilter((current) => current === status ? null : status);
    setSelectedDate(null);
  }

  function retry() {
    setMonthData(null);
    setIsLoading(true);
    setOverallLoading(true);
    setOverallError('');
    setAnalyticsLoading(true);
    setAnalyticsError('');
    setLeavesLoading(true);
    setLeavesError('');
    setNotificationsError('');
    setError('');
    setSelectedDate(null);
    setReloadKey((key) => key + 1);
  }

  function retryAnalytics() {
    setAnalyticsLoading(true);
    setAnalyticsError('');
    fetchAttendanceAnalytics('')
      .then(setAnalyticsData)
      .catch((requestError) => setAnalyticsError(requestError.message))
      .finally(() => setAnalyticsLoading(false));
  }

  async function submitLeave(event) {
    event.preventDefault();
    setLeaveSubmitError('');
    setLeaveSubmitSuccess('');
    if (leaveForm.startDate > leaveForm.endDate) {
      setLeaveSubmitError('The leave end date must be on or after the start date.');
      return;
    }

    const leaveLabels = {
      MEDICAL: 'Medical leave',
      PERSONAL: 'Personal leave',
      FAMILY: 'Family emergency',
      OTHER: 'Other leave',
    };
    const additionalReason = leaveForm.description.trim();
    setLeaveSubmitting(true);
    setOverallLoading(true);
    setAnalyticsLoading(true);
    setLeavesLoading(true);
    setOverallError('');
    setAnalyticsError('');
    setLeavesError('');
    setNotificationsError('');
    try {
      await submitLeaveApplication({
        start_date: leaveForm.startDate,
        end_date: leaveForm.endDate,
        leave_type: leaveForm.leaveType,
        reason: additionalReason
          ? `${leaveLabels[leaveForm.leaveType]}: ${additionalReason}`
          : leaveLabels[leaveForm.leaveType],
      });
      setLeaveForm({ startDate: '', endDate: '', leaveType: 'MEDICAL', description: '' });
      setLeaveSubmitSuccess('Your leave application was submitted and is pending administrator review.');
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      setLeaveSubmitError(requestError.message);
    } finally {
      setLeaveSubmitting(false);
    }
  }

  async function markNotificationRead(notification) {
    setNotificationBusyId(notification.id);
    setNotificationsError('');
    try {
      await markAttendanceNotificationRead(notification.id);
      setNotifications((current) => current.map((item) => (
        item.id === notification.id ? { ...item, is_read: true } : item
      )));
      setUnreadNotifications((count) => Math.max(0, count - (notification.is_read ? 0 : 1)));
    } catch (requestError) {
      setNotificationsError(requestError.message);
    } finally {
      setNotificationBusyId(null);
    }
  }

  return (
    <main className="attendance-page">
      <div className="attendance-page-header">
        <div>
          <div className="attendance-breadcrumb">
            <button type="button" onClick={onBack} className="attendance-back-button">
              <ArrowLeft size={15} /> Dashboard
            </button>
            <ChevronRight size={14} />
            <span>Attendance</span>
          </div>
          <h1>My Attendance</h1>
          <p>Track your attendance, monitor your progress and stay consistent.</p>
        </div>
      </div>

      {error && (
        <div className="attendance-alert" role="alert">
          <CircleAlert size={18} />
          <span>{error}</span>
          <button type="button" onClick={retry}><RefreshCw size={15} /> Retry</button>
        </div>
      )}

      {(notifications.length > 0 || notificationsError) && (
        <section className="attendance-notification-panel" aria-label="Leave decision notifications">
          <div className="attendance-panel-heading">
            <div>
              <h2><Bell size={16} /> Leave decisions</h2>
              <p>{unreadNotifications ? `${unreadNotifications} unread update${unreadNotifications === 1 ? '' : 's'}` : 'Recent administrator updates'}</p>
            </div>
            <span className="attendance-notification-count">{unreadNotifications}</span>
          </div>
          {notificationsError && <p className="attendance-inline-error" role="alert">{notificationsError}</p>}
          <div className="attendance-notification-list">
            {!notifications.length && !notificationsError && <p className="attendance-history-empty">No leave decisions have been posted.</p>}
            {notifications.slice(0, 3).map((notification) => (
              <article className={`attendance-notification${notification.is_read ? '' : ' is-unread'}`} key={notification.id}>
                <CheckCircle2 size={17} />
                <div><strong>{notification.title}</strong><p>{notification.message}</p><small>{new Date(notification.created_at).toLocaleDateString()}</small></div>
                {!notification.is_read && (
                  <button
                    type="button"
                    onClick={() => markNotificationRead(notification)}
                    disabled={notificationBusyId === notification.id}
                  >
                    {notificationBusyId === notification.id ? 'Saving…' : 'Mark read'}
                  </button>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="attendance-overview" aria-label="Overall attendance summary">
        <div className="attendance-overview-heading">
          <div><h2>Attendance overview</h2><p>Your complete record to date, based only on attendance entered by your school.</p></div>
          {overallLoading && <span role="status">Updating…</span>}
        </div>
        {overallError && (
          <div className="attendance-inline-error" role="alert">
            <span>{overallError}</span>
            <button type="button" onClick={retry}>Retry</button>
          </div>
        )}
        <div className="attendance-overview-grid">
          <article className="attendance-overall-card">
            <div>
              <span className="attendance-overview-label">Overall attendance</span>
              <strong>{overallLoading ? '…' : overallPercentage == null ? '—' : `${overallPercentage}%`}</strong>
              <small>{overallData?.totalDays ? 'Half days count as 0.5 toward attendance.' : 'No attendance records yet.'}</small>
            </div>
            <AttendanceDonut
              segments={[
                { id: 'present', color: 'green', value: overallData ? overallData.presentDays + overallData.lateDays : 0 },
                { id: 'absent', color: 'red', value: overallData?.absentDays || 0 },
                { id: 'half-day', color: 'amber', value: overallData?.halfDayDays || 0 },
                { id: 'medical', color: 'blue', value: overallData?.medicalDays || 0 },
              ]}
              percentage={overallLoading ? null : overallPercentage}
            />
          </article>
          <AttendanceOverviewCard
            label="Recorded class days"
            value={overallLoading ? '…' : overallData?.totalDays ?? '—'}
            note="Daily attendance records"
            icon={CalendarDays}
          />
          <AttendanceOverviewCard
            label="Present days"
            value={overallLoading ? '…' : overallData ? overallData.presentDays + overallData.lateDays : '—'}
            note="Full-day present or late"
            icon={Check}
            tone="green"
          />
          <AttendanceOverviewCard
            label="Classes missed"
            value={overallLoading ? '…' : overallData?.absentDays ?? '—'}
            note="Recorded as absent"
            icon={XCircle}
            tone="red"
          />
          <AttendanceOverviewCard
            label="Approved leave days"
            value={leavesLoading ? '…' : approvedLeaveDays}
            note="Approved requests only"
            icon={ShieldCheck}
            tone="green"
          />
          <AttendanceOverviewCard
            label="Half days"
            value={overallLoading ? '…' : overallData?.halfDayDays ?? '—'}
            note="Counted as half attendance"
            icon={Clock3}
            tone="amber"
          />
          <AttendanceOverviewCard
            label="Minimum required"
            value="75%"
            note="Attendance benchmark"
            icon={HeartPulse}
          />
        </div>
      </section>

      <section className="attendance-summary-grid" aria-label={`${monthName} attendance summary`}>
        {STATUS_OPTIONS.map((option) => (
          <StatusSummaryCard
            key={option.id}
            option={option}
            count={trackedCount(option)}
            percentage={totalDays ? Math.round((trackedCount(option) / totalDays) * 100) : 0}
            isTracked={!isLoading && !error && isStatusTracked(option)}
            isSelected={activeFilter === option.id}
            onClick={() => selectFilter(option.id)}
          />
        ))}
      </section>

      {activeFilter && (
        <div className="attendance-filter-bar" role="status">
          <span>Showing {STATUS_OPTIONS.find((option) => option.id === activeFilter)?.label.toLowerCase()} dates</span>
          <button type="button" onClick={() => setActiveFilter(null)}>
            <X size={14} /> Show all attendance
          </button>
        </div>
      )}

      {isEmpty && (
        <div className="attendance-empty-banner" role="status">
          <CalendarDays size={19} />
          <div>
            <strong>Your attendance records will appear here.</strong>
            <span>No records have been marked for {monthName}.</span>
          </div>
        </div>
      )}

      <div className="attendance-content-grid">
        <section className="attendance-panel attendance-calendar-panel">
          <div className="attendance-panel-heading">
            <div>
              <h2>Monthly attendance</h2>
              <p>{isLoading ? 'Loading attendance records…' : error ? 'Attendance records unavailable' : `${knownRecordDays} recorded ${knownRecordDays === 1 ? 'day' : 'days'} in ${monthName}`}</p>
            </div>
            <div className="attendance-month-control" aria-label="Attendance month">
              <button type="button" onClick={() => changeMonth(-1)} aria-label="Previous month">
                <ChevronLeft size={18} />
              </button>
              <label className="attendance-month-picker">
                <CalendarDays size={15} aria-hidden="true" />
                <input
                  type="month"
                  value={monthInputValue(monthDate)}
                  max={monthInputValue(today)}
                  onChange={(event) => handleMonthChange(event.target.value)}
                  aria-label="Choose attendance month"
                />
              </label>
              <button
                type="button"
                onClick={() => changeMonth(1)}
                aria-label="Next month"
                disabled={isCurrentMonth || isFutureMonth}
              >
                <ChevronRight size={18} />
              </button>
              <button
                type="button"
                className="attendance-current-month"
                onClick={showCurrentMonth}
                disabled={isCurrentMonth}
              >
                Current month
              </button>
            </div>
          </div>

          <div className="attendance-calendar-scroll">
            <div
              className="attendance-calendar"
              style={{ '--attendance-weeks': weeks }}
              aria-label={`${monthName} attendance calendar`}
            >
              <div className="attendance-weekday-labels" aria-hidden="true">
                {WEEKDAYS.map((day) => <span key={day}>{day}</span>)}
              </div>
              <div className="attendance-calendar-grid">
                {days.map((item, index) => {
                  if (!item) return <span className="attendance-calendar-placeholder" key={`empty-${index}`} />;
                  const key = dateKey(item.date);
                  const isFuture = item.date > today;
                  const recordStatus = item.record?.status.toUpperCase();
                  const status = (recordStatus === 'LATE' ? 'PRESENT' : recordStatus)
                    || (isLoading ? 'LOADING' : error ? 'UNAVAILABLE' : isFuture ? 'FUTURE' : 'NO_RECORD');
                  const matchesFilter = !activeFilter
                    || status === activeFilter;
                  const dayStatus = item.record
                    ? statusLabel(status)
                    : isLoading
                      ? 'Loading attendance'
                      : error
                        ? 'Attendance unavailable'
                        : isFuture
                          ? 'Future date'
                          : 'No record';
                  const tooltip = `${DATE_FORMAT.format(item.date)} · ${item.date.toLocaleDateString('en', { weekday: 'long' })} · ${dayStatus}`;
                  const isSelected = selectedDate && dateKey(selectedDate) === key;
                  return (
                    <button
                      type="button"
                      key={key}
                      className={`attendance-day status-${status.toLowerCase().replace('_', '-')} ${matchesFilter ? '' : 'is-dimmed'}${isSelected ? ' is-selected' : ''}`}
                      onClick={() => setSelectedDate(item.date)}
                      title={tooltip}
                      aria-label={tooltip}
                      aria-pressed={Boolean(isSelected)}
                      disabled={isLoading || Boolean(error)}
                      style={{ gridColumn: (index % 7) + 1, gridRow: Math.floor(index / 7) + 1 }}
                    >
                      <span>{item.date.getDate()}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="attendance-legend" aria-label="Attendance status legend">
            {[
              ['PRESENT', 'Present'],
              ['ABSENT', 'Absent'],
              ['HALF_DAY', 'Half day'],
              ['MEDICAL', 'Medical'],
              ['NO_RECORD', 'No record'],
              ['FUTURE', 'Future'],
            ].map(([status, label]) => (
              <span key={status}><i className={`status-${status.toLowerCase().replace('_', '-')}`} />{label}</span>
            ))}
          </div>

          {selectedDate && (
            <div className="attendance-day-details" aria-live="polite">
              <div>
                <span className="attendance-detail-date">{DATE_FORMAT.format(selectedDate)}</span>
                <strong>{selectedDate.toLocaleDateString('en', { weekday: 'long' })}</strong>
              </div>
              <span className={`attendance-detail-status status-${(selectedRecord?.status.toLowerCase().replace('_', '-')) || (selectedDateIsFuture ? 'future' : 'no-record')}`}>
                {selectedRecord
                  ? statusLabel(selectedRecord.status.toUpperCase())
                  : selectedDateIsFuture
                    ? 'Future date'
                    : 'No attendance record'}
              </span>
              {selectedRecord?.remarks && <p>{selectedRecord.remarks}</p>}
              {!selectedRecord && !selectedDateIsFuture && <p>Attendance has not been recorded for this date.</p>}
            </div>
          )}

          {activeFilter && !isLoading && !error && trackedCount(STATUS_OPTIONS.find((option) => option.id === activeFilter)) === 0 && (
            <p className="attendance-filter-empty">
              {isStatusTracked(STATUS_OPTIONS.find((option) => option.id === activeFilter))
                ? `No ${STATUS_OPTIONS.find((option) => option.id === activeFilter).label.toLowerCase()} days are recorded this month.`
                : `${STATUS_OPTIONS.find((option) => option.id === activeFilter).label} is not tracked by the current attendance records.`}
            </p>
          )}
        </section>

        <section className="attendance-panel attendance-analytics-panel">
          <div className="attendance-panel-heading">
            <div>
              <h2>Attendance analytics</h2>
              <p>Based on recorded working days</p>
            </div>
          </div>

          <AttendanceDonut
            segments={chartSegments}
            percentage={isDataAvailable ? attendancePercentage : null}
          />

          <div className="attendance-chart-legend">
            {chartSegments.map((segment) => {
              const value = segment.value;
              const percentageValue = totalDays ? Math.round((value / totalDays) * 100) : 0;
              const isTracked = ['present', 'absent'].includes(segment.id)
                || (segment.id === 'half-day' && isStatusTracked({ id: 'HALF_DAY' }))
                || (segment.id === 'medical' && isStatusTracked({ id: 'MEDICAL' }));
              return (
                <div className="attendance-chart-row" key={segment.id}>
                  <span className={`attendance-chart-dot segment-${segment.color}`} />
                  <span className="attendance-chart-label">{segment.label}</span>
                  <strong>{isDataAvailable && isTracked ? value : '—'}</strong>
                  <span>{isDataAvailable && isTracked && totalDays ? `${percentageValue}%` : '—'}</span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <AttendanceAnalytics
        analytics={analyticsData}
        loading={analyticsLoading}
        error={analyticsError}
        onRetry={retryAnalytics}
      />

      <section className="attendance-panel attendance-history-panel">
        <div className="attendance-panel-heading">
          <div>
            <h2>Attendance history</h2>
            <p>Date- and subject-wise records for the selected month · {monthName}</p>
          </div>
          <label className="attendance-history-month">
            <CalendarDays size={14} />
            <input
              type="month"
              value={monthInputValue(monthDate)}
              max={monthInputValue(today)}
              onChange={(event) => handleMonthChange(event.target.value)}
              aria-label="Filter attendance history by month"
            />
          </label>
        </div>
        <div className="attendance-history-filters">
          <label>
            <span>Subject</span>
            <select value={historySubject} onChange={(event) => setHistorySubject(event.target.value)}>
              <option value="all">All subjects</option>
              <option value="Daily attendance">Daily attendance</option>
              {historySubjects.map((subject) => <option value={subject} key={subject}>{subject}</option>)}
            </select>
          </label>
          <label>
            <span>Status</span>
            <select value={historyStatus} onChange={(event) => setHistoryStatus(event.target.value)}>
              <option value="all">All statuses</option>
              {STATUS_OPTIONS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
              <option value="LATE">Late</option>
            </select>
          </label>
          <label>
            <span>Date</span>
            <input type="date" value={historyDate} onChange={(event) => setHistoryDate(event.target.value)} />
          </label>
          <button type="button" onClick={() => { setHistorySubject('all'); setHistoryStatus('all'); setHistoryDate(''); }}>
            Clear filters
          </button>
        </div>
        {isLoading ? (
          <p className="attendance-history-empty" role="status">Loading attendance history…</p>
        ) : error ? (
          <p className="attendance-history-empty">Attendance history is unavailable until the request succeeds.</p>
        ) : historyRows.length ? (
          <div className="attendance-history-scroll">
            <table className="attendance-history-table">
              <thead><tr><th>Date</th><th>Subject</th><th>Status</th><th>Details</th></tr></thead>
              <tbody>
                {historyRows.map((record) => (
                  <tr key={record.key}>
                    <td>{HISTORY_DATE_FORMAT.format(record.parsedDate)}</td>
                    <td>{record.subject}</td>
                    <td><span className={`attendance-history-status status-${record.status.toLowerCase().replace('_', '-')}`}>{statusLabel(record.status.toUpperCase())}</span></td>
                    <td>{record.remarks || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="attendance-history-empty">No attendance records match these filters for {monthName}.</p>
        )}
      </section>

      <section className="attendance-panel attendance-leave-panel">
        <div className="attendance-panel-heading">
          <div>
            <h2>Leave applications</h2>
            <p>Submit a request and track its review. Applications remain pending until an administrator decides.</p>
          </div>
          <span className="attendance-leave-policy">Not auto-approved</span>
        </div>
        <form className="attendance-leave-form" onSubmit={submitLeave}>
          <label>
            <span>Leave reason</span>
            <select
              value={leaveForm.leaveType}
              onChange={(event) => setLeaveForm((current) => ({ ...current, leaveType: event.target.value }))}
            >
              <option value="MEDICAL">Medical</option>
              <option value="PERSONAL">Personal</option>
              <option value="FAMILY">Family emergency</option>
              <option value="OTHER">Other</option>
            </select>
          </label>
          <label>
            <span>Start date</span>
            <input
              type="date"
              value={leaveForm.startDate}
              onChange={(event) => setLeaveForm((current) => ({ ...current, startDate: event.target.value }))}
              required
            />
          </label>
          <label>
            <span>End date</span>
            <input
              type="date"
              min={leaveForm.startDate || undefined}
              value={leaveForm.endDate}
              onChange={(event) => setLeaveForm((current) => ({ ...current, endDate: event.target.value }))}
              required
            />
          </label>
          <div className="attendance-leave-duration"><span>Duration</span><strong>{leaveDuration || '—'} {leaveDuration === 1 ? 'day' : 'days'}</strong></div>
          <label className="attendance-leave-description">
            <span>Additional description <small>(optional)</small></span>
            <textarea
              rows="3"
              maxLength="220"
              value={leaveForm.description}
              onChange={(event) => setLeaveForm((current) => ({ ...current, description: event.target.value }))}
              placeholder="Add any useful details for the administrator."
            />
          </label>
          {leaveSubmitError && <p className="attendance-inline-error" role="alert">{leaveSubmitError}</p>}
          {leaveSubmitSuccess && <p className="attendance-success-message" role="status"><CheckCircle2 size={16} />{leaveSubmitSuccess}</p>}
          <button type="submit" className="attendance-leave-submit" disabled={leaveSubmitting || !leaveDuration}>
            <Send size={15} />{leaveSubmitting ? 'Submitting…' : 'Submit leave application'}
          </button>
        </form>

        <div className="attendance-leave-status-list">
          <h3>Your applications</h3>
          {leavesError ? (
            <div className="attendance-inline-error" role="alert"><span>{leavesError}</span><button type="button" onClick={retry}>Retry</button></div>
          ) : leavesLoading ? (
            <p className="attendance-history-empty" role="status">Loading leave applications…</p>
          ) : leaveApplications.length ? (
            leaveApplications.map((application) => (
              <article className="attendance-leave-status-card" key={application.id}>
                <div>
                  <strong>{application.leave_type === 'MEDICAL' ? 'Medical' : application.leave_type === 'FAMILY' ? 'Family emergency' : application.leave_type === 'PERSONAL' ? 'Personal' : 'Other'} · {application.total_days} {application.total_days === 1 ? 'day' : 'days'}</strong>
                  <p>{application.start_date} – {application.end_date} · Applied {new Date(application.created_at).toLocaleDateString()}</p>
                  <small>{application.reason}</small>
                  {application.review_remarks && <small className="attendance-review-remarks">Administrator: {application.review_remarks}</small>}
                </div>
                <span className={`attendance-leave-badge status-${application.status.toLowerCase()}`}>{application.status === 'PENDING' ? 'Pending approval' : application.status[0] + application.status.slice(1).toLowerCase()}</span>
              </article>
            ))
          ) : (
            <p className="attendance-history-empty">You have not submitted any leave applications.</p>
          )}
        </div>
      </section>

    </main>
  );
}
