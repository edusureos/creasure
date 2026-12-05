from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.db import models
from pathlib import Path
from uuid import uuid4


def notice_attachment_path(instance, filename):
    extension = Path(filename).suffix.lower()
    return f'notices/school_{instance.school_id}/{uuid4().hex}{extension}'

from django.conf import settings

class CustomUserManager(BaseUserManager):
    def create_user(self, username, password=None, **extra_fields):
        if not username:
            raise ValueError('The Username field must be set')
        user = self.model(username=username, **extra_fields)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, username, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        extra_fields.setdefault('role', 'SUPER_ADMIN')
        return self.create_user(username, password, **extra_fields)


class User(AbstractUser):
    email = None

    class Role(models.TextChoices):
        SUPER_ADMIN = 'SUPER_ADMIN', 'Super Admin'
        SCHOOL_ADMIN = 'SCHOOL_ADMIN', 'School Admin'
        TEACHER = 'TEACHER', 'Teacher'
        STUDENT = 'STUDENT', 'Student'

    role = models.CharField(max_length=20, choices=Role.choices, default=Role.STUDENT)
    phone_number = models.CharField(max_length=15, unique=True, null=True, blank=True)
    requires_password_change = models.BooleanField(default=True)
    school_id = models.IntegerField(null=True, blank=True)

    REQUIRED_FIELDS = []
    objects = CustomUserManager()

    class Meta:
        indexes = [
            models.Index(fields=['username', 'school_id']),
            models.Index(fields=['role', 'school_id']),
        ]

    def save(self, *args, **kwargs):
        if not self.is_superuser and self.username:
            # 10-Digit ID Pattern: [SCHOOL(3)][ROLE_DIGIT(1)][YEAR(2)][SERIAL(4)]
            if len(self.username) == 10 and self.username.isdigit():
                if self.school_id is None:
                    self.school_id = int(self.username[:3])

                role_digit = self.username[3]
                if role_digit == '0':
                    self.role = self.Role.STUDENT
                elif role_digit == '1':
                    self.role = self.Role.TEACHER
                elif role_digit in ('2', '9'):
                    self.role = self.Role.SCHOOL_ADMIN

        super().save(*args, **kwargs)


class StudentProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='student_profile')
    admission_number = models.CharField(max_length=20, unique=True, null=True, blank=True)
    first_name = models.CharField(max_length=50, blank=True)
    last_name = models.CharField(max_length=50, blank=True)
    class_grade = models.CharField(max_length=10, null=True, blank=True)
    section = models.CharField(max_length=5, null=True, blank=True)
    roll_number = models.PositiveIntegerField(null=True, blank=True)
    dob = models.DateField(null=True, blank=True)
    blood_group = models.CharField(max_length=5, blank=True)
    father_name = models.CharField(max_length=100, blank=True)
    registered_phone = models.CharField(max_length=15, blank=True)
    address = models.TextField(blank=True)

    def __str__(self):
        return f"{self.user.username} - {self.first_name} {self.last_name}".strip()


class TeacherProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='teacher_profile')
    employee_id = models.CharField(max_length=20, unique=True, null=True, blank=True)
    first_name = models.CharField(max_length=50)
    last_name = models.CharField(max_length=50, blank=True)
    subject = models.CharField(max_length=100, blank=True)
    qualification = models.CharField(max_length=100, blank=True)
    class_teacher_of = models.CharField(max_length=15, blank=True, help_text="e.g. 10-A")
    registered_phone = models.CharField(max_length=15, blank=True)
    joining_date = models.DateField(null=True, blank=True)

    def __str__(self):
        return f"{self.user.username} - {self.first_name} {self.last_name}".strip()


class Notice(models.Model):
    class TargetRole(models.TextChoices):
        ALL = 'ALL', 'Everyone'
        STUDENT = 'STUDENT', 'Students'
        TEACHER = 'TEACHER', 'Teachers'

    school_id = models.IntegerField(db_index=True)
    title = models.CharField(max_length=200)
    content = models.TextField()
    target_roles = models.JSONField(default=list)
    target_classes = models.JSONField(default=list, blank=True)
    attachment = models.FileField(upload_to=notice_attachment_path, blank=True)
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name='created_notices')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"[{self.school_id}] {self.title}"


class OTPStore(models.Model):
    phone_number = models.CharField(max_length=15)
    otp = models.CharField(max_length=6)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.phone_number} OTP: {self.otp}"


class Attendance(models.Model):
    class Status(models.TextChoices):
        PRESENT = 'PRESENT', 'Present'
        ABSENT = 'ABSENT', 'Absent'
        LATE = 'LATE', 'Late'
        HALF_DAY = 'HALF_DAY', 'Half day'
        MEDICAL = 'MEDICAL', 'Medical'

    school_id = models.IntegerField(db_index=True)
    student = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name='attendance_records'
    )
    date = models.DateField(db_index=True)
    status = models.CharField(
        max_length=10, choices=Status.choices, default=Status.PRESENT
    )
    remarks = models.CharField(max_length=255, blank=True)
    marked_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name='marked_attendances'
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ('student', 'date')
        ordering = ['-date', 'student__username']
        indexes = [
            models.Index(fields=['school_id', 'date']),
            models.Index(fields=['student', 'date']),
        ]

    def __str__(self):
        return f"{self.student.username} | {self.date} | {self.status}"    


