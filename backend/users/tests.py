import io
import os
import tempfile
from pathlib import Path

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from openpyxl import Workbook
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Attendance, AttendanceNotification, LeaveRequest, Notice, StudentProfile, TeacherProfile
from .serializers import NoticeSerializer


User = get_user_model()


class NoticeManagementTests(APITestCase):
    endpoint = '/api/users/notices/'

    def setUp(self):
        self.media_dir = tempfile.TemporaryDirectory()
        media_settings = override_settings(MEDIA_ROOT=self.media_dir.name)
        media_settings.enable()
        self.addCleanup(media_settings.disable)
        self.addCleanup(self.media_dir.cleanup)
        self.admin = User.objects.create_user(
            username='1012260091',
            password='test-password',
            role=User.Role.SCHOOL_ADMIN,
            school_id=101,
        )
        self.client.force_authenticate(user=self.admin)

    def test_admin_can_create_update_and_delete_notice_with_attachment(self):
        upload = SimpleUploadedFile(
            'assembly.pdf',
            b'%PDF-1.7\nnotice details',
            content_type='application/pdf',
        )
        response = self.client.post(
            self.endpoint,
            {
                'title': 'Assembly',
                'content': 'Assembly is at 9 AM.',
                'target_roles': ['STUDENT', 'TEACHER'],
                'target_classes': '["6A","7B"]',
                'attachment': upload,
            },
            format='multipart',
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['target_roles'], ['STUDENT', 'TEACHER'])
        self.assertEqual(response.data['target_classes'], ['6A', '7B'])
        self.assertIn('/media/notices/school_101/', response.data['attachment'])
        notice = Notice.objects.get(pk=response.data['id'])
        attachment_path = Path(notice.attachment.path)
        self.assertTrue(attachment_path.exists())

        response = self.client.patch(
            f'{self.endpoint}{notice.pk}/',
            {
                'title': 'Updated assembly',
                'target_roles': ['TEACHER'],
                'target_classes': '[]',
            },
            format='multipart',
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['title'], 'Updated assembly')
        self.assertEqual(response.data['target_roles'], ['TEACHER'])
        self.assertEqual(response.data['target_classes'], [])
        self.assertEqual(Path(Notice.objects.get(pk=notice.pk).attachment.path), attachment_path)

        response = self.client.delete(f'{self.endpoint}{notice.pk}/')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(Notice.objects.filter(pk=notice.pk).exists())
        self.assertFalse(attachment_path.exists())

    def test_notice_attachments_reject_wrong_file_signatures_and_oversize_files(self):
        base_data = {
            'title': 'Attachment checks',
            'content': 'Test attachment validation.',
            'target_roles': ['ALL'],
            'target_classes': [],
        }
        invalid_signature = NoticeSerializer(data={
            **base_data,
            'attachment': SimpleUploadedFile('invalid.pdf', b'not a PDF'),
        })
        self.assertFalse(invalid_signature.is_valid())
        self.assertIn('attachment', invalid_signature.errors)

        oversize = NoticeSerializer(data={
            **base_data,
            'attachment': SimpleUploadedFile(
                'large.pdf',
                b'%PDF-' + b'x' * (10 * 1024 * 1024),
            ),
        })
        self.assertFalse(oversize.is_valid())
        self.assertIn('attachment', oversize.errors)


