function parseRecordDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error('An attendance record has an invalid date.');
  }
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    throw new Error('An attendance record has an invalid date.');
  }
  return date;
}

function getErrorMessage(payload, statusCode) {
  if (typeof payload?.detail === 'string') return payload.detail;
  if (payload && typeof payload === 'object') {
    const messages = Object.entries(payload).map(([field, value]) => {
      const details = Array.isArray(value) ? value.join(' ') : String(value);
      return `${field}: ${details}`;
    }).filter(Boolean);
    if (messages.length) return messages.join(' ');
  }
  return `Attendance records could not be loaded (HTTP ${statusCode}).`;
}

function getToken() {
  const token = window.localStorage.getItem('accessToken');
  if (!token) throw new Error('Your sign-in session is missing. Please sign in again.');
  return token;
}

async function attendanceRequest(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      Authorization: `Bearer ${getToken()}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });
  let payload;
  try {
    payload = response.status === 204 ? null : await response.json();
  } catch {
    throw new Error(`Attendance request could not be read (HTTP ${response.status}).`);
  }
  if (!response.ok) {
    const message = getErrorMessage(payload, response.status);
    throw new Error(message);
  }
  return payload;
}

export async function fetchAttendance(monthDate, signal) {
  const params = monthDate
    ? `?${new URLSearchParams({
      month: String(monthDate.getMonth() + 1),
      year: String(monthDate.getFullYear()),
    })}`
    : '';
  const payload = await attendanceRequest(`/api/users/attendance/summary/${params}`, { signal });
  if (!Array.isArray(payload?.records)) throw new Error('The attendance response has an invalid format.');
  if (!Number.isInteger(payload.total_days) || payload.total_days < 0) {
    throw new Error('The attendance response has an invalid working-day total.');
  }

  const records = payload.records.map((record) => {
    if (!record || typeof record.status !== 'string') {
      throw new Error('An attendance record has an invalid status.');
    }
    return { ...record, parsedDate: parseRecordDate(record.date) };
  });

  if (!Array.isArray(payload.subject_records)) {
    throw new Error('The attendance response has an invalid subject history.');
  }

  return {
    records,
    totalDays: payload.total_days,
    presentDays: payload.present_days ?? 0,
    lateDays: payload.late_days ?? 0,
    halfDayDays: payload.half_day_days ?? 0,
    absentDays: payload.absent_days ?? 0,
    medicalDays: payload.medical_days ?? 0,
    attendancePercentage: payload.attendance_percentage ?? 0,
    subjectRecords: payload.subject_records.map((record) => ({
      ...record,
      parsedDate: parseRecordDate(record.date),
    })),
  };
}

export async function fetchAttendanceAnalytics(studentId, signal, dateRange = {}) {
  const params = new URLSearchParams();
  if (studentId) params.set('student_id', studentId);
  if (dateRange.startDate) params.set('start_date', dateRange.startDate);
  if (dateRange.endDate) params.set('end_date', dateRange.endDate);
  const query = params.toString();
  const payload = await attendanceRequest(
    `/api/users/attendance/analytics/${query ? `?${query}` : ''}`,
    { signal },
  );
  if (!Array.isArray(payload?.daily) || !Array.isArray(payload?.monthly) || !Array.isArray(payload?.weekly)) {
    throw new Error('The attendance analytics response has an invalid format.');
  }
  return payload;
}

export async function fetchLeaveRequests(statusFilter = '', signal) {
  const params = new URLSearchParams();
  if (statusFilter) params.set('status', statusFilter);
  const query = params.toString();
  const payload = await attendanceRequest(
    `/api/users/attendance/leaves/${query ? `?${query}` : ''}`,
    { signal },
  );
  if (!Array.isArray(payload)) throw new Error('The leave applications response has an invalid format.');
  return payload;
}

export async function submitLeaveApplication(application, signal) {
  return attendanceRequest('/api/users/attendance/leaves/', {
    method: 'POST',
    body: JSON.stringify(application),
    signal,
  });
}

export async function fetchAttendanceNotifications(signal) {
  const payload = await attendanceRequest('/api/users/attendance/notifications/', { signal });
  if (!Array.isArray(payload?.notifications) || !Number.isInteger(payload?.unread_count)) {
    throw new Error('The attendance notifications response has an invalid format.');
  }
  return payload;
}

export async function markAttendanceNotificationRead(notificationId, signal) {
  return attendanceRequest(`/api/users/attendance/notifications/${encodeURIComponent(notificationId)}/`, {
    method: 'PATCH',
    body: JSON.stringify({}),
    signal,
  });
}

export function getCurrentAttendanceStreak(records, today = new Date()) {
  const chronological = [...records]
    .sort((a, b) => a.parsedDate - b.parsedDate)
    .filter((record) => record.parsedDate <= today);
  let current = 0;

  for (let index = chronological.length - 1; index >= 0; index -= 1) {
    if (!['PRESENT', 'LATE'].includes(chronological[index].status.toUpperCase())) break;
    current += 1;
  }

  return current;
}
