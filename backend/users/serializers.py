import json
from pathlib import Path

from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth import get_user_model
from django.utils import timezone
from .models import (
    User,
    StudentProfile,
    TeacherProfile,
    Notice,
    Attendance,
    AttendanceNotification,
    AttendancePolicy,
    SchoolHoliday,
    LeaveRequest,
    Subject,
)
from .utils import get_school_attendance_policy


class CustomLoginSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        # super().validate(attrs) handles the strict ID & Password check securely
        data = super().validate(attrs) 
        
        user = self.user
        if not user.is_superuser and user.username and len(user.username) == 10 and user.username.isdigit():
            expected_role = {'0': User.Role.STUDENT, '1': User.Role.TEACHER, '2': User.Role.SCHOOL_ADMIN, '9': User.Role.SCHOOL_ADMIN}.get(user.username[3])
            if expected_role and user.role != expected_role:
                user.role = expected_role
                user.save(update_fields=['role'])
        if user.is_superuser and user.role not in (User.Role.SUPER_ADMIN, User.Role.SCHOOL_ADMIN):
            user.role = User.Role.SUPER_ADMIN
            user.save(update_fields=['role'])
        
        # Safely fetch phone number from User or StudentProfile
        phone = getattr(user, 'phone_number', '')
        if not phone and hasattr(user, 'student_profile'):
            phone = getattr(user.student_profile, 'registered_phone', '')

        # Build the response payload for the frontend
        data['role'] = user.role
        data['requires_password_change'] = user.requires_password_change
        data['username'] = user.username
        data['phone_number'] = phone  # This fixes the "undefined" error!
        data['school_id'] = user.school_id

        return data


class FirebaseLoginSerializer(serializers.Serializer):
    id_token = serializers.CharField(required=True, help_text="The ID token returned by Firebase Phone Auth")

class FirstLoginPasswordChangeSerializer(serializers.Serializer):
    new_password = serializers.CharField(write_only=True)
    confirm_password = serializers.CharField(write_only=True)

    def validate(self, data):
        if data['new_password'] != data['confirm_password']:
            raise serializers.ValidationError({"password": "Passwords do not match."})
        
        validate_password(data['new_password'])
        return data


class StudentProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = StudentProfile
        fields = [
            'admission_number', 'first_name', 'last_name', 
            'class_grade', 'section', 'roll_number', 'dob', 
            'blood_group', 'father_name', 'registered_phone', 'address'
        ]


class UserSerializer(serializers.ModelSerializer):
    student_profile = StudentProfileSerializer(read_only=True)

    class Meta:
        model = User
        fields = [
            'id', 'username', 'first_name', 'last_name', 
            'phone_number', 'role', 'requires_password_change', 
            'school_id', 'student_profile'
        ]


class UserProfileSerializer(serializers.ModelSerializer):
    student_profile = StudentProfileSerializer(read_only=True)

    class Meta:
        model = User
        fields = [
            'id', 'username', 'phone_number', 'role', 
            'requires_password_change', 'school_id', 'student_profile'
        ]


class SendOTPSerializer(serializers.Serializer):
    identifier = serializers.CharField(help_text="User ID (e.g. 1010260001) or Phone Number")


class VerifyOTPAndResetPasswordSerializer(serializers.Serializer):
    phone_number = serializers.CharField()
    otp = serializers.CharField(max_length=6)
    new_password = serializers.CharField(write_only=True)


import datetime
import secrets
import string
from django.db import transaction
from django.db.models import Max
from .models import User, StudentProfile, TeacherProfile, Notice


def generate_next_erp_id(school_id: int, role_digit: str) -> str:
    """Generates [SCHOOL(3)][ROLE(1)][YEAR(2)][SERIAL(4)] e.g. 1010260001"""
    year_short = datetime.date.today().strftime('%y')
    prefix = f"{int(school_id):03d}{role_digit}{year_short}"

    last_user = (
        User.objects.filter(username__startswith=prefix)
        .aggregate(max_id=Max('username'))
        .get('max_id')
    )

    if last_user and len(last_user) == 10 and last_user[6:].isdigit():
        next_serial = int(last_user[6:]) + 1
    else:
        next_serial = 1

    return f"{prefix}{next_serial:04d}"