class BulkStudentEnrollmentTests(APITestCase):
    endpoint = '/api/users/bulk-enroll/'

    def test_student_cannot_bulk_enroll(self):
        student = User.objects.create_user(
            username='1010260001',
            password='test-password',
            role=User.Role.STUDENT,
            school_id=101,
        )
        self.client.force_authenticate(user=student)

        response = self.client.post(self.endpoint, {}, format='multipart')

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_school_admin_import_is_scoped_to_admin_school(self):
        admin = User.objects.create_user(
            username='1012260001',
            password='test-password',
            role=User.Role.SCHOOL_ADMIN,
            school_id=101,
        )
        self.client.force_authenticate(user=admin)
        upload = SimpleUploadedFile(
            'students.csv',
            b'userid,first_name,last_name,class,section,mobile_number,dob,father_name\n'
            b'1010260002,Ada,Lovelace,6,A,1234567890,,Guardian\n',
            content_type='text/csv',
        )

        response = self.client.post(
            self.endpoint,
            {'file': upload, 'school_code': '999'},
            format='multipart',
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['total_processed'], 1)
        imported_student = User.objects.get(username='1010260002')
        self.assertEqual(imported_student.school_id, 101)

    def test_school_admin_uploads_and_imports_excel_file(self):
        admin = User.objects.create_user(
            username='1012260001',
            password='test-password',
            role=User.Role.SCHOOL_ADMIN,
            school_id=101,
        )
        self.client.force_authenticate(user=admin)

        workbook = Workbook()
        sheet = workbook.active
        sheet.append(['userid', 'first_name', 'last_name', 'class', 'section', 'mobile_number'])
        sheet.append(['', 'Ada', 'Lovelace', '6', 'A', '1234567890'])
        contents = io.BytesIO()
        workbook.save(contents)

        with tempfile.TemporaryDirectory() as media_root:
            with override_settings(MEDIA_ROOT=media_root):
                upload = SimpleUploadedFile(
                    'students.xlsx',
                    contents.getvalue(),
                    content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                )
                response = self.client.post(
                    self.endpoint,
                    {'file': upload},
                    format='multipart',
                )

                self.assertEqual(response.status_code, status.HTTP_201_CREATED)
                self.assertEqual(response.data['total_processed'], 1)
                self.assertTrue(os.path.isfile(response.data['saved_file']))
                self.assertEqual(StudentProfile.objects.get(first_name='Ada').class_grade, '6')


class ClassAttendanceMedicalTests(APITestCase):
    endpoint = '/api/users/attendance/class/'

    def test_school_admin_can_mark_medical_attendance(self):
        admin = User.objects.create_user(
            username='1012260001',
            password='test-password',
            role=User.Role.SCHOOL_ADMIN,
            school_id=101,
        )
        student = User.objects.create_user(
            username='1010260001',
            password='test-password',
            role=User.Role.STUDENT,
            school_id=101,
        )
        StudentProfile.objects.create(
            user=student,
            first_name='Ada',
            class_grade='A1',
            section='A',
        )
        self.client.force_authenticate(user=admin)

        response = self.client.post(
            self.endpoint,
            {
                'date': '2026-11-17',
                'records': [{
                    'student_id': student.username,
                    'status': Attendance.Status.MEDICAL,
                    'remarks': 'Medical leave',
                }],
            },
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            Attendance.objects.get(student=student, date='2026-11-17').status,
            Attendance.Status.MEDICAL,
        )


