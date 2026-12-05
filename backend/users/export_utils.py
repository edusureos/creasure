import csv
import io
import datetime
from django.http import HttpResponse
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer


def export_to_csv(filename, headers, rows):
    response = HttpResponse(content_type='text/csv; charset=utf-8')
    response['Content-Disposition'] = f'attachment; filename="{filename}.csv"'
    response.write('\ufeff')  # UTF-8 BOM taaki Excel mein characters sahi khulein

    writer = csv.writer(response)
    writer.writerow(headers)
    for row in rows:
        writer.writerow(['' if val is None else val for val in row])
    return response


def export_to_excel(filename, sheet_title, headers, rows):
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = sheet_title[:31]

    header_fill = PatternFill(start_color="0A192F", end_color="0A192F", fill_type="solid")
    header_font = Font(color="FFFFFF", bold=True, size=11)

    ws.append(headers)
    for col_idx in range(1, len(headers) + 1):
        cell = ws.cell(row=1, column=col_idx)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="left", vertical="center")
    ws.row_dimensions[1].height = 24

    for row in rows:
        ws.append(['' if val is None else val for val in row])

    # Auto-adjust column widths
    for col_idx, header in enumerate(headers, start=1):
        max_len = len(str(header))
        for row in rows:
            val_len = len(str(row[col_idx - 1] or ''))
            if val_len > max_len:
                max_len = val_len
        ws.column_dimensions[get_column_letter(col_idx)].width = min(max_len + 5, 42)

    buffer = io.BytesIO()
    wb.save(buffer)
    buffer.seek(0)

    response = HttpResponse(
        buffer.getvalue(),
        content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    )
    response['Content-Disposition'] = f'attachment; filename="{filename}.xlsx"'
    return response


def export_to_pdf(filename, title, subtitle, headers, rows):
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=landscape(A4),
        leftMargin=24,
        rightMargin=24,
        topMargin=24,
        bottomMargin=24,
    )
    styles = getSampleStyleSheet()
    elements = [
        Paragraph(f"<b>{title}</b>", styles['Title']),
        Paragraph(subtitle, styles['Normal']),
        Spacer(1, 12),
    ]

    table_data = [headers] + [
        ['—' if (val is None or val == '') else str(val) for val in row]
        for row in rows
    ]
    if len(table_data) == 1:
        table_data.append(['No records found'] + [''] * (len(headers) - 1))

    table = Table(table_data, repeatRows=1)
    table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#0A192F')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 9),
        ('BOTTOMPADDING', (0, 0), (-1, 0), 8),
        ('TOPPADDING', (0, 0), (-1, 0), 8),
        ('FONTSIZE', (0, 1), (-1, -1), 8),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#F8FAFC')]),
        ('GRID', (0, 0), (-1, -1), 0.4, colors.HexColor('#CBD5E1')),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
    ]))
    elements.append(table)
    doc.build(elements)

    buffer.seek(0)
    response = HttpResponse(buffer.getvalue(), content_type='application/pdf')
    response['Content-Disposition'] = f'attachment; filename="{filename}.pdf"'
    return response


