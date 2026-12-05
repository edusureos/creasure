import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, BookOpenCheck, CalendarDays, CheckCircle2,
  ChevronRight, CircleAlert, ClipboardCheck, FileBarChart2, GraduationCap,
  Filter, Search, Users, UserRoundCheck, Bell, Check, XCircle,
} from 'lucide-react';
import { adminEndpoints, adminRequest } from './adminApi';
import AttendanceAnalytics from '../../CreaSure/AttendanceAnalytics';
import ExportMenu from './ExportMenu';
import './attendance-management.css';

function localDate(value) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
}

function initialFilters() {
  const today = new Date();
  return {
    startDate: localDate(new Date(today.getFullYear(), today.getMonth(), 1)),
    endDate: localDate(today),
    classGrade: '',
    section: '',
    comparison: '',
    percentage: '',
    search: '',
    studentId: '',
  };
}

const reportTabs = [
  { id: 'student', label: 'Student-wise', icon: Users },
  { id: 'class', label: 'Class-wise', icon: BookOpenCheck },
  { id: 'special', label: 'Special filter', icon: Filter },
  { id: 'submission', label: 'Missing attendance', icon: CalendarDays },
];

const portals = [
  {
    id: 'student',
    title: 'Student Portal',
    description: 'Manage attendance marking and access attendance reports.',
    action: 'Explore student tools',
    icon: GraduationCap,
  },
  {
    id: 'faculty',
    title: 'Faculty Portal',
    description: 'Manage student attendance, monitor records, and generate reports.',
    action: 'Explore faculty tools',
    icon: UserRoundCheck,
  },
  {
    id: 'leaves',
    title: 'Leave Applications',
    description: 'Review student leave requests and send private decisions to students.',
    action: 'Review applications',
    icon: CalendarDays,
  },
];

function FeatureCard({ title, description, action, icon: Icon, onClick, pendingCount = 0 }) {
  return (
    <button type="button" className="att-feature-card" onClick={onClick}>
      <span className="att-feature-icon"><Icon size={21} strokeWidth={1.8} /></span>
      <span className="att-feature-copy">
        <strong>{title}</strong>
        {pendingCount > 0 && <span className="att-pending-badge"><Bell size={12} />{pendingCount} pending</span>}
        <small>{description}</small>
        <span>{action}<ArrowRight size={14} /></span>
      </span>
      <ChevronRight className="att-card-chevron" size={18} />
    </button>
  );
}

function PageHeading({ title, description, onBack, backLabel }) {
  return (
    <div className="att-page-heading">
      <div>
        <button type="button" className="att-back-button" onClick={onBack}>
          <ArrowLeft size={15} /> {backLabel}
        </button>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
    </div>
  );
}

function MetricCard({ label, value, note }) {
  return (
    <article className="att-metric-card">
      <span>{label}</span>
      <strong>{value}</strong>
      {note && <small>{note}</small>}
    </article>
  );
}

function EmptyPanel({ title, children }) {
  return (
    <div className="att-empty-panel">
      <span><ClipboardCheck size={20} /></span>
      <strong>{title}</strong>
      <p>{children}</p>
    </div>
  );
}