def generate_temp_password(length=8) -> str:
    upper = "ABCDEFGHJKLMNPQRSTUVWXYZ"
    lower = "abcdefghijkmnopqrstuvwxyz"
    digits = "23456789"
    special = "@$!%*?&#"
    chars = [
        secrets.choice(upper),
        secrets.choice(lower),
        secrets.choice(digits),
        secrets.choice(special),
    ]
    pool = upper + lower + digits + special
    chars += [secrets.choice(pool) for _ in range(length - 4)]
    secrets.SystemRandom().shuffle(chars)
    return ''.join(chars)

def get_unique_user_phone(phone: str):
    """Returns phone if not already taken on User model, else None (prevents sibling crash)."""
    cleaned = (phone or '').strip()
    if not cleaned:
        return None
    if User.objects.filter(phone_number=cleaned).exists():
        return None
    return cleaned


class AdminCreateStudentSerializer(serializers.ModelSerializer):
    generated_user_id = serializers.CharField(source='user.username', read_only=True)
    temporary_password = serializers.CharField(read_only=True)

    class Meta:
        model = StudentProfile
        fields = [
            'generated_user_id', 'temporary_password',
            'admission_number', 'first_name', 'last_name',
            'class_grade', 'section', 'roll_number', 'dob',
            'blood_group', 'father_name', 'registered_phone', 'address'
        ]

    @transaction.atomic
    def create(self, validated_data):
        request = self.context.get('request')
        school_id = getattr(request.user, 'school_id', None) or 101

        new_username = generate_next_erp_id(school_id, role_digit='0')
        temp_password = generate_temp_password()
        raw_phone = validated_data.get('registered_phone', '')

        user = User.objects.create_user(
            username=new_username,
            password=temp_password,
            first_name=validated_data.get('first_name', ''),
            last_name=validated_data.get('last_name', ''),
            phone_number=get_unique_user_phone(raw_phone),
            role=User.Role.STUDENT,
            school_id=school_id,
            requires_password_change=True,
        )

        profile = StudentProfile.objects.create(user=user, **validated_data)
        profile.temporary_password = temp_password
        return profile


class AdminStudentListSerializer(serializers.ModelSerializer):
    user_id = serializers.CharField(source='user.username', read_only=True)
    is_active = serializers.BooleanField(source='user.is_active', read_only=True)
    temp_password = serializers.SerializerMethodField()

    class Meta:
        model = StudentProfile
        fields = [
            'user_id', 'is_active', 'temp_password', 'admission_number',
            'first_name', 'last_name', 'class_grade', 'section',
            'roll_number', 'dob', 'blood_group', 'father_name',
            'registered_phone', 'address'
        ]

    def get_temp_password(self, obj):
        user = getattr(obj, 'user', None)
        cred = getattr(user, 'temp_credential', None) if user else None
        return cred.temp_password if cred else None


class AdminTeacherSerializer(serializers.ModelSerializer):
    user_id = serializers.CharField(source='user.username', read_only=True)
    is_active = serializers.BooleanField(source='user.is_active', read_only=True)
    temporary_password = serializers.CharField(read_only=True)

    class Meta:
        model = TeacherProfile
        fields = [
            'user_id', 'is_active', 'temporary_password',
            'employee_id', 'first_name', 'last_name',
            'subject', 'qualification', 'class_teacher_of',
            'registered_phone', 'joining_date'
        ]

    @transaction.atomic
    def create(self, validated_data):
        request = self.context.get('request')
        school_id = getattr(request.user, 'school_id', None) or 101

        new_username = generate_next_erp_id(school_id, role_digit='1')
        temp_password = generate_temp_password()
        raw_phone = validated_data.get('registered_phone', '')

        user = User.objects.create_user(
            username=new_username,
            password=temp_password,
            first_name=validated_data.get('first_name', ''),
            last_name=validated_data.get('last_name', ''),
            phone_number=get_unique_user_phone(raw_phone),
            role=User.Role.TEACHER,
            school_id=school_id,
            requires_password_change=True,
        )

        profile = TeacherProfile.objects.create(user=user, **validated_data)
        profile.temporary_password = temp_password
        return profile


