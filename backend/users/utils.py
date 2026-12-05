import datetime
import math
import secrets
from django.conf import settings
from django.db import transaction
from django.contrib.auth import get_user_model
from django.utils import timezone


ROLE_CODE_MAP = {
    'STUDENT': '0',
    'TEACHER': '1',
    'SCHOOL_ADMIN': '2',
}

def generate_user_id(role: str, school_code: str = "101") -> str:
    """
    Generates 10-digit ID format: [SCHOOL(3)][ROLE(1)][YEAR(2)][SERIAL(4)]
    Example output for Student in 2026: '1010260001'
    """
    User = get_user_model()
    role_digit = ROLE_CODE_MAP.get(role.upper(), '0')
    year_suffix = datetime.datetime.now().strftime('%y')

    prefix = f"{school_code}{role_digit}{year_suffix}"

    with transaction.atomic():
        last_user = (
            User.objects.filter(username__startswith=prefix)
            .order_by('-username')
            .first()
        )

        if last_user and len(last_user.username) == 10 and last_user.username.isdigit():
            last_serial = int(last_user.username[-4:])
            new_serial = last_serial + 1
        else:
            new_serial = 1

        return f"{prefix}{new_serial:04d}"



def generate_temp_password(length: int = 8) -> str:
    """
    Generates an unambiguous random strong password matching StrongPasswordValidator.
    Excludes confusing characters (0, O, 1, l, I) for easy reading on class slips.
    """
    upper = "ABCDEFGHJKLMNPQRSTUVWXYZ"
    lower = "abcdefghijkmnopqrstuvwxyz"
    digits = "23456789"
    special = "@$!%*?&#"

    password_chars = [
        secrets.choice(upper),
        secrets.choice(lower),
        secrets.choice(digits),
        secrets.choice(special),
    ]
    all_chars = upper + lower + digits + special
    password_chars += [secrets.choice(all_chars) for _ in range(length - 4)]
    secrets.SystemRandom().shuffle(password_chars)
    return "".join(password_chars)


def get_school_attendance_policy(school_id):
    """Return normalized attendance policy for a school with settings-based fallbacks."""
    from .models import AttendancePolicy

    policy = AttendancePolicy.objects.filter(school_id=school_id).first() if school_id is not None else None
    weekend_days = (
        policy.weekend_days
        if policy and isinstance(policy.weekend_days, list)
        else list(settings.ATTENDANCE_DEFAULT_WEEKEND_DAYS)
    )
    milestones = (
        policy.streak_milestones
        if policy and isinstance(policy.streak_milestones, list) and policy.streak_milestones
        else list(settings.ATTENDANCE_DEFAULT_STREAK_MILESTONES)
    )
    restricted_features = (
        policy.restricted_features
        if policy and isinstance(policy.restricted_features, list)
        else list(settings.ATTENDANCE_DEFAULT_RESTRICTED_FEATURES)
    )
    return {
        'school_id': school_id,
        'school_name': (policy.school_name.strip() if policy and policy.school_name else '')
        or settings.ATTENDANCE_DEFAULT_SCHOOL_NAME,
        'min_attendance_percentage': float(
            policy.min_attendance_percentage if policy else settings.ATTENDANCE_DEFAULT_THRESHOLD
        ),
        'blocking_enabled': bool(policy.blocking_enabled) if policy else True,
        'restricted_features': [str(f) for f in restricted_features],
        'max_leave_days': int(policy.max_leave_days if policy else settings.ATTENDANCE_MAX_LEAVE_DAYS),
        'weekend_days': {int(d) for d in weekend_days if isinstance(d, int) or str(d).isdigit()},
        'streak_milestones': sorted({int(m) for m in milestones if int(m) > 0}),
    }