class AttendanceNotification(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='attendance_notifications',
    )
    leave_request = models.ForeignKey(
        'LeaveRequest',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='notifications',
    )
    title = models.CharField(max_length=120)
    message = models.CharField(max_length=255)
    is_read = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [models.Index(fields=['user', 'is_read', '-created_at'])]

    def __str__(self):
        return f"{self.user.username} | {self.title}"


class StudentTemporaryPassword(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="temp_credential",
    )
    temp_password = models.CharField(max_length=128)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.user.username} temp credential"


def _default_attendance_threshold():
    return settings.ATTENDANCE_DEFAULT_THRESHOLD


def _default_max_leave_days():
    return settings.ATTENDANCE_MAX_LEAVE_DAYS


def _default_weekend_days():
    return list(settings.ATTENDANCE_DEFAULT_WEEKEND_DAYS)


def _default_streak_milestones():
    return list(settings.ATTENDANCE_DEFAULT_STREAK_MILESTONES)


def _default_restricted_features():
    return list(settings.ATTENDANCE_DEFAULT_RESTRICTED_FEATURES)


class AttendancePolicy(models.Model):
    school_id = models.IntegerField(unique=True, db_index=True)
    school_name = models.CharField(max_length=150, blank=True)
    min_attendance_percentage = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=_default_attendance_threshold,
    )
    blocking_enabled = models.BooleanField(default=True)
    restricted_features = models.JSONField(default=_default_restricted_features, blank=True)
    max_leave_days = models.PositiveSmallIntegerField(default=_default_max_leave_days)
    weekend_days = models.JSONField(default=_default_weekend_days, blank=True)
    streak_milestones = models.JSONField(default=_default_streak_milestones, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"AttendancePolicy(school={self.school_id}, min={self.min_attendance_percentage}%)"


class SchoolHoliday(models.Model):
    school_id = models.IntegerField(db_index=True)
    date = models.DateField(db_index=True)
    name = models.CharField(max_length=120)
    created_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name='created_holidays'
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('school_id', 'date')
        ordering = ['date']

    def __str__(self):
        return f"[{self.school_id}] {self.date} - {self.name}"


class LeaveRequest(models.Model):
    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Pending'
        APPROVED = 'APPROVED', 'Approved'
        REJECTED = 'REJECTED', 'Rejected'
        CANCELLED = 'CANCELLED', 'Cancelled'

    class LeaveType(models.TextChoices):
        PERSONAL = 'PERSONAL', 'Personal'
        MEDICAL = 'MEDICAL', 'Medical'
        FAMILY = 'FAMILY', 'Family'
        OTHER = 'OTHER', 'Other'

    school_id = models.IntegerField(db_index=True)
    student = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name='leave_requests'
    )
    start_date = models.DateField()
    end_date = models.DateField()
    leave_type = models.CharField(
        max_length=20, choices=LeaveType.choices, default=LeaveType.PERSONAL
    )
    reason = models.TextField()
    status = models.CharField(
        max_length=15, choices=Status.choices, default=Status.PENDING, db_index=True
    )
    reviewed_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name='reviewed_leaves'
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    review_remarks = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['school_id', 'status']),
            models.Index(fields=['student', 'start_date', 'end_date']),
        ]

    @property
    def total_days(self):
        return (self.end_date - self.start_date).days + 1

    def __str__(self):
        return f"{self.student.username} | {self.start_date}..{self.end_date} | {self.status}"


class Subject(models.Model):
    school_id = models.IntegerField(db_index=True)
    name = models.CharField(max_length=100)
    code = models.CharField(max_length=20, blank=True)
    class_grade = models.CharField(max_length=10)
    section = models.CharField(max_length=5, blank=True, default='')
    teacher = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name='assigned_subjects'
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        unique_together = ('school_id', 'name', 'class_grade', 'section')
        ordering = ['class_grade', 'section', 'name']

    def __str__(self):
        sec = f"-{self.section}" if self.section else ""
        return f"[{self.school_id}] {self.name} ({self.class_grade}{sec})"


class SubjectAttendance(models.Model):
    school_id = models.IntegerField(db_index=True)
    student = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name='subject_attendance_records'
    )
    subject = models.ForeignKey(
        Subject, on_delete=models.CASCADE, related_name='attendance_records'
    )
    date = models.DateField(db_index=True)
    status = models.CharField(
        max_length=10, choices=Attendance.Status.choices, default=Attendance.Status.PRESENT
    )
    remarks = models.CharField(max_length=255, blank=True)
    marked_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name='marked_subject_attendances'
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ('student', 'subject', 'date')
        ordering = ['-date', 'subject__name']
        indexes = [
            models.Index(fields=['school_id', 'date']),
            models.Index(fields=['student', 'subject', 'date']),
        ]

    def __str__(self):
        return f"{self.student.username} | {self.subject.name} | {self.date} | {self.status}"