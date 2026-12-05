from django.contrib import admin
from .models import (
    User,
    StudentProfile,
    TeacherProfile,
    Notice,
    OTPStore,
    Attendance,
    AttendancePolicy,
    SchoolHoliday,
    LeaveRequest,
    Subject,
    SubjectAttendance,
)

@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    list_display = ('username', 'phone_number', 'role', 'school_id', 'is_staff')
    search_fields = ('username', 'phone_number')
    list_filter = ('role', 'is_staff')

@admin.register(StudentProfile)
class StudentProfileAdmin(admin.ModelAdmin):
    list_display = ('user', 'admission_number', 'first_name', 'last_name', 'class_grade', 'section', 'roll_number')
    search_fields = ('user__username', 'first_name', 'last_name', 'admission_number')

@admin.register(TeacherProfile)
class TeacherProfileAdmin(admin.ModelAdmin):
    list_display = ('user', 'employee_id', 'first_name', 'last_name', 'subject', 'class_teacher_of')
    search_fields = ('user__username', 'first_name', 'last_name', 'employee_id')

@admin.register(Notice)
class NoticeAdmin(admin.ModelAdmin):
    list_display = ('title', 'school_id', 'target_roles', 'target_classes', 'created_by', 'created_at')
    list_filter = ('school_id', 'created_at')
    search_fields = ('title', 'content')
    
@admin.register(OTPStore)
class OTPStoreAdmin(admin.ModelAdmin):
    list_display = ('phone_number', 'otp', 'created_at')

@admin.register(Attendance)
class AttendanceAdmin(admin.ModelAdmin):
    list_display = ('student', 'date', 'status', 'school_id', 'marked_by')
    list_filter = ('school_id', 'date', 'status')
    search_fields = ('student__username',)


@admin.register(AttendancePolicy)
class AttendancePolicyAdmin(admin.ModelAdmin):
    list_display = ('school_id', 'school_name', 'min_attendance_percentage', 'blocking_enabled', 'max_leave_days')


@admin.register(SchoolHoliday)
class SchoolHolidayAdmin(admin.ModelAdmin):
    list_display = ('school_id', 'date', 'name')
    list_filter = ('school_id', 'date')


@admin.register(LeaveRequest)
class LeaveRequestAdmin(admin.ModelAdmin):
    list_display = ('student', 'school_id', 'start_date', 'end_date', 'leave_type', 'status')
    list_filter = ('school_id', 'status', 'leave_type')
    search_fields = ('student__username',)


@admin.register(Subject)
class SubjectAdmin(admin.ModelAdmin):
    list_display = ('name', 'code', 'school_id', 'class_grade', 'section', 'teacher', 'is_active')
    list_filter = ('school_id', 'class_grade', 'is_active')


@admin.register(SubjectAttendance)
class SubjectAttendanceAdmin(admin.ModelAdmin):
    list_display = ('student', 'subject', 'date', 'status', 'school_id')
    list_filter = ('school_id', 'date', 'status')
    search_fields = ('student__username', 'subject__name')