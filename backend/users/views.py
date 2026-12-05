import calendar
import datetime
import io
import math
import os
import random
import re
import zipfile

from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Count, Q
from django.http import FileResponse, HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from firebase_admin import auth as firebase_auth
from rest_framework import permissions, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView

from .export_utils import (
    export_student_attendance_report_pdf,
    export_to_csv,
    export_to_excel,
    export_to_pdf,
)
from .models import (
    Attendance,
    AttendanceNotification,
    AttendancePolicy,
    LeaveRequest,
    Notice,
    OTPStore,
    SchoolHoliday,
    StudentProfile,
    StudentTemporaryPassword,
    Subject,
    SubjectAttendance,
    TeacherProfile,
    User,
)
from .permissions import IsSchoolAdmin, IsTeacherOrSchoolAdmin
from .serializers import (
    AdminCreateStudentSerializer,
    AdminStudentListSerializer,
    AdminTeacherSerializer,
    AttendancePolicySerializer,
    AttendanceNotificationSerializer,
    BulkMarkAttendanceSerializer,
    BulkSubjectAttendanceSerializer,
    CustomLoginSerializer,
    FirebaseLoginSerializer,
    FirstLoginPasswordChangeSerializer,
    LeaveRequestCreateSerializer,
    LeaveRequestSerializer,
    LeaveReviewSerializer,
    NoticeSerializer,
    SchoolHolidaySerializer,
    SendOTPSerializer,
    StudentAttendanceRecordSerializer,
    SubjectSerializer,
    UserProfileSerializer,
    VerifyOTPAndResetPasswordSerializer,
    generate_temp_password,
)
from .signals import find_file_for_class, list_school_bulk_files
from .utils import (
    calculate_individual_streak,
    evaluate_attendance_threshold,
    get_school_attendance_policy,
)


class CustomLoginView(TokenObtainPairView):
    serializer_class = CustomLoginSerializer


class FirstLoginPasswordChangeView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = FirstLoginPasswordChangeSerializer(data=request.data)
        if serializer.is_valid():
            user = request.user
            user.set_password(serializer.validated_data['new_password'])
            user.requires_password_change = False
            user.save()
            StudentTemporaryPassword.objects.filter(user=user).delete()
            return Response(
                {"detail": "Password updated successfully. You can now access your dashboard."},
                status=status.HTTP_200_OK,
            )
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class SendOTPView(APIView):
    """Generates 4-digit OTP for Forgot Password"""

    @extend_schema(request=SendOTPSerializer)
    def post(self, request):
        serializer = SendOTPSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        identifier = serializer.validated_data['identifier']
        user = User.objects.filter(username=identifier).first() or User.objects.filter(phone_number=identifier).first()

        if not user or not user.phone_number:
            return Response({"detail": "User or registered phone number not found."}, status=status.HTTP_404_NOT_FOUND)

        otp_code = str(random.randint(1000, 9999))

        OTPStore.objects.filter(phone_number=user.phone_number).delete()
        OTPStore.objects.create(phone_number=user.phone_number, otp=otp_code)

        print(f"\n==========================================")
        print(f" [SMS MOCK] Sending OTP {otp_code} to {user.phone_number}")
        print(f"==========================================\n")

        return Response(
            {"detail": "OTP sent successfully via SMS.", "phone_number": user.phone_number},
            status=status.HTTP_200_OK,
        )


class VerifyOTPAndResetPasswordView(APIView):
    """Verifies OTP and updates user password"""

    @extend_schema(request=VerifyOTPAndResetPasswordSerializer)
    def post(self, request):
        serializer = VerifyOTPAndResetPasswordSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        phone_number = serializer.validated_data['phone_number']
        otp = serializer.validated_data['otp']
        new_password = serializer.validated_data['new_password']

        otp_obj = OTPStore.objects.filter(phone_number=phone_number, otp=otp).first()

        if not otp_obj:
            return Response({"detail": "Invalid or expired OTP."}, status=status.HTTP_400_BAD_REQUEST)

        user = User.objects.filter(phone_number=phone_number).first()
        if not user:
            return Response({"detail": "User not found."}, status=status.HTTP_404_NOT_FOUND)

        user.set_password(new_password)
        user.requires_password_change = False
        user.save()

        otp_obj.delete()

        return Response({"detail": "Password reset successfully. You can now log in."}, status=status.HTTP_200_OK)


class UserProfileView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        summary="Fetch logged-in user profile",
        responses={200: UserProfileSerializer},
    )
    def get(self, request):
        user = request.user
        sp = getattr(user, 'student_profile', None)

        if sp:
            full_name = f"{sp.first_name} {sp.last_name}".strip()
            class_display = f"{sp.class_grade} - {sp.section}" if (sp.class_grade and sp.section) else (sp.class_grade or "")
            dob_display = sp.dob.strftime("%d %b %Y") if sp.dob else ""
            father_name = sp.father_name or ""
            mobile = sp.registered_phone or user.phone_number or ""
        else:
            full_name = f"{user.first_name} {user.last_name}".strip()
            class_display = ""
            dob_display = ""
            father_name = ""
            mobile = user.phone_number or ""

        return Response(
            {
                "username": user.username,
                "role": user.role,
                "school_id": user.school_id,
                "studentName": full_name,
                "class": class_display,
                "dateOfBirth": dob_display,
                "fatherName": father_name,
                "mobileNumber": mobile,
            },
            status=status.HTTP_200_OK,
        )


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        try:
            refresh_token = request.data.get("refresh")
            token = RefreshToken(refresh_token)
            token.blacklist()
            return Response({"detail": "Successfully logged out."}, status=status.HTTP_200_OK)
        except Exception:
            return Response({"detail": "Invalid token or already blacklisted."}, status=status.HTTP_400_BAD_REQUEST)