def export_student_attendance_report_pdf(
    filename,
    school_name,
    school_id,
    student_info,
    summary,
    streak,
    threshold,
    monthly_rows,
    subject_rows,
):
    """Generate a structured A4 PDF attendance report for an individual student."""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=32,
        rightMargin=32,
        topMargin=28,
        bottomMargin=28,
    )
    styles = getSampleStyleSheet()
    elements = [
        Paragraph(f"<b>{school_name}</b>", styles['Title']),
        Paragraph(
            f"School Code: {school_id} &nbsp;|&nbsp; Official Student Attendance Report",
            styles['Normal'],
        ),
        Spacer(1, 12),
    ]

    info_data = [
        ['Student Name:', student_info.get('name') or '—', 'Student ID:', student_info.get('student_id') or '—'],
        ['Class / Section:', student_info.get('class_label') or '—', 'Roll Number:', str(student_info.get('roll_number') or '—')],
        ['Report Period:', student_info.get('period') or 'All Recorded Dates', 'Generated On:', student_info.get('generated_on') or ''],
    ]
    info_table = Table(info_data, colWidths=[95, 170, 95, 165])
    info_table.setStyle(TableStyle([
        ('FONTNAME', (0, 0), (0, -1), 'Helvetica-Bold'),
        ('FONTNAME', (2, 0), (2, -1), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, -1), 9),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
        ('TOPPADDING', (0, 0), (-1, -1), 5),
        ('LINEBELOW', (0, -1), (-1, -1), 0.8, colors.HexColor('#CBD5E1')),
    ]))
    elements.append(info_table)
    elements.append(Spacer(1, 12))

    pct_label = f"{summary['attendance_percentage']}%" if summary.get('attendance_percentage') is not None else 'N/A'
    status_label = 'BLOCKED (Below Threshold)' if threshold.get('is_blocked') else 'ELIGIBLE / CLEAR'
    kpi_data = [
        ['Working Days', 'Present (incl. Late)', 'Absent', 'Medical', 'Attendance %'],
        [
            str(summary.get('total_days', 0)),
            str(summary.get('present_days', 0)),
            str(summary.get('absent_days', 0)),
            str(summary.get('medical_days', 0)),
            pct_label,
        ],
    ]
    kpi_table = Table(kpi_data, colWidths=[105, 115, 95, 95, 115])
    kpi_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#0A192F')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('FONTSIZE', (0, 0), (-1, -1), 9),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 7),
        ('TOPPADDING', (0, 0), (-1, -1), 7),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#CBD5E1')),
    ]))
    elements.append(kpi_table)
    elements.append(Spacer(1, 10))

    streak_data = [
        ['Current Streak', 'Longest Streak', 'Threshold Requirement', 'Eligibility Status'],
        [
            f"{streak.get('current_streak', 0)} day(s)",
            f"{streak.get('longest_streak', 0)} day(s)",
            f"{threshold.get('required_percentage', 0)}%",
            status_label,
        ],
    ]
    streak_table = Table(streak_data, colWidths=[115, 115, 130, 165])
    streak_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#1E293B')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('FONTSIZE', (0, 0), (-1, -1), 9),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
        ('TOPPADDING', (0, 0), (-1, -1), 6),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#CBD5E1')),
    ]))
    elements.append(streak_table)
    elements.append(Spacer(1, 14))

    elements.append(Paragraph("<b>Monthly Breakdown</b>", styles['Heading3']))
    m_data = [['Month', 'Working Days', 'Present', 'Absent', 'Medical', 'Attendance %']]
    if monthly_rows:
        for row in monthly_rows:
            m_data.append([
                row['label'],
                str(row['total_days']),
                str(row['present_days']),
                str(row['absent_days']),
                str(row['medical_days']),
                f"{row['attendance_percentage']}%" if row['attendance_percentage'] is not None else '—',
            ])
    else:
        m_data.append(['No monthly records found', '', '', '', '', ''])

    m_table = Table(m_data, colWidths=[125, 80, 80, 80, 80, 80], repeatRows=1)
    m_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#0A192F')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, -1), 8),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#F8FAFC')]),
        ('GRID', (0, 0), (-1, -1), 0.4, colors.HexColor('#CBD5E1')),
        ('ALIGN', (1, 0), (-1, -1), 'CENTER'),
    ]))
    elements.append(m_table)

    if subject_rows:
        elements.append(Spacer(1, 14))
        elements.append(Paragraph("<b>Subject-wise Breakdown</b>", styles['Heading3']))
        s_data = [['Subject', 'Code', 'Classes', 'Present', 'Absent', 'Attendance %']]
        for row in subject_rows:
            s_data.append([
                row['subject_name'],
                row.get('code') or '—',
                str(row['total_classes']),
                str(row['present_days']),
                str(row['absent_days']),
                f"{row['attendance_percentage']}%" if row['attendance_percentage'] is not None else '—',
            ])
        s_table = Table(s_data, colWidths=[175, 75, 65, 65, 65, 80], repeatRows=1)
        s_table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#0A192F')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, -1), 8),
            ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#F8FAFC')]),
            ('GRID', (0, 0), (-1, -1), 0.4, colors.HexColor('#CBD5E1')),
            ('ALIGN', (2, 0), (-1, -1), 'CENTER'),
        ]))
        elements.append(s_table)

    doc.build(elements)
    buffer.seek(0)
    response = HttpResponse(buffer.getvalue(), content_type='application/pdf')
    response['Content-Disposition'] = f'attachment; filename="{filename}.pdf"'
    return response