function AttendanceTable({ columns, rows, emptyMessage, exportTitle = 'Attendance report' }) {
  const exportRows = rows.map((row) => Object.fromEntries(
    Object.entries(row).filter(([field]) => field !== 'key'),
  ));
  return (
    <div className="att-table-content">
      <div className="att-table-actions">
        <span>{rows.length} {rows.length === 1 ? 'record' : 'records'}</span>
        <ExportMenu rows={exportRows} title={exportTitle} disabled={!rows.length} />
      </div>
      {!rows.length ? <EmptyPanel title="No attendance records found.">{emptyMessage}</EmptyPanel> : (
        <div className="att-table-scroll">
          <table className="att-report-table">
            <thead><tr>{columns.map((column) => <th key={column.key}>{column.label}</th>)}</tr></thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key}>
                  {columns.map((column) => <td key={column.key}>{column.render ? column.render(row) : (row[column.key] ?? '—')}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Percent({ value }) {
  return value == null ? '—' : `${Number(value).toFixed(1)}%`;
}

function fetchSchoolAttendanceAnalytics(token, signal, dateRange = {}) {
  const params = new URLSearchParams();
  if (dateRange.startDate) params.set('start_date', dateRange.startDate);
  if (dateRange.endDate) params.set('end_date', dateRange.endDate);
  const query = params.toString();
  const endpoint = `${adminEndpoints.attendanceAnalytics}${query ? `?${query}` : ''}`;
  return adminRequest(endpoint, token, { signal }).then((result) => {
    if (!Array.isArray(result?.daily) || !Array.isArray(result?.monthly) || !Array.isArray(result?.weekly)) {
      throw new Error('The server returned invalid school attendance analytics.');
    }
    return result;
  });
}

function fetchStudentAttendanceAnalytics(token, studentId, startDate, endDate, signal) {
  const params = new URLSearchParams({ student_id: studentId });
  if (startDate) params.set('start_date', startDate);
  if (endDate) params.set('end_date', endDate);
  return adminRequest(`${adminEndpoints.attendanceAnalytics}?${params}`, token, { signal }).then((result) => {
    if (!Array.isArray(result?.daily) || !Array.isArray(result?.monthly) || !Array.isArray(result?.weekly)) {
      throw new Error('The server returned invalid student analytics.');
    }
    return result;
  });
}

export default function AttendanceManagementPage({
  token,
  stats,
  statsLoading,
  statsError,
  previewMode,
  MarkAttendance,
  portalOnly = '',
  onBackToDashboard,
}) {
  const [today] = useState(() => new Date());
  const [page, setPage] = useState(portalOnly || 'landing');
  const [portal, setPortal] = useState(portalOnly || 'student');
  const [returnPage, setReturnPage] = useState(portalOnly || 'student');
  const [reportType, setReportType] = useState('student');
  const [filters, setFilters] = useState(initialFilters);
  const [applied, setApplied] = useState(initialFilters);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [filterError, setFilterError] = useState('');
  const [submissionDate, setSubmissionDate] = useState(() => initialFilters().endDate);
  const [submissionData, setSubmissionData] = useState(null);
  const [submissionLoading, setSubmissionLoading] = useState(false);
  const [submissionError, setSubmissionError] = useState('');
  const [leaveRequests, setLeaveRequests] = useState([]);
  const [leaveLoading, setLeaveLoading] = useState(true);
  const [leaveError, setLeaveError] = useState('');
  const [leaveFilter, setLeaveFilter] = useState('PENDING');
  const [leaveRemarks, setLeaveRemarks] = useState({});
  const [leaveActionId, setLeaveActionId] = useState(null);
  const [leaveActionError, setLeaveActionError] = useState('');
  const [studentAnalytics, setStudentAnalytics] = useState(null);
  const [studentAnalyticsLoading, setStudentAnalyticsLoading] = useState(false);
  const [studentAnalyticsError, setStudentAnalyticsError] = useState('');
  const [historySubject, setHistorySubject] = useState('all');
  const [historyStatus, setHistoryStatus] = useState('all');
  const [historyDate, setHistoryDate] = useState('');
  const [leaveReloadKey, setLeaveReloadKey] = useState(0);
  const [overviewDate] = useState(() => initialFilters().endDate);
  const [overviewData, setOverviewData] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(Boolean(token && !previewMode));
  const [overviewError, setOverviewError] = useState('');
  const [overviewReloadKey, setOverviewReloadKey] = useState(0);
  const [schoolAnalytics, setSchoolAnalytics] = useState(null);
  const [schoolAnalyticsLoading, setSchoolAnalyticsLoading] = useState(Boolean(token && !previewMode));
  const [schoolAnalyticsError, setSchoolAnalyticsError] = useState('');
  const requestRef = useRef(null);
  const submissionRequestRef = useRef(null);
  const analyticsRequestRef = useRef(null);
  const schoolAnalyticsRequestRef = useRef(null);

  const classOptions = data?.class_options || [];
  const selectedClass = classOptions.find((item) => item.class_grade === filters.classGrade);
  const sections = selectedClass?.sections || [];

  useEffect(() => () => {
    requestRef.current?.abort();
    submissionRequestRef.current?.abort();
    analyticsRequestRef.current?.abort();
    schoolAnalyticsRequestRef.current?.abort();
  }, []);

  useEffect(() => {
    if (previewMode || !token) return undefined;
    const controller = new AbortController();
    adminRequest(adminEndpoints.attendanceLeaves, token, { signal: controller.signal })
      .then((result) => {
        if (!Array.isArray(result)) throw new Error('The server returned an invalid leave applications response.');
        setLeaveRequests(result);
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') {
          setLeaveRequests([]);
          setLeaveError(requestError instanceof Error ? requestError.message : 'Leave applications could not be loaded.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLeaveLoading(false);
      });
    return () => controller.abort();
  }, [token, previewMode, leaveReloadKey]);

  useEffect(() => {
    if (previewMode || !token) return undefined;
    const controller = new AbortController();
    const params = new URLSearchParams({ date: overviewDate, threshold: '75' });
    adminRequest(`${adminEndpoints.attendanceOverview}?${params}`, token, { signal: controller.signal })
      .then((result) => {
        if (!result?.school_summary || !Array.isArray(result?.defaulters_below_threshold)) {
          throw new Error('The server returned an invalid school attendance overview.');
        }
        setOverviewData(result);
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') {
          setOverviewData(null);
          setOverviewError(requestError instanceof Error ? requestError.message : 'School attendance overview could not be loaded.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setOverviewLoading(false);
      });
    return () => controller.abort();
  }, [token, previewMode, overviewDate, overviewReloadKey]);

  useEffect(() => {
    if (previewMode || !token) return undefined;
    const controller = new AbortController();
    schoolAnalyticsRequestRef.current = controller;
    fetchSchoolAttendanceAnalytics(token, controller.signal)
      .then(setSchoolAnalytics)
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') {
          setSchoolAnalyticsError(requestError instanceof Error ? requestError.message : 'School attendance analytics could not be loaded.');
        }
      })
      .finally(() => {
        if (schoolAnalyticsRequestRef.current === controller) {
          schoolAnalyticsRequestRef.current = null;
          setSchoolAnalyticsLoading(false);
        }
      });
    return () => {
      controller.abort();
      if (schoolAnalyticsRequestRef.current === controller) schoolAnalyticsRequestRef.current = null;
    };
  }, [token, previewMode]);

  useEffect(() => {
    const studentId = data?.selected_student?.student_id;
    if (!studentId || previewMode || !token) {
      analyticsRequestRef.current?.abort();
      return undefined;
    }

    analyticsRequestRef.current?.abort();
    const controller = new AbortController();
    analyticsRequestRef.current = controller;
    fetchStudentAttendanceAnalytics(token, studentId, applied.startDate, applied.endDate, controller.signal)
      .then(setStudentAnalytics)
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') {
          setStudentAnalyticsError(requestError instanceof Error ? requestError.message : 'Student analytics could not be loaded.');
        }
      })
      .finally(() => {
        if (analyticsRequestRef.current === controller) {
          analyticsRequestRef.current = null;
          setStudentAnalyticsLoading(false);
        }
      });
    return () => controller.abort();
  }, [data?.selected_student?.student_id, applied.startDate, applied.endDate, token, previewMode]);

  function loadSchoolAnalytics(startDate = '', endDate = '') {
    if (previewMode || !token) return;
    schoolAnalyticsRequestRef.current?.abort();
    const controller = new AbortController();
    schoolAnalyticsRequestRef.current = controller;
    setSchoolAnalyticsLoading(true);
    setSchoolAnalyticsError('');
    fetchSchoolAttendanceAnalytics(token, controller.signal, { startDate, endDate })
      .then(setSchoolAnalytics)
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') {
          setSchoolAnalyticsError(requestError instanceof Error ? requestError.message : 'School attendance analytics could not be loaded.');
        }
      })
      .finally(() => {
        if (schoolAnalyticsRequestRef.current === controller) {
          schoolAnalyticsRequestRef.current = null;
          setSchoolAnalyticsLoading(false);
        }
      });
  }

  function loadSelectedStudentAnalytics(startDate, endDate) {
    const studentId = data?.selected_student?.student_id;
    if (!studentId || previewMode || !token) return;
    analyticsRequestRef.current?.abort();
    const controller = new AbortController();
    analyticsRequestRef.current = controller;
    setStudentAnalyticsLoading(true);
    setStudentAnalyticsError('');
    fetchStudentAttendanceAnalytics(token, studentId, startDate, endDate, controller.signal)
      .then(setStudentAnalytics)
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') {
          setStudentAnalyticsError(requestError instanceof Error ? requestError.message : 'Student analytics could not be loaded.');
        }
      })
      .finally(() => {
        if (analyticsRequestRef.current === controller) {
          analyticsRequestRef.current = null;
          setStudentAnalyticsLoading(false);
        }
      });
  }

  function loadReport(targetPage, type, queryFilters) {
    if (previewMode || !token) return;
    if (targetPage === 'reports' && type === 'special' && (
      !queryFilters.comparison || queryFilters.percentage === ''
    )) {
      requestRef.current?.abort();
      requestRef.current = null;
      setLoading(false);
      setError('');
      setData(null);
      return;
    }
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    const reportFilter = targetPage === 'view' ? 'class' : type;
    if (queryFilters.studentId) {
      setStudentAnalytics(null);
      setStudentAnalyticsLoading(true);
      setStudentAnalyticsError('');
    }
    const params = new URLSearchParams({
      report_type: reportFilter === 'special' ? 'summary' : reportFilter,
      start_date: queryFilters.startDate,
      end_date: queryFilters.endDate,
    });
    if (['class', 'student'].includes(reportFilter) && queryFilters.classGrade) params.set('class_grade', queryFilters.classGrade);
    if (['class', 'student'].includes(reportFilter) && queryFilters.section) params.set('section', queryFilters.section);
    if (reportFilter === 'special' && queryFilters.comparison) {
      params.set('comparison', queryFilters.comparison);
      params.set('percentage', queryFilters.percentage);
    }
    if (['student', 'view'].includes(reportFilter) && queryFilters.search.trim()) params.set('search', queryFilters.search.trim());
    if (targetPage === 'reports' && reportFilter === 'student' && queryFilters.studentId) {
      params.set('student_id', queryFilters.studentId);
    }

    setLoading(true);
    setError('');
    adminRequest(`${adminEndpoints.attendanceReports}?${params}`, token, { signal: controller.signal })
      .then((result) => {
        if (!Array.isArray(result?.students) || !Array.isArray(result?.class_options)) {
          throw new Error('The server returned an invalid attendance report.');
        }
        setData(result);
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') {
          setData(null);
          setError(requestError instanceof Error ? requestError.message : 'Attendance reports could not be loaded.');
        }
      })
      .finally(() => {
        if (requestRef.current === controller) {
          requestRef.current = null;
          setLoading(false);
        }
      });
  }

  function loadSubmissionStatus(date) {
    if (previewMode || !token) return;
    submissionRequestRef.current?.abort();
    const controller = new AbortController();
    submissionRequestRef.current = controller;
    setSubmissionLoading(true);
    setSubmissionError('');
    const params = new URLSearchParams({ date });
    adminRequest(`${adminEndpoints.attendanceOverview}?${params}`, token, { signal: controller.signal })
      .then((result) => {
        if (!Array.isArray(result?.class_wise_status)) {
          throw new Error('The server returned an invalid attendance submission report.');
        }
        setSubmissionData(result);
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') {
          setSubmissionData(null);
          setSubmissionError(requestError instanceof Error ? requestError.message : 'Attendance submission status could not be loaded.');
        }
      })
      .finally(() => {
        if (submissionRequestRef.current === controller) {
          submissionRequestRef.current = null;
          setSubmissionLoading(false);
        }
      });
  }

  const studentColumns = useMemo(() => [
    { key: 'student_id', label: 'Student ID' },
    { key: 'name', label: 'Student' },
    { key: 'class_grade', label: 'Class' },
    { key: 'section', label: 'Section' },
    { key: 'total_days', label: 'Working days' },
    { key: 'present_days', label: 'Present' },
    { key: 'half_day_days', label: 'Half day' },
    { key: 'absent_days', label: 'Absent' },
    { key: 'attendance_percentage', label: 'Attendance', render: (row) => <Percent value={row.attendance_percentage} /> },
  ], []);

  async function reviewLeave(application, nextStatus) {
    const remarks = (leaveRemarks[application.id] || '').trim();
    if (nextStatus === 'REJECTED' && !remarks) {
      setLeaveActionError('Add a short reason before rejecting this application.');
      return;
    }

    setLeaveActionId(application.id);
    setLeaveActionError('');
    try {
      await adminRequest(adminEndpoints.attendanceLeave(application.id), token, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus, review_remarks: remarks }),
      });
      setLeaveRemarks((current) => ({ ...current, [application.id]: '' }));
      setLeaveLoading(true);
      setLeaveError('');
      setLeaveReloadKey((key) => key + 1);
    } catch (requestError) {
      setLeaveActionError(requestError instanceof Error ? requestError.message : 'The leave application could not be updated.');
    } finally {
      setLeaveActionId(null);
    }
  }

  function openPortal(portalId) {
    setPortal(portalId);
    setPage(portalId);
  }

  function backToPortals() {
    if (portalOnly && onBackToDashboard) onBackToDashboard();
    else setPage('landing');
  }

  function openAttendance() {
    setReturnPage(page);
    setPage('mark');
  }

  function openReports(type = 'student') {
    setReportType(type);
    setPage('reports');
    loadReport('reports', type, applied);
  }

  function openView() {
    setPage('view');
    loadReport('view', 'class', applied);
  }

  function changeReportType(type) {
    if (type === 'submission') {
      openSubmissionStatus();
      return;
    }
    const next = {
      ...filters,
      studentId: '',
      ...(type !== 'class' ? { classGrade: '', section: '' } : {}),
      ...(type !== 'special' ? { comparison: '', percentage: '' } : {}),
    };
    setReportType(type);
    setPage('reports');
    setFilters(next);
    setApplied(next);
    loadReport('reports', type, next);
  }

  function openSubmissionStatus() {
    if (portalOnly) return;
    setReportType('submission');
    setSubmissionDate(applied.endDate);
    setPage('submission');
    loadSubmissionStatus(applied.endDate);
  }

  function applySubmissionDate(event) {
    event.preventDefault();
    loadSubmissionStatus(submissionDate);
  }

  function updateFilter(name, value) {
    setFilters((current) => ({ ...current, [name]: value }));
    setFilterError('');
  }

  function applyFilters(event) {
    event.preventDefault();
    if (!filters.startDate || !filters.endDate) {
      setFilterError('Choose both a start date and an end date.');
      return;
    }
    if (filters.startDate > filters.endDate) {
      setFilterError('Start date must be on or before end date.');
      return;
    }
    if (reportType === 'special' && !filters.comparison) {
      setFilterError('Choose less than or greater than for the special filter.');
      return;
    }
    if (reportType === 'special' && (
      filters.percentage === '' || Number(filters.percentage) < 0 || Number(filters.percentage) > 100
    )) {
      setFilterError('Enter an attendance percentage from 0 to 100.');
      return;
    }
    setFilterError('');
    const next = { ...filters, studentId: '' };
    setApplied(next);
    loadReport(page, reportType, next);
  }

  function resetFilters() {
    const defaults = initialFilters();
    setFilters(defaults);
    setApplied(defaults);
    loadReport(page, reportType, defaults);
    setFilterError('');
  }

  function selectStudent(studentId) {
    setHistorySubject('all');
    setHistoryStatus('all');
    setHistoryDate('');
    updateFilter('studentId', studentId);
    setApplied((current) => ({ ...current, studentId }));
    loadReport(page, reportType, { ...applied, studentId });
  }

  function loadFullStudentHistory() {
    const studentId = data?.selected_student?.student_id;
    if (!studentId) return;
    const todayValue = localDate(today);
    const fullHistoryFilters = {
      ...applied,
      startDate: '1900-01-01',
      endDate: todayValue,
      studentId,
    };
    setFilters(fullHistoryFilters);
    setApplied(fullHistoryFilters);
    setHistoryDate('');
    loadReport('reports', 'student', fullHistoryFilters);
  }

  const activeReportType = page === 'view' ? 'class' : reportType;
  const isFeaturePage = ['student', 'faculty'].includes(page);
  const pendingLeaveCount = leaveRequests.filter((application) => application.status === 'PENDING').length;
  const visibleLeaveRequests = leaveRequests.filter((application) => (
    leaveFilter === 'ALL' || application.status === leaveFilter
  ));
  const selectedHistorySubjects = [...new Set((data?.subject_records || []).map((record) => record.subject))].sort();
  const selectedHistoryRecords = [
    ...(data?.student_records || []).map((record) => ({ ...record, subject: 'Daily attendance', key: `daily-${record.date}` })),
    ...(data?.subject_records || []).map((record, index) => ({ ...record, key: `subject-${record.date}-${record.subject}-${index}` })),
  ]
    .filter((record) => historySubject === 'all' || record.subject === historySubject)
    .filter((record) => historyStatus === 'all' || record.status === historyStatus)
    .filter((record) => !historyDate || record.date === historyDate)
    .sort((left, right) => right.date.localeCompare(left.date) || left.subject.localeCompare(right.subject));
  const submissionRows = submissionData?.class_wise_status || [];
  const submittedCount = submissionRows.filter((item) => item.is_marked).length;
  const missingCount = submissionRows.length - submittedCount;
  const visibleReportTabs = portalOnly
    ? reportTabs.filter((tab) => tab.id !== 'submission')
    : reportTabs;
  const reportDescription = activeReportType === 'student'
    ? 'Search for a student across all classes and review their attendance history.'
    : activeReportType === 'class'
      ? 'Compare attendance across students in the selected class.'
      : activeReportType === 'special'
        ? 'Find students above or below an attendance percentage.'
        : '';

  return (
    <section className="att-module">
      {page === 'landing' && !portalOnly && (
        <>
          <div className="att-module-heading">
            <div><h1>Attendance Management</h1><p>Choose a portal to manage attendance records and reports.</p></div>
          </div>
          {!previewMode && (
            <section className="att-school-overview" aria-label="School-wide attendance overview">
              <div className="att-school-overview-heading">
                <div><h2>School attendance overview</h2><p>Live totals for {overviewData?.date || overviewDate}; low attendance uses the 75% benchmark.</p></div>
                <button
                  type="button"
                  className="att-secondary-button"
                  onClick={() => {
                    setOverviewLoading(true);
                    setOverviewError('');
                    setOverviewReloadKey((key) => key + 1);
                  }}
                  disabled={overviewLoading}
                >
                  {overviewLoading ? 'Updating…' : 'Refresh'}
                </button>
              </div>
              {overviewError ? (
                <div className="att-error-panel" role="alert">
                  <CircleAlert size={18} />
                  <div><strong>Unable to load school attendance</strong><p>{overviewError}</p></div>
                </div>
              ) : (
                <div className="att-metrics-grid att-school-overview-grid">
                  <MetricCard label="Registered students" value={overviewLoading ? '…' : overviewData?.school_summary.total_active_students ?? '—'} />
                  <MetricCard label="Attendance records today" value={overviewLoading ? '…' : overviewData?.school_summary.attendance_records ?? '—'} />
                  <MetricCard label="Present today" value={overviewLoading ? '…' : overviewData?.school_summary.present ?? '—'} />
                  <MetricCard label="Absent today" value={overviewLoading ? '…' : overviewData?.school_summary.absent ?? '—'} />
                  <MetricCard label="Half days today" value={overviewLoading ? '…' : overviewData?.school_summary.half_day ?? '—'} />
                  <MetricCard label="Attendance today" value={overviewLoading ? '…' : <Percent value={overviewData?.school_summary.attendance_percentage} />} />
                  <MetricCard label="Below 75%" value={overviewLoading ? '…' : overviewData?.defaulters_below_threshold.length ?? '—'} note="All recorded days" />
                  <MetricCard label="Pending leave" value={leaveLoading ? '…' : pendingLeaveCount} note="Open Leave Applications" />
                </div>
              )}
              <AttendanceAnalytics
                analytics={schoolAnalytics}
                loading={schoolAnalyticsLoading}
                error={schoolAnalyticsError}
                onRetry={loadSchoolAnalytics}
                onDateRangeChange={loadSchoolAnalytics}
              />
            </section>
          )}
          <div className="att-portal-grid">
            {portals.map((item) => (
              <FeatureCard
                key={item.id}
                {...item}
                pendingCount={item.id === 'leaves' ? pendingLeaveCount : 0}
                onClick={() => openPortal(item.id)}
              />
            ))}
          </div>
        </>
      )}

      {isFeaturePage && (
        <>
          <PageHeading
            title={`${page === 'student' ? 'Student' : 'Faculty'} Portal`}
            description={page === 'student'
              ? 'Mark attendance and review attendance reports.'
              : 'Manage class attendance, view records, and review reports.'}
            onBack={backToPortals}
            backLabel={portalOnly ? 'Dashboard' : 'Attendance Management'}
          />
          <div className="att-feature-grid">
            {page === 'student' ? (
              <>
                <FeatureCard title="Mark Attendance" description="Open the existing class attendance register." action="Open attendance" icon={ClipboardCheck} onClick={openAttendance} />
                <FeatureCard title="Attendance Reports" description="Review student records, class attendance, and threshold matches." action="View reports" icon={FileBarChart2} onClick={() => openReports('student')} />
              </>
            ) : (
              <>
                <FeatureCard title="Mark Attendance" description="Load a class roll call and save attendance." action="Mark attendance" icon={ClipboardCheck} onClick={openAttendance} />
                <FeatureCard title="View Attendance" description="Review class attendance records by date range." action="View records" icon={CalendarDays} onClick={openView} />
                <FeatureCard title="Attendance Reports" description="Analyse student records, class attendance, and thresholds." action="View reports" icon={FileBarChart2} onClick={() => openReports('student')} />
              </>
            )}
          </div>
        </>
      )}

      {page === 'leaves' && (
        <>
          <PageHeading
            title="Leave applications"
            description="Review student requests. Decisions are sent privately to the student."
            onBack={backToPortals}
            backLabel={portalOnly ? 'Dashboard' : 'Attendance Management'}
          />
          <div className="att-leave-summary">
            <div><Bell size={17} /><strong>{pendingLeaveCount}</strong><span>pending review</span></div>
            <button
              type="button"
              className="att-secondary-button"
              onClick={() => {
                setLeaveLoading(true);
                setLeaveError('');
                setLeaveReloadKey((key) => key + 1);
              }}
            >
              Refresh applications
            </button>
          </div>
          <div className="att-report-tabs att-leave-tabs" role="tablist" aria-label="Leave application status">
            {[
              ['PENDING', 'Pending'],
              ['APPROVED', 'Approved'],
              ['REJECTED', 'Rejected'],
              ['ALL', 'All applications'],
            ].map(([statusValue, label]) => (
              <button
                type="button"
                role="tab"
                aria-selected={leaveFilter === statusValue}
                className={leaveFilter === statusValue ? 'is-active' : ''}
                key={statusValue}
                onClick={() => setLeaveFilter(statusValue)}
              >
                {label}
                {statusValue === 'PENDING' && pendingLeaveCount > 0 && <span className="att-tab-count">{pendingLeaveCount}</span>}
              </button>
            ))}
          </div>
          {leaveActionError && <p className="att-leave-error" role="alert">{leaveActionError}</p>}
          {previewMode || !token ? (
            <EmptyPanel title="Sign in to review leave applications.">Leave information is private to the authenticated school and is not shown in preview mode.</EmptyPanel>
          ) : leaveError ? (
            <div className="att-error-panel" role="alert">
              <CircleAlert size={18} />
              <div><strong>Unable to load leave applications</strong><p>{leaveError}</p></div>
              <button
                type="button"
                className="att-secondary-button"
                onClick={() => {
                  setLeaveLoading(true);
                  setLeaveError('');
                  setLeaveReloadKey((key) => key + 1);
                }}
              >Try again</button>
            </div>
          ) : leaveLoading ? (
            <div className="att-loading-panel" role="status"><span className="att-spinner" />Loading leave applications…</div>
          ) : visibleLeaveRequests.length ? (
            <div className="att-leave-list">
              {visibleLeaveRequests.map((application) => (
                <article className="att-leave-card" key={application.id}>
                  <div className="att-leave-card-heading">
                    <div>
                      <h2>{application.student_name} <span>· {application.student_id}</span></h2>
                      <p>Class {application.class_grade || '—'}{application.section ? ` · Section ${application.section}` : ''} · Applied {new Date(application.created_at).toLocaleDateString()}</p>
                    </div>
                    <span className={`att-leave-status status-${application.status.toLowerCase()}`}>{application.status === 'PENDING' ? 'Pending approval' : application.status[0] + application.status.slice(1).toLowerCase()}</span>
                  </div>
                  <div className="att-leave-detail-grid">
                    <div><span>Leave dates</span><strong>{application.start_date} – {application.end_date}</strong></div>
                    <div><span>Duration</span><strong>{application.total_days} {application.total_days === 1 ? 'day' : 'days'}</strong></div>
                    <div><span>Reason type</span><strong>{application.leave_type === 'MEDICAL' ? 'Medical' : application.leave_type === 'FAMILY' ? 'Family emergency' : application.leave_type === 'PERSONAL' ? 'Personal' : 'Other'}</strong></div>
                    <div className="att-leave-reason"><span>Details</span><strong>{application.reason}</strong></div>
                  </div>
                  {application.review_remarks && <p className="att-leave-review-note">Previous response: {application.review_remarks}</p>}
                  {application.status === 'PENDING' && (
                    <>
                      <label className="att-leave-response">
                        <span>Administrator response {leaveRemarks[application.id]?.trim() ? '' : '(required to reject)'}</span>
                        <textarea
                          rows="2"
                          maxLength="255"
                          value={leaveRemarks[application.id] || ''}
                          onChange={(event) => setLeaveRemarks((current) => ({ ...current, [application.id]: event.target.value }))}
                          placeholder="Add a response or rejection reason."
                        />
                      </label>
                      <div className="att-leave-actions">
                        <button
                          type="button"
                          className="att-reject-button"
                          onClick={() => reviewLeave(application, 'REJECTED')}
                          disabled={leaveActionId === application.id}
                        >
                          <XCircle size={15} />{leaveActionId === application.id ? 'Saving…' : 'Reject'}
                        </button>
                        <button
                          type="button"
                          className="att-approve-button"
                          onClick={() => reviewLeave(application, 'APPROVED')}
                          disabled={leaveActionId === application.id}
                        >
                          <Check size={15} />{leaveActionId === application.id ? 'Saving…' : 'Approve'}
                        </button>
                      </div>
                    </>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <EmptyPanel title={`No ${leaveFilter === 'ALL' ? '' : `${leaveFilter.toLowerCase()} `}leave applications.`}>
              {leaveFilter === 'PENDING' ? 'New student requests will appear here for review.' : 'No applications match this status.'}
            </EmptyPanel>
          )}
        </>
      )}

      {page === 'mark' && (
        <MarkAttendance
          token={token}
          stats={stats}
          statsLoading={statsLoading}
          statsError={statsError}
          previewMode={previewMode}
          onBack={() => setPage(returnPage)}
        />
      )}

      {['reports', 'view'].includes(page) && (
        <>
          <PageHeading
            title={page === 'view' ? 'View Attendance' : 'Attendance Reports'}
            description={page === 'view' ? 'Review attendance records for classes available to your account.' : reportDescription}
            onBack={() => setPage(portal)}
            backLabel={`${portal === 'student' ? 'Student' : 'Faculty'} Portal`}
          />
          {page === 'reports' && (
            <div className="att-report-tabs" role="tablist" aria-label="Attendance report type">
              {visibleReportTabs.map(({ id, label, icon: Icon }) => (
                <button
                  type="button"
                  role="tab"
                  aria-selected={reportType === id}
                  className={reportType === id ? 'is-active' : ''}
                  key={id}
                  onClick={() => changeReportType(id)}
                >
                  <Icon size={16} />{label}
                </button>
              ))}
            </div>
          )}

          <form className="att-filter-panel" onSubmit={applyFilters}>
            <div className="att-filter-heading"><div><h2>Filters</h2><p>Choose only the information needed for this report.</p></div><CalendarDays size={18} /></div>
            <div className="att-filter-grid">
              <label><span>Start date</span><input type="date" value={filters.startDate} onChange={(event) => updateFilter('startDate', event.target.value)} required /></label>
              <label><span>End date</span><input type="date" value={filters.endDate} onChange={(event) => updateFilter('endDate', event.target.value)} required /></label>
              {(['class', 'student'].includes(activeReportType) || page === 'view') && (
                <>
                  <label><span>Class</span>
                    <select value={filters.classGrade} onChange={(event) => setFilters((current) => ({ ...current, classGrade: event.target.value, section: '' }))} disabled={loading && !data}>
                      <option value="">All classes</option>
                      {classOptions.map((item) => <option key={item.class_grade} value={item.class_grade}>{item.class_grade}</option>)}
                    </select>
                  </label>
                  <label><span>Section</span>
                    <select value={filters.section} onChange={(event) => updateFilter('section', event.target.value)} disabled={!filters.classGrade}>
                      <option value="">All sections</option>
                      {sections.map((section) => <option key={section} value={section}>{section}</option>)}
                    </select>
                  </label>
                </>
              )}
              {activeReportType === 'student' && (
                <label className="att-search-field"><span>Student (any class)</span><span className="att-search-input"><Search size={16} /><input value={filters.search} onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value, studentId: '' }))} placeholder="Search by name or student ID" /></span></label>
              )}
              {activeReportType === 'special' && (
                <>
                  <label><span>Attendance comparison</span>
                    <select value={filters.comparison} onChange={(event) => updateFilter('comparison', event.target.value)}>
                      <option value="">Choose comparison</option><option value="lt">Less than (&lt;)</option><option value="gt">Greater than (&gt;)</option>
                    </select>
                  </label>
                  <label><span>Attendance percentage</span><span className="att-percent-input"><input type="number" min="0" max="100" step="0.1" value={filters.percentage} onChange={(event) => updateFilter('percentage', event.target.value)} disabled={!filters.comparison} placeholder="e.g. 75" /><span>%</span></span></label>
                </>
              )}
            </div>
            {filterError && <p className="att-filter-error" role="alert"><CircleAlert size={15} />{filterError}</p>}
            <div className="att-filter-actions">
              <button type="button" className="att-secondary-button" onClick={resetFilters}>Reset</button>
              <button type="submit" className="att-primary-button">Apply filter <ArrowRight size={15} /></button>
            </div>
          </form>

          {previewMode || !token ? (
            <EmptyPanel title="Sign in to load attendance reports.">Reports use attendance records connected to your school; preview mode does not display sample data.</EmptyPanel>
          ) : error ? (
            <div className="att-error-panel" role="alert"><CircleAlert size={18} /><div><strong>Unable to load attendance data</strong><p>{error}</p></div><button type="button" className="att-secondary-button" onClick={() => loadReport(page, reportType, applied)}>Try again</button></div>
          ) : loading ? (
            <div className="att-loading-panel" role="status"><span className="att-spinner" />Loading attendance records…</div>
          ) : activeReportType === 'special' && (!applied.comparison || applied.percentage === '') ? (
            <EmptyPanel title="Choose an attendance threshold.">Select “Less than” or “Greater than”, enter a percentage from 0 to 100, then apply the filter.</EmptyPanel>
          ) : data ? (
            <div className="att-results">
              <div className="att-results-heading"><div><h2>{page === 'view' ? 'Class attendance records' : reportTabs.find((item) => item.id === activeReportType)?.label + ' report'}</h2><p>{data.filters.start_date} – {data.filters.end_date}{data.filters.class_grade ? ` · Class ${data.filters.class_grade}` : ' · All classes'}{data.filters.section ? ` · Section ${data.filters.section}` : ''}</p></div><span className="att-live-badge"><CheckCircle2 size={14} />Live records</span></div>
              <div className="att-metrics-grid" aria-label="Attendance summary">
                <MetricCard label="Students in scope" value={data.summary.total_students} />
                <MetricCard label="Attendance entries" value={data.summary.total_days} note="Daily records in selected dates" />
                <MetricCard label="Overall attendance" value={<Percent value={data.summary.attendance_percentage} />} />
                <MetricCard label="Present days" value={data.summary.present} />
                <MetricCard label="Absent days" value={data.summary.absent} />
                <MetricCard label="Below 75% in report" value={data.students.filter((student) => student.attendance_percentage != null && student.attendance_percentage < 75).length} />
                <MetricCard label="Pending leave" value={pendingLeaveCount} note="Review in Leave Applications" />
              </div>

              {activeReportType === 'student' && (
                <>
                  <section className="att-result-card">
                    <h3>Students matching your search</h3>
                    <AttendanceTable
                      columns={[
                        ...studentColumns.slice(0, 4),
                        { key: 'total_days', label: 'Working days' },
                        { key: 'present_days', label: 'Present' },
                        { key: 'absent_days', label: 'Absent' },
                        { key: 'attendance_percentage', label: 'Attendance', render: (row) => <Percent value={row.attendance_percentage} /> },
                        { key: 'open', label: 'Profile', render: (row) => <button type="button" className="att-table-link" onClick={() => selectStudent(row.student_id)}>{applied.studentId === row.student_id ? 'Selected' : 'Open profile'}</button> },
                      ]}
                      rows={data.students.map((row) => ({ ...row, key: row.student_id }))}
                      emptyMessage="Try another student name or ID, or adjust the class and date filters."
                      exportTitle="Student attendance report"
                    />
                  </section>
                  {data.selected_student && (
                    <section className="att-result-card">
                      <div className="att-results-heading"><div><h3>{data.selected_student.name} · {data.selected_student.student_id}</h3><p>{data.selected_student.class_grade || 'Class not set'}{data.selected_student.section ? ` · Section ${data.selected_student.section}` : ''} · {data.selected_student.total_days} recorded days · <Percent value={data.selected_student.attendance_percentage} /></p></div></div>
                      <div className="att-metrics-grid att-student-profile-metrics">
                        <MetricCard label="Attendance" value={<Percent value={data.selected_student.attendance_percentage} />} note="Half days count as 0.5" />
                        <MetricCard label="Present days" value={data.selected_student.present_days} />
                        <MetricCard label="Half days" value={data.selected_student.half_day_days} />
                        <MetricCard label="Absent days" value={data.selected_student.absent_days} />
                      </div>
                      <AttendanceAnalytics
                        key={`${data.selected_student.student_id}-${applied.startDate}-${applied.endDate}`}
                        analytics={studentAnalytics}
                        loading={studentAnalyticsLoading}
                        error={studentAnalyticsError}
                        onRetry={loadSelectedStudentAnalytics}
                        onDateRangeChange={loadSelectedStudentAnalytics}
                        initialStartDate={applied.startDate}
                        initialEndDate={applied.endDate}
                      />
                      <div className="att-history-controls">
                        <h3>Individual attendance history</h3>
                        <button type="button" className="att-secondary-button att-history-full-button" onClick={loadFullStudentHistory}>
                          View full history
                        </button>
                        <label><span>Subject</span>
                          <select value={historySubject} onChange={(event) => setHistorySubject(event.target.value)}>
                            <option value="all">All subjects</option>
                            <option value="Daily attendance">Daily attendance</option>
                            {selectedHistorySubjects.map((subject) => <option key={subject} value={subject}>{subject}</option>)}
                          </select>
                        </label>
                        <label><span>Status</span>
                          <select value={historyStatus} onChange={(event) => setHistoryStatus(event.target.value)}>
                            <option value="all">All statuses</option>
                            <option value="PRESENT">Present</option>
                            <option value="LATE">Late</option>
                            <option value="ABSENT">Absent</option>
                            <option value="HALF_DAY">Half day</option>
                            <option value="MEDICAL">Medical leave</option>
                          </select>
                        </label>
                        <label><span>Date</span><input type="date" value={historyDate} onChange={(event) => setHistoryDate(event.target.value)} /></label>
                      </div>
                      <AttendanceTable
                        columns={[
                          { key: 'date', label: 'Date' },
                          { key: 'subject', label: 'Subject' },
                          { key: 'status', label: 'Status' },
                          { key: 'remarks', label: 'Remarks' },
                        ]}
                        rows={selectedHistoryRecords}
                        emptyMessage="No attendance records match these individual history filters for this student and date range."
                        exportTitle="Student attendance history"
                      />
                    </section>
                  )}
                </>
              )}

              {activeReportType === 'class' && (
                <section className="att-result-card">
                  <h3>Class attendance by student</h3>
                  <AttendanceTable
                    columns={studentColumns}
                    rows={data.students.map((row) => ({ ...row, key: row.student_id }))}
                    emptyMessage="No students or attendance records match the selected class and date range."
                    exportTitle="Class attendance report"
                  />
                </section>
              )}

              {activeReportType === 'special' && (
                <section className="att-result-card">
                  <h3>Students matching the attendance threshold</h3>
                  <AttendanceTable
                    columns={studentColumns}
                    rows={data.students.map((row) => ({ ...row, key: row.student_id }))}
                    emptyMessage="No students match this attendance threshold for the selected date range."
                    exportTitle="Attendance threshold report"
                  />
                </section>
              )}

            </div>
          ) : null}
          {statsError && statsLoading && <p className="att-data-note">Refreshing school class data…</p>}
        </>
      )}

      {page === 'submission' && !portalOnly && (
        <>
          <PageHeading
            title="Attendance Submission Status"
            description="Check which classes have or have not marked attendance for a date."
            onBack={() => setPage(portal)}
            backLabel={`${portal === 'student' ? 'Student' : 'Faculty'} Portal`}
          />
          <div className="att-report-tabs" role="tablist" aria-label="Attendance report type">
            {visibleReportTabs.map(({ id, label, icon: Icon }) => (
              <button
                type="button"
                role="tab"
                aria-selected={reportType === id}
                className={reportType === id ? 'is-active' : ''}
                key={id}
                onClick={() => changeReportType(id)}
              >
                <Icon size={16} />{label}
              </button>
            ))}
          </div>
          <form className="att-submission-date" onSubmit={applySubmissionDate}>
            <label><span>Attendance date</span><input type="date" value={submissionDate} onChange={(event) => setSubmissionDate(event.target.value)} required /></label>
            <button type="submit" className="att-primary-button">Check status <ArrowRight size={15} /></button>
          </form>
          {previewMode || !token ? (
            <EmptyPanel title="Sign in to check attendance submissions.">Submission status is loaded from the school attendance overview; preview mode does not display sample data.</EmptyPanel>
          ) : submissionError ? (
            <div className="att-error-panel" role="alert"><CircleAlert size={18} /><div><strong>Unable to load submission status</strong><p>{submissionError}</p></div><button type="button" className="att-secondary-button" onClick={() => loadSubmissionStatus(submissionDate)}>Try again</button></div>
          ) : submissionLoading ? (
            <div className="att-loading-panel" role="status"><span className="att-spinner" />Loading class submission status…</div>
          ) : submissionData ? (
            <div className="att-results">
              <div className="att-metrics-grid att-submission-metrics">
                <MetricCard label="Total classes" value={submissionRows.length} />
                <MetricCard label="Marked" value={submittedCount} />
                <MetricCard label="Not marked" value={missingCount} />
                <MetricCard label="Students in classes" value={submissionRows.reduce((total, item) => total + item.total_students, 0)} />
              </div>
              <section className="att-result-card">
                <h3>Class attendance status · {submissionData.date}</h3>
                <p className="att-submission-note">The existing attendance API reports a class as marked when at least one attendance record exists; it does not indicate whether every student has been marked.</p>
                <AttendanceTable
                  columns={[
                    { key: 'class_grade', label: 'Class', render: (row) => row.class_grade || '—' },
                    { key: 'section', label: 'Section', render: (row) => row.section || '—' },
                    { key: 'total_students', label: 'Students' },
                    { key: 'marked_count', label: 'Attendance records' },
                    { key: 'status', label: 'Attendance', render: (row) => <span className={`att-submission-status ${row.is_marked ? 'is-submitted' : 'is-missing'}`}>{row.is_marked ? 'Marked' : 'Not marked'}</span> },
                  ]}
                  rows={submissionRows.map((row, index) => ({ ...row, key: `${row.class_grade}-${row.section}-${index}` }))}
                  emptyMessage="No class or section records are available."
                  exportTitle="Attendance submission status"
                />
              </section>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