class FirebaseLoginView(APIView):
    permission_classes = [permissions.AllowAny]

    @extend_schema(
        summary="Login using Firebase Phone Auth ID Token",
        request=FirebaseLoginSerializer,
        responses={200: "JWT Access & Refresh Tokens"},
    )
    def post(self, request):
        serializer = FirebaseLoginSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        id_token = serializer.validated_data['id_token']

        try:
            decoded_token = firebase_auth.verify_id_token(id_token)
            firebase_phone = decoded_token.get('phone_number')

            if not firebase_phone:
                return Response({"error": "No phone number found in token."}, status=status.HTTP_400_BAD_REQUEST)

            phone_clean = firebase_phone[-10:]
            user = get_user_model().objects.filter(phone_number__endswith=phone_clean).first()

            if not user:
                user = get_user_model().objects.filter(
                    student_profile__registered_phone__endswith=phone_clean
                ).first()

            if not user:
                return Response(
                    {"error": "User with this phone number not found in our ERP."},
                    status=status.HTTP_404_NOT_FOUND,
                )

            refresh = RefreshToken.for_user(user)

            return Response(
                {
                    'refresh': str(refresh),
                    'access': str(refresh.access_token),
                    'role': getattr(user, 'role', 'student'),
                    'username': user.username,
                },
                status=status.HTTP_200_OK,
            )

        except firebase_auth.InvalidIdTokenError:
            return Response({"error": "Invalid or expired Firebase token."}, status=status.HTTP_401_UNAUTHORIZED)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class AdminStudentListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsSchoolAdmin]

    @extend_schema(
        summary="List & search students in Admin's school",
        responses={200: AdminStudentListSerializer(many=True)},
    )
    def get(self, request):
        school_id = request.user.school_id
        qs = StudentProfile.objects.select_related('user').filter(user__school_id=school_id)

        class_grade = request.query_params.get('class_grade')
        section = request.query_params.get('section')
        search = request.query_params.get('search')

        if class_grade:
            qs = qs.filter(class_grade=class_grade)
        if section:
            qs = qs.filter(section=section)
        if search:
            qs = qs.filter(
                Q(user__username__icontains=search)
                | Q(first_name__icontains=search)
                | Q(last_name__icontains=search)
                | Q(admission_number__icontains=search)
            )

        serializer = AdminStudentListSerializer(qs.order_by('class_grade', 'roll_number'), many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @extend_schema(
        summary="Create a new student with auto-generated 10-digit ID",
        request=AdminCreateStudentSerializer,
        responses={201: AdminCreateStudentSerializer},
    )
    def post(self, request):
        serializer = AdminCreateStudentSerializer(data=request.data, context={'request': request})
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class AdminStudentDetailView(APIView):
    """Edit, activate/deactivate, or permanently delete a student account"""

    permission_classes = [IsAuthenticated, IsSchoolAdmin]

    @extend_schema(request=AdminStudentListSerializer, responses={200: AdminStudentListSerializer})
    def patch(self, request, username):
        student_user = get_object_or_404(
            User, username=username, school_id=request.user.school_id, role=User.Role.STUDENT
        )
        if 'is_active' in request.data:
            student_user.is_active = bool(request.data['is_active'])
            student_user.save(update_fields=['is_active'])

        profile = student_user.student_profile
        serializer = AdminStudentListSerializer(profile, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            user_fields = []
            if 'first_name' in request.data:
                student_user.first_name = profile.first_name
                user_fields.append('first_name')
            if 'last_name' in request.data:
                student_user.last_name = profile.last_name
                user_fields.append('last_name')
            if user_fields:
                student_user.save(update_fields=user_fields)
            return Response(serializer.data, status=status.HTTP_200_OK)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    @extend_schema(responses={200: {"type": "object"}})
    def delete(self, request, username):
        student_user = get_object_or_404(
            User,
            username=username,
            school_id=request.user.school_id,
            role=User.Role.STUDENT,
        )
        display_name = (
            f"{student_user.first_name} {student_user.last_name}".strip()
            or student_user.username
        )
        student_user.delete()
        return Response(
            {
                "detail": f"Deleted student account {display_name}.",
                "deleted_username": username,
            },
            status=status.HTTP_200_OK,
        )


class AdminTeacherListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsSchoolAdmin]

    @extend_schema(summary="List all teachers in Admin's school", responses={200: AdminTeacherSerializer(many=True)})
    def get(self, request):
        qs = TeacherProfile.objects.select_related('user').filter(user__school_id=request.user.school_id)
        serializer = AdminTeacherSerializer(qs.order_by('first_name'), many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @extend_schema(
        summary="Onboard a new teacher with auto 10-digit ID",
        request=AdminTeacherSerializer,
        responses={201: AdminTeacherSerializer},
    )
    def post(self, request):
        serializer = AdminTeacherSerializer(data=request.data, context={'request': request})
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


def _normalize_class(val):
    if not val:
        return ''
    s = str(val).strip().lower()
    s = re.sub(r'^class\s+', '', s)
    s = re.sub(r'^(\d+)(st|nd|rd|th)$', r'\1', s)
    return s.strip()


class NoticeListCreateView(APIView):
    """GET: Students/Teachers/Admins view school notices | POST: Admin & Teacher create notice"""

    permission_classes = [IsAuthenticated]
    parser_classes = (JSONParser, MultiPartParser, FormParser)

    @extend_schema(summary="Fetch notices for logged-in user's school & role", responses={200: NoticeSerializer(many=True)})
    def get(self, request):
        user = request.user
        qs = Notice.objects.select_related('created_by').filter(school_id=user.school_id)

        if user.role in [User.Role.SCHOOL_ADMIN, User.Role.SUPER_ADMIN]:
            notices = qs
        else:
            student_class = ''
            if user.role == User.Role.STUDENT:
                sp = getattr(user, 'student_profile', None)
                student_class = _normalize_class(sp.class_grade) if sp else ''

            notices = []
            for notice in qs:
                roles = notice.target_roles or []
                classes = [_normalize_class(c) for c in (notice.target_classes or []) if c]

                if user.role == User.Role.TEACHER:
                    if 'ALL' in roles or 'TEACHER' in roles:
                        notices.append(notice)

                elif user.role == User.Role.STUDENT:
                    if 'ALL' in roles or 'STUDENT' in roles:
                        if not classes or (student_class and student_class in classes):
                            notices.append(notice)

        serializer = NoticeSerializer(notices, many=True, context={'request': request})
        return Response(serializer.data, status=status.HTTP_200_OK)

    @extend_schema(
        summary="Publish a new notice (Admin & Teacher)",
        request=NoticeSerializer,
        responses={201: NoticeSerializer},
    )
    def post(self, request):
        allowed_roles = [User.Role.SCHOOL_ADMIN, User.Role.SUPER_ADMIN, User.Role.TEACHER]
        if request.user.role not in allowed_roles:
            return Response(
                {"detail": "Only School Admins and Teachers can publish notices."},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = NoticeSerializer(data=request.data, context={'request': request})
        if serializer.is_valid():
            serializer.save(school_id=request.user.school_id, created_by=request.user)
            return Response(
                NoticeSerializer(serializer.instance, context={'request': request}).data,
                status=status.HTTP_201_CREATED,
            )
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class NoticeDetailView(APIView):
    """Retrieve, update (PUT/PATCH), or delete (DELETE) a notice."""

    permission_classes = [IsAuthenticated]
    parser_classes = (JSONParser, MultiPartParser, FormParser)

    def _get_notice_or_error(self, request, pk):
        user = request.user
        allowed_roles = [User.Role.SCHOOL_ADMIN, User.Role.SUPER_ADMIN, User.Role.TEACHER]

        if user.role not in allowed_roles:
            return None, Response(
                {"detail": "Only School Admins and Teachers can edit or delete notices."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if user.role == User.Role.SUPER_ADMIN and not user.school_id:
            notice = get_object_or_404(Notice, pk=pk)
        else:
            notice = get_object_or_404(Notice, pk=pk, school_id=user.school_id)

        if user.role == User.Role.TEACHER and notice.created_by_id != user.id:
            return None, Response(
                {"detail": "You can only edit or delete notices you created."},
                status=status.HTTP_403_FORBIDDEN,
            )

        return notice, None

    @extend_schema(summary="Get notice details", responses={200: NoticeSerializer})
    def get(self, request, pk):
        notice, error_response = self._get_notice_or_error(request, pk)
        if error_response:
            return error_response
        return Response(NoticeSerializer(notice, context={'request': request}).data, status=status.HTTP_200_OK)

    @extend_schema(
        summary="Update a notice (Admin & Teacher)",
        request=NoticeSerializer,
        responses={200: NoticeSerializer},
    )
    def put(self, request, pk):
        notice, error_response = self._get_notice_or_error(request, pk)
        if error_response:
            return error_response

        serializer = NoticeSerializer(notice, data=request.data, partial=True, context={'request': request})
        if serializer.is_valid():
            serializer.save()
            return Response(
                NoticeSerializer(serializer.instance, context={'request': request}).data,
                status=status.HTTP_200_OK,
            )
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    @extend_schema(
        summary="Partially update a notice (Admin & Teacher)",
        request=NoticeSerializer,
        responses={200: NoticeSerializer},
    )
    def patch(self, request, pk):
        return self.put(request, pk)

    @extend_schema(summary="Delete a notice (Admin & Teacher)")
    def delete(self, request, pk):
        notice, error_response = self._get_notice_or_error(request, pk)
        if error_response:
            return error_response

        attachment = notice.attachment
        notice.delete()
        if attachment:
            attachment.delete(save=False)
        return Response(
            {"detail": "Notice deleted successfully."},
            status=status.HTTP_200_OK,
        )


class ClassAttendanceView(APIView):
    """
    GET: Fetch class roll-call sheet with existing attendance status for a date
    POST: Mark or update bulk attendance for a class
    """

    permission_classes = [IsAuthenticated, IsTeacherOrSchoolAdmin]

    @extend_schema(summary="Get class student list with attendance status for a given date")
    def get(self, request):
        school_id = request.user.school_id
        class_grade = request.query_params.get('class_grade')
        section = request.query_params.get('section', '')
        date_str = request.query_params.get('date')

        if not class_grade:
            return Response({"detail": "class_grade query parameter is required."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            target_date = datetime.date.fromisoformat(date_str) if date_str else timezone.localdate()
        except ValueError:
            return Response({"detail": "Invalid date format. Use YYYY-MM-DD."}, status=status.HTTP_400_BAD_REQUEST)

        teacher_scope = _teacher_attendance_scope(request.user)
        if teacher_scope is not None and (
            class_grade != teacher_scope[0]
            or (section and teacher_scope[1] and section != teacher_scope[1])
        ):
            return Response({"detail": "You are not assigned to this class."}, status=status.HTTP_403_FORBIDDEN)
        if teacher_scope is not None and teacher_scope[1]:
            section = teacher_scope[1]

        students_qs = StudentProfile.objects.select_related('user').filter(
            user__school_id=school_id,
            user__is_active=True,
            class_grade=class_grade,
        )
        if section:
            students_qs = students_qs.filter(section=section)

        students_qs = students_qs.order_by('roll_number', 'first_name')

        existing_records = {
            att.student_id: att
            for att in Attendance.objects.filter(
                school_id=school_id,
                date=target_date,
                student__in=[s.user_id for s in students_qs],
            )
        }

        roll_call = []
        for sp in students_qs:
            att = existing_records.get(sp.user_id)
            roll_call.append(
                {
                    "student_id": sp.user.username,
                    "roll_number": sp.roll_number,
                    "name": f"{sp.first_name} {sp.last_name}".strip(),
                    "class_grade": sp.class_grade,
                    "section": sp.section,
                    "status": att.status if att else "UNMARKED",
                    "remarks": att.remarks if att else "",
                }
            )

        return Response(
            {
                "date": str(target_date),
                "class_grade": class_grade,
                "section": section,
                "total_students": len(roll_call),
                "students": roll_call,
            },
            status=status.HTTP_200_OK,
        )

    @extend_schema(
        summary="Mark or update attendance in bulk for a date",
        request=BulkMarkAttendanceSerializer,
    )
    def post(self, request):
        serializer = BulkMarkAttendanceSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        school_id = request.user.school_id
        target_date = serializer.validated_data['date']
        records = serializer.validated_data['records']

        student_usernames = [item['student_id'] for item in records]
        teacher_scope = _teacher_attendance_scope(request.user)
        student_filters = {
            'username__in': student_usernames,
            'school_id': school_id,
            'role': User.Role.STUDENT,
        }
        if teacher_scope is not None:
            student_filters['student_profile__class_grade'] = teacher_scope[0]
            if teacher_scope[1] is not None:
                student_filters['student_profile__section'] = teacher_scope[1]
        valid_students = {
            u.username: u
            for u in User.objects.filter(**student_filters)
        }

        invalid_ids = [sid for sid in student_usernames if sid not in valid_students]
        if invalid_ids:
            return Response(
                {"detail": "One or more students are outside your school or assigned class."},
                status=status.HTTP_403_FORBIDDEN if teacher_scope is not None else status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            for item in records:
                Attendance.objects.update_or_create(
                    student=valid_students[item['student_id']],
                    date=target_date,
                    defaults={
                        'school_id': school_id,
                        'status': item['status'],
                        'remarks': item.get('remarks', ''),
                        'marked_by': request.user,
                    },
                )

        return Response(
            {
                "detail": f"Attendance saved for {len(records)} students.",
                "date": str(target_date),
            },
            status=status.HTTP_200_OK,
        )


def _teacher_attendance_scope(user):
    if user.role != User.Role.TEACHER:
        return None
    profile = TeacherProfile.objects.filter(user=user).only('class_teacher_of').first()
    assignment = (profile.class_teacher_of if profile else '').strip()
    if not assignment:
        return ('', None)
    if '-' in assignment:
        class_grade, section = assignment.rsplit('-', 1)
        return (class_grade.strip(), section.strip())
    return (assignment, None)


class AttendanceReportsView(APIView):
    permission_classes = [IsAuthenticated, IsTeacherOrSchoolAdmin]

    @extend_schema(summary="Get date-filtered attendance reports")
    def get(self, request):
        school_id = request.user.school_id
        if school_id is None:
            return Response(
                {"detail": "Your account is not associated with a school."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        today = timezone.localdate()
        start_date_value = request.query_params.get('start_date') or today.replace(day=1).isoformat()
        end_date_value = request.query_params.get('end_date') or today.isoformat()
        if (
            not re.fullmatch(r'\d{4}-\d{2}-\d{2}', start_date_value)
            or not re.fullmatch(r'\d{4}-\d{2}-\d{2}', end_date_value)
        ):
            return Response({"detail": "Dates must use YYYY-MM-DD format."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            start_date = datetime.date.fromisoformat(start_date_value)
            end_date = datetime.date.fromisoformat(end_date_value)
        except ValueError:
            return Response({"detail": "Dates must use YYYY-MM-DD format."}, status=status.HTTP_400_BAD_REQUEST)
        if start_date > end_date:
            return Response({"detail": "Start date must not be after end date."}, status=status.HTTP_400_BAD_REQUEST)

        report_type = request.query_params.get('report_type', 'summary')
        if report_type not in {'student', 'class', 'summary'}:
            return Response({"detail": "report_type must be student, class, or summary."}, status=status.HTTP_400_BAD_REQUEST)

        operator = request.query_params.get('comparison', '').strip()
        threshold = None
        if operator:
            if operator not in {'lt', 'gt'}:
                return Response({"detail": "comparison must be lt or gt."}, status=status.HTTP_400_BAD_REQUEST)
            try:
                threshold = float(request.query_params.get('percentage', ''))
            except (TypeError, ValueError):
                return Response({"detail": "percentage must be a number from 0 to 100."}, status=status.HTTP_400_BAD_REQUEST)
            if not math.isfinite(threshold) or not 0 <= threshold <= 100:
                return Response({"detail": "percentage must be a number from 0 to 100."}, status=status.HTTP_400_BAD_REQUEST)
        elif request.query_params.get('percentage'):
            return Response({"detail": "Choose a comparison before entering a percentage."}, status=status.HTTP_400_BAD_REQUEST)

        teacher_scope = _teacher_attendance_scope(request.user)
        profiles = StudentProfile.objects.filter(
            user__school_id=school_id,
            user__role=User.Role.STUDENT,
            user__is_active=True,
        )
        if teacher_scope is not None:
            profiles = profiles.filter(class_grade=teacher_scope[0])
            if teacher_scope[1] is not None:
                profiles = profiles.filter(section=teacher_scope[1])

        class_options = {}
        for class_grade, section in profiles.values_list('class_grade', 'section').distinct().order_by('class_grade', 'section'):
            if not class_grade:
                continue
            class_options.setdefault(class_grade, set())
            if section:
                class_options[class_grade].add(section)

        selected_student_id = request.query_params.get('student_id', '').strip()
        class_grade = request.query_params.get('class_grade', '').strip()
        section = request.query_params.get('section', '').strip()
        if class_grade and class_grade not in class_options:
            return Response({"detail": "The selected class is not available to your account."}, status=status.HTTP_400_BAD_REQUEST)
        if section and (not class_grade or section not in class_options.get(class_grade, set())):
            return Response({"detail": "The selected section is not available for this class."}, status=status.HTTP_400_BAD_REQUEST)
        if class_grade:
            profiles = profiles.filter(class_grade=class_grade)
        if section:
            profiles = profiles.filter(section=section)
        if selected_student_id:
            profiles = profiles.filter(user__username=selected_student_id)

        search = request.query_params.get('search', '').strip()
        if search:
            profiles = profiles.filter(
                Q(user__username__icontains=search)
                | Q(first_name__icontains=search)
                | Q(last_name__icontains=search)
            )

        profile_rows = list(profiles.select_related('user').order_by('class_grade', 'section', 'roll_number', 'first_name'))
        profile_by_id = {profile.user_id: profile for profile in profile_rows}
        attendance_by_student = {user_id: [] for user_id in profile_by_id}
        records = Attendance.objects.filter(
            school_id=school_id,
            student_id__in=profile_by_id,
            date__gte=start_date,
            date__lte=end_date,
        ).order_by('date', 'student__username')
        for record in records:
            attendance_by_student[record.student_id].append(record)

        students = []
        for profile in profile_rows:
            student_records = attendance_by_student[profile.user_id]
            present = sum(record.status in (Attendance.Status.PRESENT, Attendance.Status.LATE) for record in student_records)
            half_day = sum(record.status == Attendance.Status.HALF_DAY for record in student_records)
            absent = sum(record.status == Attendance.Status.ABSENT for record in student_records)
            medical = sum(record.status == Attendance.Status.MEDICAL for record in student_records)
            total_days = len(student_records)
            exact_percentage = ((present + half_day * 0.5) / total_days) * 100 if total_days else None
            percentage = round(exact_percentage, 1) if exact_percentage is not None else None
            if threshold is not None and (
                exact_percentage is None
                or (operator == 'lt' and exact_percentage >= threshold)
                or (operator == 'gt' and exact_percentage <= threshold)
            ):
                continue
            students.append({
                'student_id': profile.user.username,
                'name': f'{profile.first_name} {profile.last_name}'.strip() or profile.user.username,
                'roll_number': profile.roll_number,
                'class_grade': profile.class_grade,
                'section': profile.section,
                'total_days': total_days,
                'present_days': present,
                'half_day_days': half_day,
                'absent_days': absent,
                'medical_days': medical,
                'attendance_percentage': percentage,
            })

        class_totals = {}
        for student in students:
            key = (student['class_grade'], student['section'])
            group = class_totals.setdefault(key, {
                'class_grade': key[0],
                'section': key[1],
                'total_students': 0,
                'total_days': 0,
                'present': 0,
                'half_day': 0,
                'absent': 0,
                'medical': 0,
            })
            group['total_students'] += 1
            group['total_days'] += student['total_days']
            group['present'] += student['present_days']
            group['half_day'] += student['half_day_days']
            group['absent'] += student['absent_days']
            group['medical'] += student['medical_days']
        class_wise = list(class_totals.values())
        for group in class_wise:
            group['attendance_percentage'] = (
                round(((group['present'] + group['half_day'] * 0.5) / group['total_days']) * 100, 1)
                if group['total_days'] else None
            )

        total_days = sum(student['total_days'] for student in students)
        total_present = sum(student['present_days'] for student in students)
        total_half_day = sum(student['half_day_days'] for student in students)
        selected_student = next(
            (student for student in students if student['student_id'] == selected_student_id),
            None,
        )
        if selected_student_id and selected_student is None:
            return Response({"detail": "The selected student is not available in this report."}, status=status.HTTP_400_BAD_REQUEST)
        student_records = []
        if selected_student:
            student_profile = next(profile for profile in profile_rows if profile.user.username == selected_student_id)
            student_records = [
                {'date': record.date.isoformat(), 'status': record.status, 'remarks': record.remarks}
                for record in reversed(attendance_by_student[student_profile.user_id])
            ]
        subject_records = []
        if selected_student:
            subject_records = [
                {
                    'date': record.date.isoformat(),
                    'subject': record.subject.name,
                    'status': record.status,
                    'remarks': record.remarks,
                }
                for record in SubjectAttendance.objects.select_related('subject')
                .filter(
                    school_id=school_id,
                    student__username=selected_student_id,
                    date__gte=start_date,
                    date__lte=end_date,
                )
                .order_by('-date', 'subject__name')
            ]

        return Response({
            'report_type': report_type,
            'filters': {
                'start_date': start_date.isoformat(),
                'end_date': end_date.isoformat(),
                'class_grade': class_grade,
                'section': section,
            },
            'class_options': [
                {'class_grade': grade, 'sections': sorted(sections)}
                for grade, sections in sorted(class_options.items())
            ],
            'summary': {
                'total_students': len(students),
                'total_days': total_days,
                'present': total_present,
                'half_day': total_half_day,
                'absent': sum(student['absent_days'] for student in students),
                'medical': sum(student['medical_days'] for student in students),
                'attendance_percentage': round(((total_present + total_half_day * 0.5) / total_days) * 100, 1)
                if total_days else None,
            },
            'students': students,
            'class_wise': class_wise,
            'selected_student': selected_student,
            'student_records': student_records,
            'subject_records': subject_records,
        }, status=status.HTTP_200_OK)


class StudentAttendanceSummaryView(APIView):
    """Fetch attendance percentage and daily history for a student"""

    permission_classes = [IsAuthenticated]

    @extend_schema(summary="Get student attendance summary & history")
    def get(self, request):
        user = request.user

        if user.role in [User.Role.TEACHER, User.Role.SCHOOL_ADMIN, User.Role.SUPER_ADMIN]:
            student_id = request.query_params.get('student_id')
            if not student_id:
                return Response({"detail": "student_id query param is required."}, status=status.HTTP_400_BAD_REQUEST)
            target_query = User.objects.filter(
                username=student_id,
                school_id=user.school_id,
                role=User.Role.STUDENT,
            )
            teacher_scope = _teacher_attendance_scope(user)
            if teacher_scope is not None:
                target_query = target_query.filter(student_profile__class_grade=teacher_scope[0])
                if teacher_scope[1] is not None:
                    target_query = target_query.filter(student_profile__section=teacher_scope[1])
            target_user = get_object_or_404(target_query)
        else:
            target_user = user

        qs = Attendance.objects.select_related('marked_by').filter(student=target_user)

        month = request.query_params.get('month')
        year = request.query_params.get('year')
        if (month and not year) or (year and not month):
            return Response(
                {"detail": "Both month and year query parameters must be provided together."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if month and year:
            try:
                month_int = int(month)
                year_int = int(year)
                if not (1 <= month_int <= 12) or not (1900 <= year_int <= 2100):
                    raise ValueError
            except ValueError:
                return Response(
                    {"detail": "Invalid month or year. Month must be 1-12 and year must be a valid 4-digit year."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            qs = qs.filter(date__month=month_int, date__year=year_int)

        total_days = qs.count()
        present_days = qs.filter(status=Attendance.Status.PRESENT).count()
        late_days = qs.filter(status=Attendance.Status.LATE).count()
        absent_days = qs.filter(status=Attendance.Status.ABSENT).count()
        medical_days = qs.filter(status=Attendance.Status.MEDICAL).count()
        half_day_days = qs.filter(status=Attendance.Status.HALF_DAY).count()
        subject_records_qs = SubjectAttendance.objects.select_related('subject').filter(
            student=target_user
        )
        if month and year:
            subject_records_qs = subject_records_qs.filter(date__month=int(month), date__year=int(year))

        effective_present = present_days + late_days + half_day_days * 0.5
        percentage = round((effective_present / total_days) * 100, 1) if total_days > 0 else 0.0

        serializer = StudentAttendanceRecordSerializer(qs[:60], many=True)
        return Response(
            {
                "student_id": target_user.username,
                "total_days": total_days,
                "present_days": present_days,
                "late_days": late_days,
                "absent_days": absent_days,
                "medical_days": medical_days,
                "half_day_days": half_day_days,
                "attendance_percentage": percentage,
                "records": serializer.data,
                "subject_records": [
                    {
                        "date": record.date.isoformat(),
                        "subject": record.subject.name,
                        "status": record.status,
                        "remarks": record.remarks,
                    }
                    for record in subject_records_qs.order_by('-date', 'subject__name')
                ],
            },
            status=status.HTTP_200_OK,
        )


class AdminDashboardStatsView(APIView):
    permission_classes = [IsAuthenticated, IsSchoolAdmin]

    @extend_schema(summary="Get Admin Dashboard summary counts including today's attendance")
    def get(self, request):
        school_id = request.user.school_id
        today = timezone.localdate()

        students_qs = StudentProfile.objects.filter(user__school_id=school_id, user__is_active=True)
        teachers_qs = User.objects.filter(school_id=school_id, role='TEACHER', is_active=True)

        class_breakdown = (
            StudentProfile.objects.filter(user__school_id=school_id, user__is_active=True)
            .values('class_grade', 'section')
            .annotate(count=Count('id'))
            .order_by('class_grade', 'section')
        )

        today_att_qs = Attendance.objects.filter(school_id=school_id, date=today)
        marked_today = today_att_qs.count()
        present_today = today_att_qs.filter(
            status__in=[Attendance.Status.PRESENT, Attendance.Status.LATE]
        ).count()
        absent_today = today_att_qs.filter(status=Attendance.Status.ABSENT).count()
        today_percentage = round((present_today / marked_today) * 100, 1) if marked_today > 0 else 0.0

        return Response(
            {
                "school_id": school_id,
                "total_students": students_qs.count(),
                "total_teachers": teachers_qs.count(),
                "class_breakdown": list(class_breakdown),
                "today_attendance": {
                    "date": str(today),
                    "total_marked": marked_today,
                    "present": present_today,
                    "absent": absent_today,
                    "percentage": today_percentage,
                },
            },
            status=status.HTTP_200_OK,
        )


def _get_contact(user, profile=None):
    for obj in (profile, user):
        if not obj:
            continue
        for field in ('registered_phone', 'phone_number', 'phone'):
            val = getattr(obj, field, None)
            if val:
                return val
    return ''


class AdminDatabaseExportView(APIView):
    """
    Export school database records (students, teachers, attendance)
    in csv, xlsx (Excel), or pdf format.
    """

    permission_classes = [IsAuthenticated, IsSchoolAdmin]

    @extend_schema(
        summary="Export school database records in CSV, Excel (.xlsx), or PDF",
        responses={200: bytes},
    )
    def get(self, request, entity, file_format):
        entity = entity.lower().strip()
        file_format = file_format.lower().strip()
        school_id = request.user.school_id
        today_str = timezone.localdate().isoformat()

        if file_format not in ('csv', 'xlsx', 'pdf'):
            return Response(
                {"detail": "Invalid format. Use 'csv', 'xlsx', or 'pdf'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if entity == 'students':
            class_grade = request.query_params.get('class_grade')
            section = request.query_params.get('section')
            requested_filename = request.query_params.get('filename')

            if file_format in ('xlsx', 'csv') and not section:
                synced_files = list_school_bulk_files(school_id)
                if synced_files:
                    target_file = None

                    if requested_filename:
                        safe_name = os.path.basename(requested_filename)
                        for f in synced_files:
                            if os.path.basename(f) == safe_name:
                                target_file = f
                                break
                    elif class_grade:
                        target_file, _ = find_file_for_class(synced_files, class_grade)
                    elif len(synced_files) == 1:
                        target_file = synced_files[0]

                    if target_file and os.path.exists(target_file):
                        mime = (
                            'text/csv; charset=utf-8'
                            if target_file.endswith('.csv')
                            else 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                        )
                        with open(target_file, 'rb') as fp:
                            file_bytes = io.BytesIO(fp.read())
                        return FileResponse(
                            file_bytes,
                            as_attachment=True,
                            filename=os.path.basename(target_file),
                            content_type=mime,
                        )

                    if len(synced_files) > 1 and not class_grade:
                        zip_buffer = io.BytesIO()
                        with zipfile.ZipFile(zip_buffer, 'w', zipfile.ZIP_DEFLATED) as zf:
                            for f in synced_files:
                                zf.write(f, arcname=os.path.basename(f))
                        zip_buffer.seek(0)
                        response = HttpResponse(zip_buffer.getvalue(), content_type='application/zip')
                        response['Content-Disposition'] = (
                            f'attachment; filename="creasure_students_{school_id}_{today_str}.zip"'
                        )
                        return response

            qs = StudentProfile.objects.select_related('user').filter(
                user__school_id=school_id
            ).order_by('class_grade', 'section', 'roll_number', 'first_name')

            if class_grade:
                qs = qs.filter(class_grade=class_grade)
            if section:
                qs = qs.filter(section=section)

            headers = [
                'Student ID', 'Full Name', 'Class', 'Section',
                'Roll No', 'Guardian Name', 'Contact', 'Status',
            ]
            rows = [
                [
                    sp.user.username,
                    f"{sp.first_name} {sp.last_name}".strip(),
                    sp.class_grade,
                    sp.section,
                    sp.roll_number,
                    sp.father_name,
                    _get_contact(sp.user, sp),
                    'Active' if sp.user.is_active else 'Inactive',
                ]
                for sp in qs
            ]
            title = f"CreaSure School ({school_id}) - Student Directory"
            filename = f"creasure_students_{school_id}_{today_str}"

        elif entity == 'teachers':
            qs = TeacherProfile.objects.select_related('user').filter(
                user__school_id=school_id
            ).order_by('first_name')

            headers = [
                'Teacher ID', 'Employee ID', 'Full Name', 'Subject',
                'Qualification', 'Class Teacher Of', 'Contact', 'Joining Date', 'Status',
            ]
            rows = [
                [
                    tp.user.username,
                    tp.employee_id,
                    f"{tp.first_name} {tp.last_name}".strip(),
                    tp.subject,
                    tp.qualification,
                    tp.class_teacher_of,
                    _get_contact(tp.user, tp),
                    tp.joining_date.isoformat() if tp.joining_date else '',
                    'Active' if tp.user.is_active else 'Inactive',
                ]
                for tp in qs
            ]
            title = f"CreaSure School ({school_id}) - Faculty Directory"
            filename = f"creasure_teachers_{school_id}_{today_str}"

        elif entity == 'attendance':
            qs = Attendance.objects.select_related(
                'student', 'student__student_profile', 'marked_by'
            ).filter(school_id=school_id).order_by('-date', 'student__username')

            date_str = request.query_params.get('date')
            class_grade = request.query_params.get('class_grade')
            section = request.query_params.get('section')
            if date_str:
                qs = qs.filter(date=date_str)
            if class_grade:
                qs = qs.filter(student__student_profile__class_grade=class_grade)
            if section:
                qs = qs.filter(student__student_profile__section=section)

            headers = [
                'Date', 'Student ID', 'Student Name', 'Class',
                'Section', 'Status', 'Remarks', 'Marked By',
            ]
            rows = []
            for att in qs:
                sp = getattr(att.student, 'student_profile', None)
                student_name = (
                    f"{sp.first_name} {sp.last_name}".strip()
                    if sp else att.student.username
                )
                rows.append(
                    [
                        str(att.date),
                        att.student.username,
                        student_name,
                        sp.class_grade if sp else '',
                        sp.section if sp else '',
                        att.status,
                        att.remarks,
                        att.marked_by.username if att.marked_by else '',
                    ]
                )
            title = f"CreaSure School ({school_id}) - Attendance Report"
            filename = f"creasure_attendance_{school_id}_{today_str}"

        else:
            return Response(
                {"detail": "Invalid entity. Use 'students', 'teachers', or 'attendance'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if file_format == 'csv':
            return export_to_csv(filename, headers, rows)
        if file_format == 'xlsx':
            return export_to_excel(filename, entity.capitalize(), headers, rows)
        return export_to_pdf(
            filename,
            title,
            f"Generated on {today_str} | Total Records: {len(rows)}",
            headers,
            rows,
        )


class AdminSyncedBulkFilesView(APIView):
    """List or download live-synced original Excel/CSV files for the school."""

    permission_classes = [IsAuthenticated, IsSchoolAdmin]

    @extend_schema(
        summary="List or download live-synced student Excel/CSV workbooks",
        parameters=[
            OpenApiParameter(
                name="download",
                type=str,
                location=OpenApiParameter.QUERY,
                required=False,
                description="Exact filename (e.g. Class_1_to_5.xlsx) to download directly",
            ),
        ],
        responses={200: dict},
    )
    def get(self, request):
        school_id = request.user.school_id
        download_name = request.query_params.get('download')
        files = list_school_bulk_files(school_id)

        if download_name:
            safe_name = os.path.basename(download_name)
            for f in files:
                if os.path.basename(f) == safe_name:
                    mime = (
                        'text/csv; charset=utf-8'
                        if f.endswith('.csv')
                        else 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                    )
                    with open(f, 'rb') as fp:
                        file_bytes = io.BytesIO(fp.read())
                    return FileResponse(
                        file_bytes,
                        as_attachment=True,
                        filename=safe_name,
                        content_type=mime,
                    )
            return Response({"detail": "File not found."}, status=status.HTTP_404_NOT_FOUND)

        file_list = [
            {
                "filename": os.path.basename(f),
                "size_kb": round(os.path.getsize(f) / 1024, 1),
                "last_updated": datetime.datetime.fromtimestamp(os.path.getmtime(f)).isoformat(),
            }
            for f in files
        ]
        return Response({"school_id": school_id, "files": file_list}, status=status.HTTP_200_OK)


class AdminAttendanceOverviewView(APIView):
    """
    1. School-wide daily Present/Absent/Medical totals.
    2. Class-wise marking status (MARKED vs PENDING).
    3. Low-attendance defaulters list (below threshold %).
    """

    permission_classes = [IsAuthenticated, IsTeacherOrSchoolAdmin]

    @extend_schema(
        summary="School-wide daily attendance status & defaulter list",
        parameters=[
            OpenApiParameter(name="date", type=str, required=False, description="YYYY-MM-DD (default today)"),
            OpenApiParameter(name="threshold", type=int, required=False, description="Min attendance % (default 75)"),
        ],
    )
    def get(self, request):
        date_str = (request.query_params.get("date") or "").strip()

        try:
            target_date = datetime.date.fromisoformat(date_str) if date_str else timezone.localdate()
        except ValueError:
            return Response({"detail": "Invalid date format. Use YYYY-MM-DD."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            threshold = int(request.query_params.get("threshold") or 75)
        except ValueError:
            return Response({"detail": "threshold must be an integer."}, status=status.HTTP_400_BAD_REQUEST)

        school_id = request.user.school_id

        class_groups = (
            StudentProfile.objects.filter(user__school_id=school_id, user__is_active=True)
            .values("class_grade", "section")
            .annotate(total_students=Count("id"))
            .order_by("class_grade", "section")
        )

        daily_stats = (
            Attendance.objects.filter(school_id=school_id, date=target_date)
            .values("student__student_profile__class_grade", "student__student_profile__section")
            .annotate(
                marked_count=Count("id"),
                present_count=Count("id", filter=Q(status__in=[Attendance.Status.PRESENT, Attendance.Status.LATE])),
                half_day_count=Count("id", filter=Q(status=Attendance.Status.HALF_DAY)),
                absent_count=Count("id", filter=Q(status=Attendance.Status.ABSENT)),
                medical_count=Count("id", filter=Q(status=Attendance.Status.MEDICAL)),
            )
        )
        stats_map = {
            (row["student__student_profile__class_grade"], row["student__student_profile__section"]): row
            for row in daily_stats
        }

        class_status = []
        total_present = total_absent = total_medical = total_half_day = total_active = 0
        total_marked = sum(row.get("marked_count", 0) for row in stats_map.values())

        for grp in class_groups:
            key = (grp["class_grade"], grp["section"])
            st = stats_map.get(key, {})
            marked = st.get("marked_count", 0)
            present = st.get("present_count", 0)
            absent = st.get("absent_count", 0)
            medical = st.get("medical_count", 0)
            half_day = st.get("half_day_count", 0)

            total_active += grp["total_students"]
            total_present += present
            total_absent += absent
            total_medical += medical
            total_half_day += half_day

            class_status.append({
                "class_grade": grp["class_grade"],
                "section": grp["section"],
                "total_students": grp["total_students"],
                "marked_count": marked,
                "present": present,
                "absent": absent,
                "medical": medical,
                "half_day": half_day,
                "is_marked": marked > 0,
            })

        student_totals = (
            Attendance.objects.filter(school_id=school_id, student__is_active=True)
            .values(
                "student__username",
                "student__student_profile__first_name",
                "student__student_profile__last_name",
                "student__student_profile__class_grade",
                "student__student_profile__section",
                "student__student_profile__registered_phone",
            )
            .annotate(
                total_days=Count("id"),
                present_days=Count("id", filter=Q(status__in=[Attendance.Status.PRESENT, Attendance.Status.LATE])),
                half_day_days=Count("id", filter=Q(status=Attendance.Status.HALF_DAY)),
            )
        )

        defaulters = []
        for s in student_totals:
            if s["total_days"] == 0:
                continue
            pct = round(((s["present_days"] + s["half_day_days"] * 0.5) / s["total_days"]) * 100, 1)
            if pct < threshold:
                defaulters.append({
                    "student_id": s["student__username"],
                    "name": f"{s['student__student_profile__first_name'] or ''} {s['student__student_profile__last_name'] or ''}".strip(),
                    "class_grade": s["student__student_profile__class_grade"],
                    "section": s["student__student_profile__section"],
                    "phone": s["student__student_profile__registered_phone"] or "",
                    "present_days": s["present_days"],
                    "half_day_days": s["half_day_days"],
                    "total_days": s["total_days"],
                    "percentage": pct,
                })

        defaulters.sort(key=lambda x: x["percentage"])

        return Response(
            {
                "date": target_date.isoformat(),
                "threshold_percent": threshold,
                "school_summary": {
                    "total_active_students": total_active,
                    "attendance_records": total_marked,
                    "present": total_present,
                    "absent": total_absent,
                    "medical": total_medical,
                    "half_day": total_half_day,
                    "attendance_percentage": round(
                        ((total_present + total_half_day * 0.5) / (
                            total_present + total_absent + total_medical + total_half_day
                        )) * 100,
                        1,
                    ) if total_present + total_absent + total_medical + total_half_day else None,
                },
                "class_wise_status": class_status,
                "defaulters_below_threshold": defaulters,
            },
            status=status.HTTP_200_OK,
        )


class MonthlyAttendanceRegisterView(APIView):
    """
    GET: Class & month ka 1..31 attendance register grid.
    Optional ?file_format=csv|xlsx|pdf pass karne par direct file download hoti hai.
    """

    permission_classes = [IsAuthenticated, IsTeacherOrSchoolAdmin]

    @extend_schema(
        summary="Get monthly attendance register or export as CSV/Excel/PDF",
        parameters=[
            OpenApiParameter(name="class_grade", type=str, required=True),
            OpenApiParameter(name="section", type=str, required=False),
            OpenApiParameter(name="month", type=int, required=False),
            OpenApiParameter(name="year", type=int, required=False),
            OpenApiParameter(name="file_format", type=str, required=False, description="csv, xlsx, or pdf"),
        ],
    )
    def get(self, request):
        school_id = request.user.school_id
        class_grade = (request.query_params.get("class_grade") or "").strip()
        section = (request.query_params.get("section") or "").strip()
        file_format = (request.query_params.get("file_format") or "").strip().lower()

        if not class_grade:
            return Response(
                {"detail": "class_grade query parameter is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        teacher_scope = _teacher_attendance_scope(request.user)
        if teacher_scope is not None and (
            class_grade != teacher_scope[0]
            or (section and teacher_scope[1] and section != teacher_scope[1])
        ):
            return Response({"detail": "You are not assigned to this class."}, status=status.HTTP_403_FORBIDDEN)
        if teacher_scope is not None and teacher_scope[1]:
            section = teacher_scope[1]

        today = timezone.localdate()
        try:
            month = int(request.query_params.get("month") or today.month)
            year = int(request.query_params.get("year") or today.year)
            if not (1 <= month <= 12):
                raise ValueError
        except ValueError:
            return Response({"detail": "Invalid month or year."}, status=status.HTTP_400_BAD_REQUEST)

        _, num_days = calendar.monthrange(year, month)

        students_qs = StudentProfile.objects.select_related("user").filter(
            user__school_id=school_id,
            user__is_active=True,
            class_grade=class_grade,
        )
        if section:
            students_qs = students_qs.filter(section=section)
        students_qs = students_qs.order_by("roll_number", "first_name")

        records = Attendance.objects.filter(
            school_id=school_id,
            date__year=year,
            date__month=month,
            student__in=[s.user_id for s in students_qs],
        )

        code_map = {"PRESENT": "P", "ABSENT": "A", "MEDICAL": "M", "LATE": "L"}
        grid = {(r.student_id, r.date.day): code_map.get(r.status, r.status[0]) for r in records}

        register = []
        for sp in students_qs:
            days = {}
            p_cnt = a_cnt = m_cnt = 0
            for d in range(1, num_days + 1):
                val = grid.get((sp.user_id, d), "-")
                days[str(d)] = val
                if val in ("P", "L"):
                    p_cnt += 1
                elif val == "A":
                    a_cnt += 1
                elif val == "M":
                    m_cnt += 1

            marked_days = p_cnt + a_cnt + m_cnt
            pct = round((p_cnt / marked_days) * 100, 1) if marked_days > 0 else 0.0

            register.append({
                "student_id": sp.user.username,
                "roll_number": sp.roll_number,
                "name": f"{sp.first_name} {sp.last_name}".strip(),
                "days": days,
                "present": p_cnt,
                "absent": a_cnt,
                "medical": m_cnt,
                "percentage": pct,
            })

        if file_format in ("csv", "xlsx", "pdf"):
            headers = ["Roll", "Student ID", "Name"] + [str(d) for d in range(1, num_days + 1)] + ["P", "A", "M", "%"]
            rows = [
                [r["roll_number"] or "", r["student_id"], r["name"]]
                + [r["days"][str(d)] for d in range(1, num_days + 1)]
                + [r["present"], r["absent"], r["medical"], f"{r['percentage']}%"]
                for r in register
            ]
            title = f"CreaSure School ({school_id}) - Class {class_grade}{section} Register ({month:02d}/{year})"
            filename = f"creasure_attendance_register_{school_id}_class_{class_grade}{section}_{year}_{month:02d}"

            if file_format == "csv":
                return export_to_csv(filename, headers, rows)
            if file_format == "xlsx":
                return export_to_excel(filename, "Register", headers, rows)
            return export_to_pdf(
                filename,
                title,
                f"Generated on {today.isoformat()} | Total Students: {len(rows)}",
                headers,
                rows,
            )

        return Response(
            {
                "class_grade": class_grade,
                "section": section,
                "month": month,
                "year": year,
                "days_in_month": num_days,
                "students": register,
            },
            status=status.HTTP_200_OK,
        )



class AdminResetStudentPasswordView(APIView):
    permission_classes = [IsAuthenticated, IsSchoolAdmin]

    def post(self, request, username):
        qs = User.objects.filter(username=username, role=User.Role.STUDENT)
        if request.user.role == User.Role.SCHOOL_ADMIN and request.user.school_id is not None:
            qs = qs.filter(school_id=request.user.school_id)

        student = get_object_or_404(qs)
        temp_password = generate_temp_password()
        student.set_password(temp_password)
        student.requires_password_change = True
        student.save(update_fields=["password", "requires_password_change"])
        StudentTemporaryPassword.objects.update_or_create(
            user=student,
            defaults={"temp_password": temp_password},
        )
        return Response(
            {
                "detail": "Temporary password reset successfully.",
                "user_id": student.username,
                "name": f"{student.first_name} {student.last_name}".strip(),
                "temporary_password": temp_password,
            },
            status=status.HTTP_200_OK,
        )    

class AdminBulkDeleteStudentsView(APIView):
    """Delete specific student accounts in the logged-in admin's school by username."""

    permission_classes = [IsAuthenticated, IsSchoolAdmin]


    @extend_schema(
        summary="Delete student accounts by usernames",
        request={
            "application/json": {
                "type": "object",
                "properties": {
                    "usernames": {
                        "type": "array",
                        "items": {"type": "string"},
                        "example": [
                            "1010260001",
                            "1010260002",
                            "1010260003",
                            "1010260004",
                            "1010260005",
                            "1010260006",
                            "1010260007",
                        ],
                    }
                },
                "required": ["usernames"],
            }
        },
        responses={
            200: {
                "type": "object",
                "properties": {
                    "detail": {"type": "string"},
                    "deleted_usernames": {
                        "type": "array",
                        "items": {"type": "string"},
                    },
                },
            }
        },
    )

    @transaction.atomic
    def post(self, request):
        usernames = request.data.get("usernames")
        if not isinstance(usernames, list) or not usernames:
            return Response(
                {"detail": "Provide a non-empty list of student 'usernames'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        cleaned_usernames = [str(u).strip() for u in usernames if str(u).strip()]
        qs = User.objects.filter(
            username__in=cleaned_usernames,
            role=User.Role.STUDENT,
            school_id=request.user.school_id,
        )

        deleted_usernames = list(qs.values_list("username", flat=True))
        qs.delete()

        return Response(
            {
                "detail": f"Deleted {len(deleted_usernames)} student account(s).",
                "deleted_usernames": deleted_usernames,
            },
            status=status.HTTP_200_OK,
        )


def _resolve_target_student(request):
    """Resolve target student User for student self-access or scoped teacher/admin access."""
    user = request.user
    if user.role in [User.Role.TEACHER, User.Role.SCHOOL_ADMIN, User.Role.SUPER_ADMIN]:
        student_id = (request.query_params.get("student_id") or "").strip()
        if not student_id:
            return None, Response(
                {"detail": "student_id query param is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        target_query = User.objects.filter(
            username=student_id,
            school_id=user.school_id,
            role=User.Role.STUDENT,
        )
        teacher_scope = _teacher_attendance_scope(user)
        if teacher_scope is not None:
            target_query = target_query.filter(student_profile__class_grade=teacher_scope[0])
            if teacher_scope[1] is not None:
                target_query = target_query.filter(student_profile__section=teacher_scope[1])
        return get_object_or_404(target_query), None
    return user, None


def _build_analytics_payload(student_qs, subject_qs):
    """Aggregate daily, monthly, weekly, and subject-wise attendance breakdowns."""
    daily_map = {}
    monthly_map = {}
    weekly_map = {}

    for rec in student_qs.order_by("date"):
        d_bucket = daily_map.setdefault(
            rec.date,
            {
                "date": rec.date.isoformat(),
                "label": rec.date.strftime("%b %d"),
                "total_days": 0,
                "present_days": 0,
                "half_day_days": 0,
                "absent_days": 0,
                "medical_days": 0,
            },
        )
        d_bucket["total_days"] += 1
        if rec.status in (Attendance.Status.PRESENT, Attendance.Status.LATE):
            d_bucket["present_days"] += 1
        elif rec.status == Attendance.Status.HALF_DAY:
            d_bucket["half_day_days"] += 1
        elif rec.status == Attendance.Status.ABSENT:
            d_bucket["absent_days"] += 1
        elif rec.status == Attendance.Status.MEDICAL:
            d_bucket["medical_days"] += 1

        m_key = (rec.date.year, rec.date.month)
        m_bucket = monthly_map.setdefault(
            m_key,
            {
                "year": rec.date.year,
                "month": rec.date.month,
                "label": rec.date.strftime("%b %Y"),
                "total_days": 0,
                "present_days": 0,
                "half_day_days": 0,
                "absent_days": 0,
                "medical_days": 0,
            },
        )
        m_bucket["total_days"] += 1
        if rec.status in (Attendance.Status.PRESENT, Attendance.Status.LATE):
            m_bucket["present_days"] += 1
        elif rec.status == Attendance.Status.HALF_DAY:
            m_bucket["half_day_days"] += 1
        elif rec.status == Attendance.Status.ABSENT:
            m_bucket["absent_days"] += 1
        elif rec.status == Attendance.Status.MEDICAL:
            m_bucket["medical_days"] += 1

        iso_year, iso_week, _ = rec.date.isocalendar()
        week_start = datetime.date.fromisocalendar(iso_year, iso_week, 1)
        week_end = week_start + datetime.timedelta(days=6)
        w_key = (iso_year, iso_week)
        w_bucket = weekly_map.setdefault(
            w_key,
            {
                "year": iso_year,
                "week": iso_week,
                "start_date": week_start.isoformat(),
                "end_date": week_end.isoformat(),
                "total_days": 0,
                "present_days": 0,
                "half_day_days": 0,
                "absent_days": 0,
                "medical_days": 0,
            },
        )
        w_bucket["total_days"] += 1
        if rec.status in (Attendance.Status.PRESENT, Attendance.Status.LATE):
            w_bucket["present_days"] += 1
        elif rec.status == Attendance.Status.HALF_DAY:
            w_bucket["half_day_days"] += 1
        elif rec.status == Attendance.Status.ABSENT:
            w_bucket["absent_days"] += 1
        elif rec.status == Attendance.Status.MEDICAL:
            w_bucket["medical_days"] += 1

    daily = []
    for key in sorted(daily_map.keys()):
        item = daily_map[key]
        item["attendance_percentage"] = (
            round(((item["present_days"] + item.get("half_day_days", 0) * 0.5) / item["total_days"]) * 100, 1)
            if item["total_days"]
            else None
        )
        daily.append(item)

    monthly = []
    for key in sorted(monthly_map.keys()):
        item = monthly_map[key]
        item["attendance_percentage"] = (
            round(((item["present_days"] + item.get("half_day_days", 0) * 0.5) / item["total_days"]) * 100, 1)
            if item["total_days"]
            else None
        )
        monthly.append(item)

    weekly = []
    for key in sorted(weekly_map.keys()):
        item = weekly_map[key]
        item["attendance_percentage"] = (
            round(((item["present_days"] + item.get("half_day_days", 0) * 0.5) / item["total_days"]) * 100, 1)
            if item["total_days"]
            else None
        )
        weekly.append(item)

    subject_map = {}
    for rec in subject_qs.select_related("subject").order_by("subject__name", "date"):
        s_bucket = subject_map.setdefault(
            rec.subject_id,
            {
                "subject_id": rec.subject_id,
                "subject_name": rec.subject.name,
                "code": rec.subject.code,
                "total_classes": 0,
                "present_days": 0,
                "half_day_days": 0,
                "absent_days": 0,
                "medical_days": 0,
            },
        )
        s_bucket["total_classes"] += 1
        if rec.status in (Attendance.Status.PRESENT, Attendance.Status.LATE):
            s_bucket["present_days"] += 1
        elif rec.status == Attendance.Status.HALF_DAY:
            s_bucket["half_day_days"] += 1
        elif rec.status == Attendance.Status.ABSENT:
            s_bucket["absent_days"] += 1
        elif rec.status == Attendance.Status.MEDICAL:
            s_bucket["medical_days"] += 1

    subject_wise = []
    for item in subject_map.values():
        item["attendance_percentage"] = (
            round(((item["present_days"] + item.get("half_day_days", 0) * 0.5) / item["total_classes"]) * 100, 1)
            if item["total_classes"]
            else None
        )
        subject_wise.append(item)

    return daily, monthly, weekly, subject_wise


class StudentStreakAndThresholdView(APIView):
    """Individual student streak & threshold blocking status (no institute-wide streak)."""

    permission_classes = [IsAuthenticated]

    @extend_schema(
        summary="Get individual student streak, milestones, and threshold blocking status",
        parameters=[
            OpenApiParameter(name="student_id", type=str, required=False, description="Required for teacher/admin"),
        ],
    )
    def get(self, request):
        target_user, err_response = _resolve_target_student(request)
        if err_response is not None:
            return err_response

        streak = calculate_individual_streak(target_user, school_id=target_user.school_id)
        threshold = evaluate_attendance_threshold(target_user, school_id=target_user.school_id)
        return Response(
            {
                "student_id": target_user.username,
                "streak": streak,
                "threshold_status": threshold,
            },
            status=status.HTTP_200_OK,
        )


class AttendancePolicyView(APIView):
    """Read or update per-school attendance threshold, leave limit, and streak policy."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        school_id = request.user.school_id
        if school_id is None:
            return Response(
                {"detail": "Your account is not associated with a school."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        policy = get_school_attendance_policy(school_id)
        policy["weekend_days"] = sorted(policy["weekend_days"])
        holidays = SchoolHolidaySerializer(
            SchoolHoliday.objects.filter(school_id=school_id).order_by("date"),
            many=True,
        ).data
        return Response({"policy": policy, "holidays": holidays}, status=status.HTTP_200_OK)

    def put(self, request):
        return self._update_policy(request, partial=False)

    def patch(self, request):
        return self._update_policy(request, partial=True)

    def _update_policy(self, request, partial):
        if not IsSchoolAdmin().has_permission(request, self):
            return Response(
                {"detail": "Only school admins can update attendance policy."},
                status=status.HTTP_403_FORBIDDEN,
            )
        school_id = request.user.school_id
        if school_id is None:
            return Response(
                {"detail": "Your account is not associated with a school."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        policy_obj, _ = AttendancePolicy.objects.get_or_create(school_id=school_id)
        serializer = AttendancePolicySerializer(policy_obj, data=request.data, partial=partial)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_200_OK)


class SchoolHolidayListCreateView(APIView):
    """List or add school holidays used in individual streak & working-day calculations."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        school_id = request.user.school_id
        if school_id is None:
            return Response({"detail": "Your account is not associated with a school."}, status=status.HTTP_400_BAD_REQUEST)
        qs = SchoolHoliday.objects.filter(school_id=school_id).order_by("date")
        return Response(SchoolHolidaySerializer(qs, many=True).data, status=status.HTTP_200_OK)

    def post(self, request):
        if not IsSchoolAdmin().has_permission(request, self):
            return Response({"detail": "Only school admins can manage holidays."}, status=status.HTTP_403_FORBIDDEN)
        school_id = request.user.school_id
        if school_id is None:
            return Response({"detail": "Your account is not associated with a school."}, status=status.HTTP_400_BAD_REQUEST)
        serializer = SchoolHolidaySerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        if SchoolHoliday.objects.filter(school_id=school_id, date=serializer.validated_data["date"]).exists():
            return Response({"detail": "A holiday already exists for this date."}, status=status.HTTP_400_BAD_REQUEST)
        holiday = serializer.save(school_id=school_id, created_by=request.user)
        return Response(SchoolHolidaySerializer(holiday).data, status=status.HTTP_201_CREATED)


class SchoolHolidayDetailView(APIView):
    permission_classes = [IsAuthenticated, IsSchoolAdmin]

    def delete(self, request, pk):
        holiday = get_object_or_404(SchoolHoliday, pk=pk, school_id=request.user.school_id)
        holiday.delete()
        return Response({"detail": "Holiday removed."}, status=status.HTTP_200_OK)


class LeaveRequestListCreateView(APIView):
    """
    GET: Student lists own leave requests; Teacher/Admin lists scoped school leave requests.
    POST: Student applies for leave (enforcing configurable max 2-day rule & overlap check).
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        if user.role == User.Role.STUDENT:
            qs = LeaveRequest.objects.filter(student=user).select_related("student", "student__student_profile", "reviewed_by")
        elif user.role in [User.Role.TEACHER, User.Role.SCHOOL_ADMIN, User.Role.SUPER_ADMIN]:
            qs = LeaveRequest.objects.filter(school_id=user.school_id).select_related(
                "student", "student__student_profile", "reviewed_by"
            )
            teacher_scope = _teacher_attendance_scope(user)
            if teacher_scope is not None:
                qs = qs.filter(student__student_profile__class_grade=teacher_scope[0])
                if teacher_scope[1] is not None:
                    qs = qs.filter(student__student_profile__section=teacher_scope[1])
            student_id = (request.query_params.get("student_id") or "").strip()
            if student_id:
                qs = qs.filter(student__username=student_id)
        else:
            return Response({"detail": "Unauthorized role."}, status=status.HTTP_403_FORBIDDEN)

        status_filter = (request.query_params.get("status") or "").strip().upper()
        if status_filter:
            qs = qs.filter(status=status_filter)

        return Response(LeaveRequestSerializer(qs, many=True).data, status=status.HTTP_200_OK)

    def post(self, request):
        user = request.user
        if user.role != User.Role.STUDENT:
            return Response(
                {"detail": "Only students can submit leave applications."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if user.school_id is None:
            return Response(
                {"detail": "Your account is not associated with a school."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = LeaveRequestCreateSerializer(data=request.data, context={"student": user})
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        leave = serializer.save(student=user, school_id=user.school_id)
        return Response(LeaveRequestSerializer(leave).data, status=status.HTTP_201_CREATED)


class LeaveRequestActionView(APIView):
    """Approve, reject (Teacher/Admin), or cancel (Student owner) a pending leave request."""

    permission_classes = [IsAuthenticated]

    def patch(self, request, pk):
        return self._handle_action(request, pk)

    def post(self, request, pk):
        return self._handle_action(request, pk)

    def _handle_action(self, request, pk):
        user = request.user
        leave = get_object_or_404(LeaveRequest.objects.select_related("student", "student__student_profile"), pk=pk)

        serializer = LeaveReviewSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        next_status = serializer.validated_data["status"]
        remarks = serializer.validated_data.get("review_remarks", "")

        if leave.status != LeaveRequest.Status.PENDING:
            return Response(
                {"detail": f"Only pending leave requests can be updated (current: {leave.status})."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if user.role == User.Role.STUDENT:
            if leave.student_id != user.id:
                return Response({"detail": "You can only cancel your own leave request."}, status=status.HTTP_403_FORBIDDEN)
            if next_status != LeaveRequest.Status.CANCELLED:
                return Response({"detail": "Students can only cancel pending leave requests."}, status=status.HTTP_403_FORBIDDEN)
            leave.status = LeaveRequest.Status.CANCELLED
            leave.review_remarks = remarks
            leave.save(update_fields=["status", "review_remarks", "updated_at"])
            return Response(LeaveRequestSerializer(leave).data, status=status.HTTP_200_OK)

        if user.role not in [User.Role.TEACHER, User.Role.SCHOOL_ADMIN, User.Role.SUPER_ADMIN]:
            return Response({"detail": "Unauthorized role."}, status=status.HTTP_403_FORBIDDEN)

        if leave.school_id != user.school_id:
            return Response({"detail": "This leave request belongs to another school."}, status=status.HTTP_403_FORBIDDEN)

        teacher_scope = _teacher_attendance_scope(user)
        if teacher_scope is not None:
            sp = getattr(leave.student, "student_profile", None)
            if not sp or sp.class_grade != teacher_scope[0] or (
                teacher_scope[1] is not None and sp.section != teacher_scope[1]
            ):
                return Response({"detail": "You are not assigned to this student's class."}, status=status.HTTP_403_FORBIDDEN)

        if next_status not in (LeaveRequest.Status.APPROVED, LeaveRequest.Status.REJECTED):
            return Response(
                {"detail": "Reviewers must set status to APPROVED or REJECTED."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            leave.status = next_status
            leave.reviewed_by = user
            leave.reviewed_at = timezone.now()
            leave.review_remarks = remarks
            leave.save(update_fields=["status", "reviewed_by", "reviewed_at", "review_remarks", "updated_at"])

            if next_status == LeaveRequest.Status.APPROVED:
                att_status = (
                    Attendance.Status.MEDICAL
                    if leave.leave_type == LeaveRequest.LeaveType.MEDICAL
                    else Attendance.Status.ABSENT
                )
                att_remark = f"Approved {leave.leave_type.lower()} leave"
                if remarks:
                    att_remark = f"{att_remark}: {remarks}"[:255]
                cur = leave.start_date
                while cur <= leave.end_date:
                    Attendance.objects.get_or_create(
                        student=leave.student,
                        date=cur,
                        defaults={
                            "school_id": leave.school_id,
                            "status": att_status,
                            "remarks": att_remark,
                            "marked_by": user,
                        },
                    )
                    cur += datetime.timedelta(days=1)

            decision = "approved" if next_status == LeaveRequest.Status.APPROVED else "rejected"
            message = (
                f"Your {leave.leave_type.lower()} leave from {leave.start_date.isoformat()} "
                f"to {leave.end_date.isoformat()} was {decision}."
            )
            if remarks:
                message = f"{message} {remarks}"
            AttendanceNotification.objects.create(
                user=leave.student,
                leave_request=leave,
                title=f"Leave application {decision}",
                message=message[:255],
            )

        return Response(LeaveRequestSerializer(leave).data, status=status.HTTP_200_OK)


class AttendanceNotificationListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if request.user.role != User.Role.STUDENT:
            return Response({"detail": "Only students can view attendance notifications."}, status=status.HTTP_403_FORBIDDEN)
        queryset = AttendanceNotification.objects.filter(user=request.user)
        return Response(
            {
                "unread_count": queryset.filter(is_read=False).count(),
                "notifications": AttendanceNotificationSerializer(queryset[:50], many=True).data,
            },
            status=status.HTTP_200_OK,
        )


class AttendanceNotificationDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, pk):
        if request.user.role != User.Role.STUDENT:
            return Response({"detail": "Only students can update attendance notifications."}, status=status.HTTP_403_FORBIDDEN)
        notification = get_object_or_404(AttendanceNotification, pk=pk, user=request.user)
        notification.is_read = True
        notification.save(update_fields=['is_read'])
        return Response(AttendanceNotificationSerializer(notification).data, status=status.HTTP_200_OK)


class SubjectListCreateView(APIView):
    """List or create subjects for subject-wise attendance tracking."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        school_id = request.user.school_id
        if school_id is None:
            return Response({"detail": "Your account is not associated with a school."}, status=status.HTTP_400_BAD_REQUEST)
        qs = Subject.objects.filter(school_id=school_id, is_active=True).select_related("teacher")
        class_grade = (request.query_params.get("class_grade") or "").strip()
        section = (request.query_params.get("section") or "").strip()
        if class_grade:
            qs = qs.filter(class_grade=class_grade)
        if section:
            qs = qs.filter(Q(section=section) | Q(section=""))
        return Response(SubjectSerializer(qs, many=True).data, status=status.HTTP_200_OK)

    def post(self, request):
        if not IsTeacherOrSchoolAdmin().has_permission(request, self):
            return Response({"detail": "Only teachers or admins can create subjects."}, status=status.HTTP_403_FORBIDDEN)
        school_id = request.user.school_id
        if school_id is None:
            return Response({"detail": "Your account is not associated with a school."}, status=status.HTTP_400_BAD_REQUEST)
        serializer = SubjectSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        teacher_scope = _teacher_attendance_scope(request.user)
        if teacher_scope is not None:
            cg = serializer.validated_data["class_grade"]
            sec = serializer.validated_data.get("section", "")
            if cg != teacher_scope[0] or (sec and teacher_scope[1] and sec != teacher_scope[1]):
                return Response({"detail": "You are not assigned to this class."}, status=status.HTTP_403_FORBIDDEN)
        if Subject.objects.filter(
            school_id=school_id,
            name=serializer.validated_data["name"],
            class_grade=serializer.validated_data["class_grade"],
            section=serializer.validated_data.get("section", ""),
        ).exists():
            return Response({"detail": "This subject already exists for the selected class."}, status=status.HTTP_400_BAD_REQUEST)
        subject = serializer.save(
            school_id=school_id,
            teacher=request.user if request.user.role == User.Role.TEACHER else None,
        )
        return Response(SubjectSerializer(subject).data, status=status.HTTP_201_CREATED)


class SubjectAttendanceView(APIView):
    """GET/POST subject-wise attendance roll call for a subject and date."""

    permission_classes = [IsAuthenticated, IsTeacherOrSchoolAdmin]

    def get(self, request):
        subject_id = request.query_params.get("subject_id")
        date_str = request.query_params.get("date")
        if not subject_id:
            return Response({"detail": "subject_id query parameter is required."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            target_date = datetime.date.fromisoformat(date_str) if date_str else timezone.localdate()
        except ValueError:
            return Response({"detail": "Invalid date format. Use YYYY-MM-DD."}, status=status.HTTP_400_BAD_REQUEST)

        subject = get_object_or_404(Subject, pk=subject_id, school_id=request.user.school_id, is_active=True)
        teacher_scope = _teacher_attendance_scope(request.user)
        if teacher_scope is not None and (
            subject.class_grade != teacher_scope[0]
            or (subject.section and teacher_scope[1] and subject.section != teacher_scope[1])
        ):
            return Response({"detail": "You are not assigned to this subject's class."}, status=status.HTTP_403_FORBIDDEN)

        students_qs = StudentProfile.objects.select_related("user").filter(
            user__school_id=request.user.school_id,
            user__is_active=True,
            class_grade=subject.class_grade,
        )
        if subject.section:
            students_qs = students_qs.filter(section=subject.section)
        students_qs = students_qs.order_by("roll_number", "first_name")

        existing = {
            rec.student_id: rec
            for rec in SubjectAttendance.objects.filter(
                school_id=request.user.school_id,
                subject=subject,
                date=target_date,
            )
        }
        students = []
        for sp in students_qs:
            att = existing.get(sp.user_id)
            students.append({
                "student_id": sp.user.username,
                "roll_number": sp.roll_number,
                "name": f"{sp.first_name} {sp.last_name}".strip(),
                "status": att.status if att else "UNMARKED",
                "remarks": att.remarks if att else "",
            })

        return Response(
            {
                "subject": SubjectSerializer(subject).data,
                "date": target_date.isoformat(),
                "total_students": len(students),
                "students": students,
            },
            status=status.HTTP_200_OK,
        )

    def post(self, request):
        serializer = BulkSubjectAttendanceSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        subject = get_object_or_404(
            Subject,
            pk=serializer.validated_data["subject_id"],
            school_id=request.user.school_id,
            is_active=True,
        )
        teacher_scope = _teacher_attendance_scope(request.user)
        if teacher_scope is not None and (
            subject.class_grade != teacher_scope[0]
            or (subject.section and teacher_scope[1] and subject.section != teacher_scope[1])
        ):
            return Response({"detail": "You are not assigned to this subject's class."}, status=status.HTTP_403_FORBIDDEN)

        target_date = serializer.validated_data["date"]
        records = serializer.validated_data["records"]
        student_usernames = [item["student_id"] for item in records]
        student_filters = {
            "username__in": student_usernames,
            "school_id": request.user.school_id,
            "role": User.Role.STUDENT,
            "student_profile__class_grade": subject.class_grade,
        }
        if subject.section:
            student_filters["student_profile__section"] = subject.section
        valid_students = {u.username: u for u in User.objects.filter(**student_filters)}
        if any(sid not in valid_students for sid in student_usernames):
            return Response(
                {"detail": "One or more students are outside this subject's class or school."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            for item in records:
                SubjectAttendance.objects.update_or_create(
                    student=valid_students[item["student_id"]],
                    subject=subject,
                    date=target_date,
                    defaults={
                        "school_id": request.user.school_id,
                        "status": item["status"],
                        "remarks": item.get("remarks", ""),
                        "marked_by": request.user,
                    },
                )

        return Response(
            {
                "detail": f"Subject attendance saved for {len(records)} students.",
                "subject_id": subject.id,
                "date": target_date.isoformat(),
            },
            status=status.HTTP_200_OK,
        )


class AttendanceAnalyticsView(APIView):
    """Monthly, weekly, and subject-wise attendance analytics for student or scoped class/school."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        start_str = (request.query_params.get("start_date") or "").strip()
        end_str = (request.query_params.get("end_date") or "").strip()
        try:
            start_date = datetime.date.fromisoformat(start_str) if start_str else None
            end_date = datetime.date.fromisoformat(end_str) if end_str else None
        except ValueError:
            return Response({"detail": "Dates must use YYYY-MM-DD format."}, status=status.HTTP_400_BAD_REQUEST)
        if start_date and end_date and start_date > end_date:
            return Response({"detail": "start_date must not be after end_date."}, status=status.HTTP_400_BAD_REQUEST)

        student_id = (request.query_params.get("student_id") or "").strip()
        if user.role == User.Role.STUDENT or student_id:
            target_user, err_response = _resolve_target_student(request)
            if err_response is not None:
                return err_response
            att_qs = Attendance.objects.filter(student=target_user)
            subj_qs = SubjectAttendance.objects.filter(student=target_user)
            scope_id = target_user.username
        else:
            att_qs = Attendance.objects.filter(school_id=user.school_id, student__is_active=True)
            subj_qs = SubjectAttendance.objects.filter(school_id=user.school_id, student__is_active=True)
            teacher_scope = _teacher_attendance_scope(user)
            if teacher_scope is not None:
                att_qs = att_qs.filter(student__student_profile__class_grade=teacher_scope[0])
                subj_qs = subj_qs.filter(student__student_profile__class_grade=teacher_scope[0])
                if teacher_scope[1] is not None:
                    att_qs = att_qs.filter(student__student_profile__section=teacher_scope[1])
                    subj_qs = subj_qs.filter(student__student_profile__section=teacher_scope[1])
            scope_id = None

        if start_date:
            att_qs = att_qs.filter(date__gte=start_date)
            subj_qs = subj_qs.filter(date__gte=start_date)
        if end_date:
            att_qs = att_qs.filter(date__lte=end_date)
            subj_qs = subj_qs.filter(date__lte=end_date)

        daily, monthly, weekly, subject_wise = _build_analytics_payload(att_qs, subj_qs)
        return Response(
            {
                "student_id": scope_id,
                "filters": {
                    "start_date": start_date.isoformat() if start_date else None,
                    "end_date": end_date.isoformat() if end_date else None,
                },
                "daily": daily,
                "monthly": monthly,
                "weekly": weekly,
                "subject_wise": subject_wise,
            },
            status=status.HTTP_200_OK,
        )


class StudentAttendanceReportPDFView(APIView):
    """Download official A4 PDF attendance report for a student."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        target_user, err_response = _resolve_target_student(request)
        if err_response is not None:
            return err_response

        start_str = (request.query_params.get("start_date") or "").strip()
        end_str = (request.query_params.get("end_date") or "").strip()
        try:
            start_date = datetime.date.fromisoformat(start_str) if start_str else None
            end_date = datetime.date.fromisoformat(end_str) if end_str else None
        except ValueError:
            return Response({"detail": "Dates must use YYYY-MM-DD format."}, status=status.HTTP_400_BAD_REQUEST)
        if start_date and end_date and start_date > end_date:
            return Response({"detail": "start_date must not be after end_date."}, status=status.HTTP_400_BAD_REQUEST)

        att_qs = Attendance.objects.filter(student=target_user)
        subj_qs = SubjectAttendance.objects.filter(student=target_user)
        if start_date:
            att_qs = att_qs.filter(date__gte=start_date)
            subj_qs = subj_qs.filter(date__gte=start_date)
        if end_date:
            att_qs = att_qs.filter(date__lte=end_date)
            subj_qs = subj_qs.filter(date__lte=end_date)

        total_days = att_qs.count()
        present_days = att_qs.filter(status__in=[Attendance.Status.PRESENT, Attendance.Status.LATE]).count()
        absent_days = att_qs.filter(status=Attendance.Status.ABSENT).count()
        medical_days = att_qs.filter(status=Attendance.Status.MEDICAL).count()
        pct = round((present_days / total_days) * 100, 1) if total_days else None

        _, monthly, _, subject_wise = _build_analytics_payload(att_qs, subj_qs)
        streak = calculate_individual_streak(target_user, school_id=target_user.school_id)
        threshold = evaluate_attendance_threshold(target_user, school_id=target_user.school_id)
        policy = get_school_attendance_policy(target_user.school_id)

        sp = getattr(target_user, "student_profile", None)
        class_label = (
            f"{sp.class_grade} - {sp.section}"
            if sp and sp.class_grade and sp.section
            else (sp.class_grade if sp and sp.class_grade else "—")
        )
        period_label = (
            f"{start_date.isoformat()} to {end_date.isoformat()}"
            if start_date and end_date
            else (f"From {start_date.isoformat()}" if start_date else (f"Up to {end_date.isoformat()}" if end_date else "All Recorded Dates"))
        )
        today_str = timezone.localdate().isoformat()
        student_info = {
            "student_id": target_user.username,
            "name": f"{sp.first_name} {sp.last_name}".strip() if sp else target_user.username,
            "class_label": class_label,
            "roll_number": sp.roll_number if sp else None,
            "period": period_label,
            "generated_on": today_str,
        }
        summary = {
            "total_days": total_days,
            "present_days": present_days,
            "absent_days": absent_days,
            "medical_days": medical_days,
            "attendance_percentage": pct,
        }
        filename = f"creasure_attendance_report_{target_user.username}_{today_str}"
        return export_student_attendance_report_pdf(
            filename=filename,
            school_name=policy["school_name"],
            school_id=target_user.school_id,
            student_info=student_info,
            summary=summary,
            streak=streak,
            threshold=threshold,
            monthly_rows=monthly,
            subject_rows=subject_wise,
        )