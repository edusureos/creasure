import { useMemo, useRef, useState } from 'react';
import './attendance-analytics.css';

const VIEWS = [
  { id: 'monthly', label: 'Monthly trend' },
  { id: 'weekly', label: 'Weekly trend' },
  { id: 'daily', label: 'Date-wise' },
];

function percent(value) {
  return value == null ? null : Math.max(0, Math.min(100, Number(value)));
}

function AttendanceLineChart({ rows, labelKey, dateWise = false }) {
  const visibleRows = dateWise ? rows : rows.slice(-12);
  if (!visibleRows.length) {
    return <p className="att-chart-empty">No attendance records are available for this view yet.</p>;
  }

  const width = Math.max(720, visibleRows.length * 52);
  const height = 220;
  const left = 36;
  const right = 10;
  const top = 14;
  const bottom = 22;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const points = visibleRows.map((row, index) => {
    const value = percent(row.attendance_percentage);
    return {
      x: visibleRows.length === 1 ? left + plotWidth / 2 : left + (plotWidth * index) / (visibleRows.length - 1),
      y: value == null ? null : top + plotHeight * (1 - value / 100),
      value,
      row,
    };
  });
  const validPoints = points.filter((point) => point.y != null);
  const line = validPoints.map((point) => `${point.x},${point.y}`).join(' ');
  const thresholdY = top + plotHeight * 0.25;
  const gridValues = [100, 75, 50, 25, 0];

  return (
    <div className="att-line-chart-wrap">
      <svg
        className="att-line-chart"
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: `${width}px` }}
        role="img"
        aria-label="Attendance percentage trend"
      >
        {gridValues.map((value) => {
          const y = top + plotHeight * (1 - value / 100);
          return (
            <g key={value}>
              <line x1={left} x2={width - right} y1={y} y2={y} className={value === 75 ? 'att-chart-threshold' : 'att-chart-gridline'} />
              <text x="0" y={y + 4} className="att-chart-axis-label">{value}%</text>
            </g>
          );
        })}
        <polyline points={line} className="att-chart-line" />
        {points.map((point, index) => point.y == null ? null : (
          <circle
            key={`${point.row[labelKey]}-${index}`}
            cx={point.x}
            cy={point.y}
            r="4"
            className={point.value < 75 ? 'att-chart-point is-low' : 'att-chart-point'}
          >
            <title>{`${point.row.date || point.row[labelKey]}: ${point.value}%`}</title>
          </circle>
        ))}
        <line x1={left} x2={width - right} y1={thresholdY} y2={thresholdY} className="att-chart-threshold-line" />
      </svg>
      <div
        className="att-chart-x-labels"
        style={{
          width: `${width}px`,
          gridTemplateColumns: `repeat(${visibleRows.length}, minmax(2.5rem, 1fr))`,
        }}
      >
        {visibleRows.map((row, index) => (
          <span key={`${row[labelKey]}-${index}`} title={row[labelKey]} className={row.attendance_percentage != null && row.attendance_percentage < 75 ? 'is-low' : ''}>
            {row[labelKey]}
          </span>
        ))}
      </div>
      <p className="att-chart-key"><i /> Attendance % <span><i /> Below 75% minimum</span></p>
    </div>
  );
}

function AttendanceComparison({ rows }) {
  const totals = rows.reduce((result, row) => ({
    present: result.present + Number(row.present_days || 0),
    half: result.half + Number(row.half_day_days || 0),
    absent: result.absent + Number(row.absent_days || 0),
    medical: result.medical + Number(row.medical_days || 0),
  }), { present: 0, half: 0, absent: 0, medical: 0 });
  const values = [
    { label: 'Present', value: totals.present, color: 'present' },
    { label: 'Half day', value: totals.half, color: 'half' },
    { label: 'Absent', value: totals.absent, color: 'absent' },
    { label: 'Medical leave', value: totals.medical, color: 'medical' },
  ];
  const max = Math.max(1, ...values.map((item) => item.value));

  return (
    <div className="att-comparison" aria-label="Present, half day, absent and medical attendance comparison">
      <h3>Attendance record comparison</h3>
      {values.map((item) => (
        <div className="att-comparison-row" key={item.label}>
          <span>{item.label}</span>
          <div className="att-comparison-track"><i className={`is-${item.color}`} style={{ width: `${(item.value / max) * 100}%` }} /></div>
          <strong>{item.value}</strong>
        </div>
      ))}
    </div>
  );
}