class AttendanceReportsTests(APITestCase):
    endpoint = '/api/users/attendance/reports/'

    def setUp(self):
        self.admin = User.objects.create_user(
            username='1012260002',
            password='test-password',
            role=User.Role.SCHOOL_ADMIN,
            school_id=101,
        )
        self.present_student = User.objects.create_user(
            username='1010260003', role=User.Role.STUDENT, school_id=101,
        )
        self.other_student = User.objects.create_user(
            username='1010260004', role=User.Role.STUDENT, school_id=101,
        )
        self.other_class_student = User.objects.create_user(
            username='1010260005', role=User.Role.STUDENT, school_id=101,
        )
        self.outside_student = User.objects.create_user(
            username='1020260001', role=User.Role.STUDENT, school_id=102,
        )
        self.present_profile = StudentProfile.objects.create(
            user=self.present_student, first_name='Ada', class_grade='A1', section='A', roll_number=1,
        )
        StudentProfile.objects.create(
            user=self.other_student, first_name='Grace', class_grade='A1', section='A', roll_number=2,
        )
        StudentProfile.objects.create(
            user=self.other_class_student, first_name='Katherine', class_grade='B1', section='B',
        )
        StudentProfile.objects.create(
            user=self.outside_student, first_name='Outside', class_grade='B1', section='B',
        )
        Attendance.objects.create(
            school_id=101, student=self.present_student, date='2026-11-01', status=Attendance.Status.PRESENT,
        )
        Attendance.objects.create(
            school_id=101, student=self.present_student, date='2026-11-02', status=Attendance.Status.ABSENT,
        )
        Attendance.objects.create(
            school_id=101, student=self.present_student, date='2026-10-31', status=Attendance.Status.PRESENT,
        )
        Attendance.objects.create(
            school_id=101, student=self.other_student, date='2026-11-01', status=Attendance.Status.PRESENT,
        )
        self.client.force_authenticate(user=self.admin)

    def test_date_class_and_low_attendance_filters_use_actual_records(self):
        response = self.client.get(self.endpoint, {
            'report_type': 'class',
            'start_date': '2026-11-01',
            'end_date': '2026-11-30',
            'class_grade': 'A1',
            'section': 'A',
            'comparison': 'lt',
            'percentage': '75',
        })

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual([item['student_id'] for item in response.data['students']], [self.present_student.username])
        self.assertEqual(response.data['students'][0]['total_days'], 2)
        self.assertEqual(response.data['students'][0]['attendance_percentage'], 50.0)
        self.assertEqual(response.data['summary']['present'], 1)
        self.assertEqual(response.data['summary']['absent'], 1)
        self.assertEqual(response.data['summary']['attendance_percentage'], 50.0)

    def test_student_report_returns_date_history_and_dynamic_classes(self):
        response = self.client.get(self.endpoint, {
            'report_type': 'student',
            'start_date': '2026-11-01',
            'end_date': '2026-11-30',
            'search': self.present_student.username,
            'student_id': self.present_student.username,
        })

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['selected_student']['name'], 'Ada')
        self.assertEqual(
            [record['date'] for record in response.data['student_records']],
            ['2026-11-02', '2026-11-01'],
        )
        self.assertEqual(response.data['class_options'], [
            {'class_grade': 'A1', 'sections': ['A']},
            {'class_grade': 'B1', 'sections': ['B']},
        ])

    def test_percentage_comparison_uses_unrounded_attendance(self):
        student = User.objects.create_user(
            username='1010260006', role=User.Role.STUDENT, school_id=101,
        )
        StudentProfile.objects.create(
            user=student, first_name='Katherine', class_grade='A1', section='A',
        )
        for day, attendance_status in (
            ('2026-11-01', Attendance.Status.PRESENT),
            ('2026-11-02', Attendance.Status.PRESENT),
            ('2026-11-03', Attendance.Status.ABSENT),
        ):
            Attendance.objects.create(
                school_id=101, student=student, date=day, status=attendance_status,
            )

        response = self.client.get(self.endpoint, {
            'start_date': '2026-11-01',
            'end_date': '2026-11-30',
            'search': student.username,
            'comparison': 'lt',
            'percentage': '66.67',
        })

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['students'][0]['attendance_percentage'], 66.7)

    def test_faculty_reports_are_limited_to_assigned_class(self):
        teacher = User.objects.create_user(
            username='1011260002', role=User.Role.TEACHER, school_id=101,
        )
        TeacherProfile.objects.create(
            user=teacher, first_name='Teacher', class_teacher_of='A1-A',
        )
        self.client.force_authenticate(user=teacher)

        response = self.client.get(self.endpoint, {
            'start_date': '2026-11-01',
            'end_date': '2026-11-30',
        })
        denied_response = self.client.get(self.endpoint, {
            'start_date': '2026-11-01',
            'end_date': '2026-11-30',
            'class_grade': 'B1',
        })

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['class_options'], [{'class_grade': 'A1', 'sections': ['A']}])
        self.assertEqual(denied_response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_faculty_marking_is_limited_to_assigned_class(self):
        teacher = User.objects.create_user(
            username='1011260003', role=User.Role.TEACHER, school_id=101,
        )
        TeacherProfile.objects.create(
            user=teacher, first_name='Teacher', class_teacher_of='A1-A',
        )
        self.client.force_authenticate(user=teacher)

        assigned_response = self.client.get('/api/users/attendance/class/', {
            'class_grade': 'A1', 'date': '2026-11-01',
        })
        view_response = self.client.get('/api/users/attendance/class/', {
            'class_grade': 'B1', 'section': 'B', 'date': '2026-11-01',
        })
        mark_response = self.client.post('/api/users/attendance/class/', {
            'date': '2026-11-01',
            'records': [{
                'student_id': self.other_class_student.username,
                'status': Attendance.Status.PRESENT,
            }],
        }, format='json')
        half_day_response = self.client.post('/api/users/attendance/class/', {
            'date': '2026-11-03',
            'records': [{
                'student_id': self.present_student.username,
                'status': Attendance.Status.HALF_DAY,
            }],
        }, format='json')
        summary_response = self.client.get('/api/users/attendance/summary/', {
            'student_id': self.other_class_student.username,
        })

        self.assertEqual(assigned_response.status_code, status.HTTP_200_OK)
        self.assertEqual(assigned_response.data['section'], 'A')
        self.assertEqual(assigned_response.data['total_students'], 2)
        self.assertEqual(view_response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(mark_response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(half_day_response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            Attendance.objects.get(student=self.present_student, date='2026-11-03').status,
            Attendance.Status.HALF_DAY,
        )
        self.assertEqual(summary_response.status_code, status.HTTP_404_NOT_FOUND)

        self.client.force_authenticate(user=self.admin)
        overview = self.client.get('/api/users/attendance/overview/', {'date': '2026-11-03'})
        self.assertEqual(overview.data['school_summary']['attendance_records'], 1)
        self.assertEqual(overview.data['school_summary']['half_day'], 1)
        self.assertEqual(overview.data['school_summary']['attendance_percentage'], 50.0)

    def test_invalid_date_ranges_and_percentages_are_rejected(self):
        reversed_range = self.client.get(self.endpoint, {
            'start_date': '2026-11-30', 'end_date': '2026-11-01',
        })
        invalid_percentage = self.client.get(self.endpoint, {
            'comparison': 'gt', 'percentage': '101',
        })

        self.assertEqual(reversed_range.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(invalid_percentage.status_code, status.HTTP_400_BAD_REQUEST)


class AttendanceStreakLeaveAnalyticsTests(APITestCase):
    def setUp(self):
        import datetime
        from .models import AttendancePolicy, SchoolHoliday, Subject

        self.datetime = datetime
        self.admin = User.objects.create_user(
            username='1012260099',
            password='test-password',
            role=User.Role.SCHOOL_ADMIN,
            school_id=101,
        )
        self.teacher = User.objects.create_user(
            username='1011260099',
            password='test-password',
            role=User.Role.TEACHER,
            school_id=101,
        )
        TeacherProfile.objects.create(
            user=self.teacher,
            first_name='Grace',
            last_name='Hopper',
            class_teacher_of='10-A',
        )
        self.student = User.objects.create_user(
            username='1010260099',
            password='test-password',
            role=User.Role.STUDENT,
            school_id=101,
        )
        StudentProfile.objects.create(
            user=self.student,
            first_name='Alan',
            last_name='Turing',
            class_grade='10',
            section='A',
            roll_number=1,
        )
        self.other_school_student = User.objects.create_user(
            username='2020260001',
            password='test-password',
            role=User.Role.STUDENT,
            school_id=202,
        )
        StudentProfile.objects.create(
            user=self.other_school_student,
            first_name='Other',
            last_name='Student',
            class_grade='10',
            section='A',
            roll_number=2,
        )
        AttendancePolicy.objects.create(
            school_id=101,
            school_name='Test Academy',
            min_attendance_percentage=75,
            blocking_enabled=True,
            max_leave_days=2,
            weekend_days=[6],
            streak_milestones=[3, 7, 14],
        )
        # Mark a holiday on 2026-11-04 (Wednesday)
        SchoolHoliday.objects.create(
            school_id=101,
            date=datetime.date(2026, 11, 4),
            name='Mid-Term Break',
            created_by=self.admin,
        )
        self.subject = Subject.objects.create(
            school_id=101,
            name='Mathematics',
            code='MATH10',
            class_grade='10',
            section='A',
            teacher=self.teacher,
        )

    def test_bulk_delete_route_not_shadowed_and_summary_validation(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.post(
            '/api/users/admin/students/bulk-delete/',
            {'usernames': ['1010260099']},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['deleted_usernames'], ['1010260099'])

        # Recreate student for summary validation check
        s2 = User.objects.create_user(
            username='1010260098',
            password='test-password',
            role=User.Role.STUDENT,
            school_id=101,
        )
        self.client.force_authenticate(user=s2)
        bad_month = self.client.get('/api/users/attendance/summary/', {'month': '13', 'year': '2026'})
        partial_param = self.client.get('/api/users/attendance/summary/', {'month': '11'})
        self.assertEqual(bad_month.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(partial_param.status_code, status.HTTP_400_BAD_REQUEST)

    def test_individual_streak_skips_holiday_and_evaluates_threshold(self):
        d = self.datetime.date
        # Absent on Nov 2 -> streak 0; Present Nov 3, Holiday Nov 4, Present Nov 5 & 6 -> streak 3
        Attendance.objects.create(school_id=101, student=self.student, date=d(2026, 11, 2), status=Attendance.Status.ABSENT)
        Attendance.objects.create(school_id=101, student=self.student, date=d(2026, 11, 3), status=Attendance.Status.PRESENT)
        Attendance.objects.create(school_id=101, student=self.student, date=d(2026, 11, 5), status=Attendance.Status.PRESENT)
        Attendance.objects.create(school_id=101, student=self.student, date=d(2026, 11, 6), status=Attendance.Status.LATE)

        self.client.force_authenticate(user=self.student)
        res = self.client.get('/api/users/attendance/streak/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['streak']['current_streak'], 3)
        self.assertEqual(res.data['streak']['longest_streak'], 3)
        self.assertIn(3, res.data['streak']['achieved_milestones'])
        self.assertEqual(res.data['streak']['next_milestone'], 7)
        # 3/4 = 75.0% -> not blocked
        self.assertFalse(res.data['threshold_status']['is_blocked'])
        self.assertEqual(res.data['threshold_status']['attendance_percentage'], 75.0)

        # Add another ABSENT -> 3/5 = 60.0% -> blocked
        Attendance.objects.create(school_id=101, student=self.student, date=d(2026, 11, 7), status=Attendance.Status.ABSENT)
        res2 = self.client.get('/api/users/attendance/streak/')
        self.assertEqual(res2.status_code, status.HTTP_200_OK)
        self.assertTrue(res2.data['threshold_status']['is_blocked'])
        self.assertEqual(res2.data['threshold_status']['classes_needed_to_unblock'], 3)
        self.assertTrue(len(res2.data['threshold_status']['restricted_features']) > 0)

    def test_leave_application_max_2_days_and_approval_flow(self):
        self.client.force_authenticate(user=self.student)
        # > 2 days rejected
        too_long = self.client.post('/api/users/attendance/leaves/', {
            'start_date': '2026-12-07',
            'end_date': '2026-12-09',
            'leave_type': 'PERSONAL',
            'reason': 'Family trip out of town',
        }, format='json')
        self.assertEqual(too_long.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid 2-day leave
        created = self.client.post('/api/users/attendance/leaves/', {
            'start_date': '2026-12-07',
            'end_date': '2026-12-08',
            'leave_type': 'MEDICAL',
            'reason': 'High fever and doctor rest advised',
        }, format='json')
        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        leave_id = created.data['id']
        self.assertEqual(created.data['total_days'], 2)
        self.assertFalse(Attendance.objects.filter(
            student=self.student,
            date__gte='2026-12-07',
            date__lte='2026-12-08',
        ).exists())

        # Overlapping leave rejected
        overlap = self.client.post('/api/users/attendance/leaves/', {
            'start_date': '2026-12-08',
            'end_date': '2026-12-08',
            'leave_type': 'PERSONAL',
            'reason': 'Overlapping day request',
        }, format='json')
        self.assertEqual(overlap.status_code, status.HTTP_400_BAD_REQUEST)

        # Teacher approves -> syncs Attendance as MEDICAL
        self.client.force_authenticate(user=self.teacher)
        approved = self.client.patch(f'/api/users/attendance/leaves/{leave_id}/', {
            'status': 'APPROVED',
            'review_remarks': 'Get well soon',
        }, format='json')
        self.assertEqual(approved.status_code, status.HTTP_200_OK)
        self.assertEqual(approved.data['status'], 'APPROVED')
        self.assertEqual(
            Attendance.objects.filter(student=self.student, status=Attendance.Status.MEDICAL).count(),
            2,
        )
        notification = AttendanceNotification.objects.get(user=self.student)
        self.assertIn('approved', notification.message)
        self.assertIn('Get well soon', notification.message)

    def test_half_day_is_weighted_and_subject_history_is_available_to_student(self):
        from .models import SubjectAttendance

        day = self.datetime.date(2026, 11, 10)
        Attendance.objects.create(
            school_id=101, student=self.student, date=day, status=Attendance.Status.PRESENT,
        )
        Attendance.objects.create(
            school_id=101, student=self.student, date=day + self.datetime.timedelta(days=1),
            status=Attendance.Status.HALF_DAY,
        )
        SubjectAttendance.objects.create(
            school_id=101, student=self.student, subject=self.subject, date=day,
            status=Attendance.Status.HALF_DAY,
        )

        self.client.force_authenticate(user=self.student)
        summary = self.client.get('/api/users/attendance/summary/', {
            'month': '11', 'year': '2026',
        })
        analytics = self.client.get('/api/users/attendance/analytics/')

        self.assertEqual(summary.status_code, status.HTTP_200_OK)
        self.assertEqual(summary.data['attendance_percentage'], 75.0)
        self.assertEqual(summary.data['half_day_days'], 1)
        self.assertEqual(summary.data['subject_records'][0]['subject'], 'Mathematics')
        self.assertEqual(analytics.data['monthly'][0]['attendance_percentage'], 75.0)
        self.assertEqual(analytics.data['subject_wise'][0]['attendance_percentage'], 50.0)
        self.assertEqual([row['date'] for row in analytics.data['daily']], [
            '2026-11-10', '2026-11-11',
        ])

        date_range = self.client.get('/api/users/attendance/analytics/', {
            'start_date': '2026-11-11',
            'end_date': '2026-11-11',
        })
        self.assertEqual(len(date_range.data['daily']), 1)
        self.assertEqual(date_range.data['daily'][0]['attendance_percentage'], 50.0)

    def test_leave_decision_notifications_are_private_and_can_be_marked_read(self):
        leave = LeaveRequest.objects.create(
            school_id=101,
            student=self.student,
            start_date='2026-12-07',
            end_date='2026-12-08',
            leave_type=LeaveRequest.LeaveType.PERSONAL,
            reason='Family emergency',
        )
        self.client.force_authenticate(user=self.admin)
        rejected = self.client.patch(
            f'/api/users/attendance/leaves/{leave.pk}/',
            {'status': 'REJECTED', 'review_remarks': 'Please contact the office.'},
            format='json',
        )
        self.assertEqual(rejected.status_code, status.HTTP_200_OK)

        self.client.force_authenticate(user=self.student)
        notifications = self.client.get('/api/users/attendance/notifications/')
        self.assertEqual(notifications.status_code, status.HTTP_200_OK)
        self.assertEqual(notifications.data['unread_count'], 1)
        self.assertIn('Please contact the office.', notifications.data['notifications'][0]['message'])
        notification_id = notifications.data['notifications'][0]['id']

        self.client.force_authenticate(user=self.other_school_student)
        private_detail = self.client.patch(
            f'/api/users/attendance/notifications/{notification_id}/',
            {},
            format='json',
        )
        self.assertEqual(private_detail.status_code, status.HTTP_404_NOT_FOUND)

        self.client.force_authenticate(user=self.student)
        marked_read = self.client.patch(
            f'/api/users/attendance/notifications/{notification_id}/',
            {},
            format='json',
        )
        self.assertEqual(marked_read.status_code, status.HTTP_200_OK)
        self.assertTrue(marked_read.data['is_read'])

    def test_approved_leave_does_not_overwrite_existing_attendance(self):
        leave = LeaveRequest.objects.create(
            school_id=101,
            student=self.student,
            start_date='2026-12-07',
            end_date='2026-12-08',
            leave_type=LeaveRequest.LeaveType.MEDICAL,
            reason='Medical appointment',
        )
        Attendance.objects.create(
            school_id=101,
            student=self.student,
            date='2026-12-07',
            status=Attendance.Status.PRESENT,
        )

        self.client.force_authenticate(user=self.teacher)
        response = self.client.patch(
            f'/api/users/attendance/leaves/{leave.pk}/',
            {'status': 'APPROVED'},
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            Attendance.objects.get(student=self.student, date='2026-12-07').status,
            Attendance.Status.PRESENT,
        )
        self.assertEqual(
            Attendance.objects.get(student=self.student, date='2026-12-08').status,
            Attendance.Status.MEDICAL,
        )

    def test_subject_analytics_and_pdf_report(self):
        d = self.datetime.date
        Attendance.objects.create(school_id=101, student=self.student, date=d(2026, 11, 10), status=Attendance.Status.PRESENT)

        self.client.force_authenticate(user=self.teacher)
        mark_subj = self.client.post('/api/users/attendance/subject/', {
            'subject_id': self.subject.id,
            'date': '2026-11-10',
            'records': [{'student_id': self.student.username, 'status': 'HALF_DAY'}],
        }, format='json')
        self.assertEqual(mark_subj.status_code, status.HTTP_200_OK)

        self.client.force_authenticate(user=self.student)
        analytics = self.client.get('/api/users/attendance/analytics/')
        self.assertEqual(analytics.status_code, status.HTTP_200_OK)
        self.assertEqual(len(analytics.data['monthly']), 1)
        self.assertEqual(len(analytics.data['weekly']), 1)
        self.assertEqual(analytics.data['subject_wise'][0]['subject_name'], 'Mathematics')
        self.assertEqual(analytics.data['subject_wise'][0]['attendance_percentage'], 50.0)

        pdf_res = self.client.get('/api/users/attendance/report/pdf/')
        self.assertEqual(pdf_res.status_code, status.HTTP_200_OK)
        self.assertEqual(pdf_res['Content-Type'], 'application/pdf')
        self.assertTrue(pdf_res.content.startswith(b'%PDF'))