def calculate_individual_streak(student, school_id=None, as_of_date=None):
    """
    Compute individual student attendance streak (current, longest, milestones).
    Skips configured weekends, SchoolHoliday dates, and approved leave/medical days.
    """
    from .models import Attendance, LeaveRequest, SchoolHoliday

    resolved_school_id = school_id if school_id is not None else getattr(student, 'school_id', None)
    cutoff_date = as_of_date or timezone.localdate()
    policy = get_school_attendance_policy(resolved_school_id)
    weekend_days = policy['weekend_days']

    holiday_dates = set()
    if resolved_school_id is not None:
        holiday_dates = set(
            SchoolHoliday.objects.filter(
                school_id=resolved_school_id,
                date__lte=cutoff_date,
            ).values_list('date', flat=True)
        )

    approved_leave_dates = set()
    for start_d, end_d in LeaveRequest.objects.filter(
        student=student,
        status=LeaveRequest.Status.APPROVED,
        start_date__lte=cutoff_date,
    ).values_list('start_date', 'end_date'):
        cur = start_d
        while cur <= min(end_d, cutoff_date):
            approved_leave_dates.add(cur)
            cur += datetime.timedelta(days=1)

    records = list(
        Attendance.objects.filter(student=student, date__lte=cutoff_date)
        .order_by('date')
        .values_list('date', 'status')
    )
    record_map = {rec_date: rec_status for rec_date, rec_status in records}

    school_session_dates = set()
    if resolved_school_id is not None:
        school_session_dates = set(
            Attendance.objects.filter(
                school_id=resolved_school_id,
                date__lte=cutoff_date,
            )
            .values_list('date', flat=True)
            .distinct()
        )

    timeline_dates = sorted(set(record_map.keys()) | school_session_dates)
    current_streak = 0
    longest_streak = 0
    last_attended_date = None

    for day in timeline_dates:
        status_val = record_map.get(day)
        is_off_day = day.weekday() in weekend_days or day in holiday_dates

        if status_val in (Attendance.Status.PRESENT, Attendance.Status.LATE):
            current_streak += 1
            last_attended_date = day
            if current_streak > longest_streak:
                longest_streak = current_streak
        elif status_val == Attendance.Status.MEDICAL or day in approved_leave_dates:
            # Excused medical/approved leave does not break or increment streak
            continue
        elif status_val == Attendance.Status.ABSENT:
            current_streak = 0
        elif not is_off_day and day in school_session_dates and records and day > records[0][0]:
            # School was in session after student's first recorded day, and student had no record
            current_streak = 0

    milestones = policy['streak_milestones']
    achieved_milestones = [m for m in milestones if longest_streak >= m]
    next_milestone = next((m for m in milestones if m > current_streak), None)
    days_to_next = (next_milestone - current_streak) if next_milestone is not None else 0
    progress_pct = (
        round((current_streak / next_milestone) * 100, 1)
        if next_milestone
        else 100.0
    )

    return {
        'current_streak': current_streak,
        'longest_streak': longest_streak,
        'last_attended_date': last_attended_date.isoformat() if last_attended_date else None,
        'milestones': milestones,
        'achieved_milestones': achieved_milestones,
        'next_milestone': next_milestone,
        'days_to_next_milestone': days_to_next,
        'milestone_progress_percentage': progress_pct,
    }


def evaluate_attendance_threshold(student, school_id=None):
    """Evaluate a student's attendance against the school's configurable threshold policy."""
    from .models import Attendance

    resolved_school_id = school_id if school_id is not None else getattr(student, 'school_id', None)
    policy = get_school_attendance_policy(resolved_school_id)

    qs = Attendance.objects.filter(student=student)
    total_days = qs.count()
    present_days = qs.filter(status__in=[Attendance.Status.PRESENT, Attendance.Status.LATE]).count()
    absent_days = qs.filter(status=Attendance.Status.ABSENT).count()
    medical_days = qs.filter(status=Attendance.Status.MEDICAL).count()

    percentage = round((present_days / total_days) * 100, 1) if total_days > 0 else None
    required_pct = policy['min_attendance_percentage']
    blocking_enabled = policy['blocking_enabled']
    is_blocked = bool(
        blocking_enabled
        and percentage is not None
        and percentage < required_pct
    )

    classes_needed = 0
    if is_blocked and required_pct > 0:
        ratio = required_pct / 100.0
        if ratio >= 1.0:
            classes_needed = 0
        else:
            needed = (ratio * total_days - present_days) / (1.0 - ratio)
            classes_needed = max(0, math.ceil(needed))

    return {
        'is_blocked': is_blocked,
        'blocking_enabled': blocking_enabled,
        'attendance_percentage': percentage,
        'required_percentage': required_pct,
        'total_days': total_days,
        'present_days': present_days,
        'absent_days': absent_days,
        'medical_days': medical_days,
        'classes_needed_to_unblock': classes_needed,
        'restricted_features': policy['restricted_features'] if is_blocked else [],
    }