class NoticeSerializer(serializers.ModelSerializer):
    MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024
    ATTACHMENT_SIGNATURES = {
        '.pdf': (b'%PDF-',),
        '.jpg': (b'\xff\xd8\xff',),
        '.jpeg': (b'\xff\xd8\xff',),
        '.png': (b'\x89PNG\r\n\x1a\n',),
    }

    created_by = serializers.CharField(source='created_by.username', read_only=True)
    attachment = serializers.FileField(required=False)
    target_roles = serializers.ListField(
        child=serializers.ChoiceField(choices=Notice.TargetRole.choices),
        allow_empty=False,
    )
    target_classes = serializers.ListField(
        child=serializers.CharField(max_length=20),
        required=False,
        default=list,
    )

    class Meta:
        model = Notice
        fields = [
            'id', 'title', 'content',
            'target_roles', 'target_classes', 'attachment',
            'created_by', 'created_at',
        ]
        read_only_fields = ['id', 'created_by', 'created_at']

    def to_internal_value(self, data):
        if hasattr(data, 'getlist'):
            normalized_data = {}
            for field_name in data.keys():
                values = data.getlist(field_name)
                if field_name in ('target_roles', 'target_classes'):
                    if len(values) == 1 and isinstance(values[0], str) and values[0].startswith('['):
                        try:
                            values = json.loads(values[0])
                        except json.JSONDecodeError as error:
                            raise serializers.ValidationError({
                                field_name: 'Provide a valid JSON array.',
                            }) from error
                        if not isinstance(values, list):
                            raise serializers.ValidationError({
                                field_name: 'Provide a JSON array.',
                            })
                    normalized_data[field_name] = values
                else:
                    normalized_data[field_name] = data.get(field_name)
            data = normalized_data
        return super().to_internal_value(data)

    def validate_attachment(self, value):
        extension = Path(value.name).suffix.lower()
        signatures = self.ATTACHMENT_SIGNATURES.get(extension)
        if not signatures:
            raise serializers.ValidationError('Only PDF, JPG, and PNG attachments are allowed.')
        if value.size > self.MAX_ATTACHMENT_SIZE:
            raise serializers.ValidationError('Attachments must be 10 MB or smaller.')

        header = value.read(8)
        value.seek(0)
        if not any(header.startswith(signature) for signature in signatures):
            raise serializers.ValidationError('The attachment content does not match its file type.')
        return value

    def update(self, instance, validated_data):
        previous_attachment_name = instance.attachment.name if instance.attachment else ''
        updated = super().update(instance, validated_data)
        if previous_attachment_name and previous_attachment_name != updated.attachment.name:
            instance.attachment.storage.delete(previous_attachment_name)
        return updated

    def validate_target_roles(self, value):
        unique_roles = list(dict.fromkeys(value))
        if 'ALL' in unique_roles:
            return ['ALL']
        return unique_roles

    def validate_target_classes(self, value):
        cleaned = [str(c).strip() for c in value if str(c).strip()]
        return list(dict.fromkeys(cleaned))

    def validate(self, attrs):
        if attrs.get('target_roles') == ['TEACHER']:
            attrs['target_classes'] = []
        return attrs

class AttendanceItemSerializer(serializers.Serializer):
    student_id = serializers.CharField(help_text="10-digit Student User ID (e.g. 1010260001)")
    status = serializers.ChoiceField(choices=Attendance.Status.choices)
    remarks = serializers.CharField(required=False, allow_blank=True, default='')


class BulkMarkAttendanceSerializer(serializers.Serializer):
    date = serializers.DateField(default=timezone.localdate)
    records = AttendanceItemSerializer(many=True, allow_empty=False)


class StudentAttendanceRecordSerializer(serializers.ModelSerializer):
    marked_by = serializers.CharField(source='marked_by.username', read_only=True)

    class Meta:
        model = Attendance
        fields = ['date', 'status', 'remarks', 'marked_by']


class AttendancePolicySerializer(serializers.ModelSerializer):
    class Meta:
        model = AttendancePolicy
        fields = [
            'school_id',
            'school_name',
            'min_attendance_percentage',
            'blocking_enabled',
            'restricted_features',
            'max_leave_days',
            'weekend_days',
            'streak_milestones',
            'updated_at',
        ]
        read_only_fields = ['school_id', 'updated_at']

    def validate_min_attendance_percentage(self, value):
        if value < 0 or value > 100:
            raise serializers.ValidationError("min_attendance_percentage must be between 0 and 100.")
        return value

    def validate_max_leave_days(self, value):
        if value < 1 or value > 30:
            raise serializers.ValidationError("max_leave_days must be between 1 and 30.")
        return value

    def validate_weekend_days(self, value):
        if not isinstance(value, list) or any(not isinstance(d, int) or d < 0 or d > 6 for d in value):
            raise serializers.ValidationError("weekend_days must be a list of integers from 0 (Mon) to 6 (Sun).")
        return sorted(set(value))

    def validate_streak_milestones(self, value):
        if not isinstance(value, list) or any(not isinstance(m, int) or m <= 0 for m in value):
            raise serializers.ValidationError("streak_milestones must be a list of positive integers.")
        return sorted(set(value))

    def validate_restricted_features(self, value):
        if not isinstance(value, list) or any(not isinstance(item, str) or not item.strip() for item in value):
            raise serializers.ValidationError("restricted_features must be a list of non-empty strings.")
        return [item.strip() for item in value]