export default function AttendanceAnalytics({
  analytics,
  loading,
  error,
  onRetry,
  onDateRangeChange,
  initialStartDate = '',
  initialEndDate = '',
}) {
  const [view, setView] = useState('monthly');
  const [dateRangeError, setDateRangeError] = useState('');
  const dateRangeFormRef = useRef(null);
  const trendRows = useMemo(() => {
    if (view === 'daily') return analytics?.daily || [];
    if (view === 'weekly') {
      return analytics?.weekly?.map((row) => ({
        ...row,
        chart_label: `${row.start_date.slice(5)} – ${row.end_date.slice(5)}`,
      })) || [];
    }
    return analytics?.monthly || [];
  }, [analytics, view]);
  const monthlyRows = analytics?.monthly || [];

  function readDateRange() {
    const formData = new FormData(dateRangeFormRef.current);
    return {
      startDate: String(formData.get('start_date') || ''),
      endDate: String(formData.get('end_date') || ''),
    };
  }

  function applyDateRange(event) {
    event.preventDefault();
    const range = readDateRange();
    if (!range.startDate || !range.endDate) {
      setDateRangeError('Choose both a start date and an end date.');
      return;
    }
    if (range.startDate > range.endDate) {
      setDateRangeError('The start date must be on or before the end date.');
      return;
    }
    setDateRangeError('');
    onDateRangeChange?.(range.startDate, range.endDate);
  }

  function resetDateRange() {
    const form = dateRangeFormRef.current;
    if (form) {
      form.elements.namedItem('start_date').value = '';
      form.elements.namedItem('end_date').value = '';
    }
    setDateRangeError('');
    onDateRangeChange?.('', '');
  }

  return (
    <section className="att-analytics-card" aria-label="Attendance analytics">
      <div className="att-analytics-heading">
        <div>
          <h2>Graphs &amp; analytics</h2>
          <p>Review attendance trends over a date range you choose.</p>
        </div>
        <div className="att-analytics-tabs" role="tablist" aria-label="Attendance chart view">
          {VIEWS.map((item) => (
            <button
              type="button"
              key={item.id}
              role="tab"
              aria-selected={view === item.id}
              className={view === item.id ? 'is-active' : ''}
              onClick={() => setView(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      <form className="att-analytics-date-filters" ref={dateRangeFormRef} onSubmit={applyDateRange}>
        <label>
          <span>From</span>
          <input type="date" name="start_date" defaultValue={initialStartDate} />
        </label>
        <label>
          <span>To</span>
          <input type="date" name="end_date" defaultValue={initialEndDate} />
        </label>
        <button type="submit" disabled={loading || !onDateRangeChange}>Apply dates</button>
        <button type="button" className="att-analytics-reset" disabled={loading || !onDateRangeChange} onClick={resetDateRange}>All dates</button>
        {dateRangeError && <p className="att-analytics-range-error" role="alert">{dateRangeError}</p>}
      </form>
      {error ? (
        <div className="att-chart-error" role="alert">
          <span>{error}</span>
          {onRetry && (
            <button type="button" onClick={() => {
              const range = readDateRange();
              onRetry(range.startDate, range.endDate);
            }}>Retry</button>
          )}
        </div>
      ) : loading ? (
        <p className="att-chart-empty" role="status">Loading attendance analytics…</p>
      ) : (
        <>
          <AttendanceLineChart
            rows={trendRows}
            labelKey={view === 'weekly' ? 'chart_label' : 'label'}
            dateWise={view === 'daily'}
          />
          <AttendanceComparison rows={monthlyRows} />
        </>
      )}
    </section>
  );
}