class SchoolHolidaySerializer(serializers.ModelSerializer):
    class Meta:
        model = SchoolHoliday
        fields = ['id', 'date', 'name', 'created_at']
        read_only_fields = ['id', 'created_at']


class LeaveRequestCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = LeaveRequest
        fields = ['start_date', 'end_date', 'leave_type', 'reason']

    def validate_reason(self, value):
        cleaned = (value or '').strip()
        if len(cleaned) < 5:
            raise serializers.ValidationError("Please provide a valid reason (at least 5 characters).")
        return cleaned

    def validate(self, attrs):
        start_date = attrs['start_date']
        end_date = attrs['end_date']
        if start_date > end_date:
            raise serializers.ValidationError({"end_date": "end_date must be on or after start_date."})

        student = self.context['student']
        policy = get_school_attendance_policy(student.school_id)
        max_days = policy['max_leave_days']
        requested_days = (end_date - start_date).days + 1
        if requested_days > max_days:
            raise serializers.ValidationError(
                {"end_date": f"Leave applications cannot exceed {max_days} day(s). Requested: {requested_days} day(s)."}
            )

        overlap = LeaveRequest.objects.filter(
            student=student,
            status__in=[LeaveRequest.Status.PENDING, LeaveRequest.Status.APPROVED],
            start_date__lte=end_date,
            end_date__gte=start_date,
        ).exists()
        if overlap:
            raise serializers.ValidationError(
                {"start_date": "You already have a pending or approved leave overlapping these dates."}
            )
        return attrs


class LeaveRequestSerializer(serializers.ModelSerializer):
    student_id = serializers.CharField(source='student.username', read_only=True)
    student_name = serializers.SerializerMethodField()
    class_grade = serializers.SerializerMethodField()
    section = serializers.SerializerMethodField()
    reviewed_by = serializers.CharField(source='reviewed_by.username', read_only=True, default=None)
    total_days = serializers.IntegerField(read_only=True)

    class Meta:
        model = LeaveRequest
        fields = [
            'id',
            'student_id',
            'student_name',
            'class_grade',
            'section',
            'start_date',
            'end_date',
            'total_days',
            'leave_type',
            'reason',
            'status',
            'reviewed_by',
            'reviewed_at',
            'review_remarks',
            'created_at',
        ]

    def get_student_name(self, obj):
        sp = getattr(obj.student, 'student_profile', None)
        if sp:
            name = f"{sp.first_name} {sp.last_name}".strip()
            if name:
                return name
        return obj.student.username

    def get_class_grade(self, obj):
        sp = getattr(obj.student, 'student_profile', None)
        return sp.class_grade if sp else None

    def get_section(self, obj):
        sp = getattr(obj.student, 'student_profile', None)
        return sp.section if sp else None


class LeaveReviewSerializer(serializers.Serializer):
    status = serializers.ChoiceField(
        choices=[
            LeaveRequest.Status.APPROVED,
            LeaveRequest.Status.REJECTED,
            LeaveRequest.Status.CANCELLED,
        ]
    )
    review_remarks = serializers.CharField(required=False, allow_blank=True, max_length=255, default='')


class AttendanceNotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = AttendanceNotification
        fields = ['id', 'leave_request', 'title', 'message', 'is_read', 'created_at']
        read_only_fields = fields


class SubjectSerializer(serializers.ModelSerializer):
    teacher_id = serializers.CharField(source='teacher.username', read_only=True, default=None)

    class Meta:
        model = Subject
        fields = ['id', 'name', 'code', 'class_grade', 'section', 'teacher_id', 'is_active']
        read_only_fields = ['id', 'teacher_id']


class BulkSubjectAttendanceSerializer(serializers.Serializer):
    subject_id = serializers.IntegerField()
    date = serializers.DateField(default=timezone.localdate)
    records = AttendanceItemSerializer(many=True, allow_empty=False)