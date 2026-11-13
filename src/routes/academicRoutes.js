const express = require('express');
const { generateTranscriptPDF } = require('../services/transcriptPdf');
const prisma = require('../config/db');
const { authenticateToken, requireRoles, ROLES } = require('../middleware/auth');
const { logAudit } = require('../middleware/audit');
const { calculateGrade, computeStudentGPA } = require('../services/gpaEngine');

const router = express.Router();

// GET /api/academic/courses - List courses
router.get('/courses', authenticateToken, async (req, res) => {
  try {
    const courses = await prisma.course.findMany({
      include: {
        lecturer: true,
        _count: {
          select: { enrollments: true, sessions: true }
        }
      },
      orderBy: { code: 'asc' }
    });

    res.json({ success: true, count: courses.length, courses });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch courses.' });
  }
});

// POST /api/academic/enroll - Enroll a student in a course
router.post('/enroll', authenticateToken, requireRoles(ROLES.REGISTRAR, ROLES.SUPER_ADMIN, ROLES.STUDENT), async (req, res) => {
  try {
    const { studentId, courseId, semester } = req.body;

    const targetStudentId = req.user.role === ROLES.STUDENT ? req.user.studentId : studentId;

    if (!targetStudentId || !courseId) {
      return res.status(400).json({ success: false, message: 'Student ID and Course ID are required.' });
    }

    const currentSemester = semester || 'Year 1 Sem 1';

    // Check if already enrolled
    const existing = await prisma.enrollment.findUnique({
      where: {
        studentId_courseId_semester: {
          studentId: targetStudentId,
          courseId,
          semester: currentSemester
        }
      }
    });

    if (existing) {
      return res.status(409).json({ success: false, message: 'Student is already enrolled in this course for this semester.' });
    }

    const enrollment = await prisma.enrollment.create({
      data: {
        studentId: targetStudentId,
        courseId,
        semester: currentSemester,
        status: 'Enrolled'
      },
      include: { course: true, student: true }
    });

    await logAudit({
      req,
      action: 'COURSE_ENROLL',
      entity: 'ENROLLMENT',
      entityId: enrollment.id,
      newValue: { studentReg: enrollment.student.regNo, courseCode: enrollment.course.code, semester: currentSemester }
    });

    res.status(201).json({ success: true, message: 'Enrollment successful!', enrollment });
  } catch (err) {
    console.error('Enrollment error:', err);
    res.status(500).json({ success: false, message: 'Failed to enroll student.' });
  }
});

// POST /api/academic/grades - Enter or update grades (Audited!)
router.post('/grades', authenticateToken, requireRoles(ROLES.LECTURER, ROLES.REGISTRAR, ROLES.SUPER_ADMIN), async (req, res) => {
  try {
    const { studentId, courseId, semester, coursework, exam } = req.body;

    if (!studentId || !courseId) {
      return res.status(400).json({ success: false, message: 'Student ID and Course ID are required.' });
    }

    const cw = parseFloat(coursework) || 0;
    const ex = parseFloat(exam) || 0;

    if (cw < 0 || cw > 40 || ex < 0 || ex > 70) {
      return res.status(400).json({ success: false, message: 'Coursework must be 0-40, Exam must be 0-70.' });
    }

    const finalScore = Math.min(100, Math.round((cw + ex) * 10) / 10);
    const { grade, gradePoint } = calculateGrade(finalScore);

    const targetSemester = semester || 'Year 1 Sem 1';

    // Retrieve previous value for immutable audit log
    const previous = await prisma.enrollment.findUnique({
      where: {
        studentId_courseId_semester: {
          studentId,
          courseId,
          semester: targetSemester
        }
      }
    });

    const updated = await prisma.enrollment.upsert({
      where: {
        studentId_courseId_semester: {
          studentId,
          courseId,
          semester: targetSemester
        }
      },
      update: {
        coursework: cw,
        exam: ex,
        finalScore,
        grade,
        gradePoint,
        status: 'Completed'
      },
      create: {
        studentId,
        courseId,
        semester: targetSemester,
        coursework: cw,
        exam: ex,
        finalScore,
        grade,
        gradePoint,
        status: 'Completed'
      },
      include: {
        student: true,
        course: true
      }
    });

    // Recompute student CGPA and Academic Standing
    const allStudentEnrollments = await prisma.enrollment.findMany({
      where: { studentId },
      include: { course: true }
    });
    const { cgpa, academicStanding } = computeStudentGPA(allStudentEnrollments);

    await prisma.student.update({
      where: { id: studentId },
      data: { academicStanding }
    });

    // Immutable Audit Log
    await logAudit({
      req,
      action: previous ? 'UPDATE' : 'CREATE',
      entity: 'GRADE',
      entityId: updated.id,
      oldValue: previous ? { coursework: previous.coursework, exam: previous.exam, grade: previous.grade } : null,
      newValue: {
        student: updated.student.regNo,
        course: updated.course.code,
        coursework: cw,
        exam: ex,
        finalScore,
        grade,
        gradePoint,
        newCgpa: cgpa,
        newStanding: academicStanding
      }
    });

    res.json({
      success: true,
      message: 'Grade recorded and student academic standing updated!',
      gradeRecord: updated,
      newStanding: academicStanding,
      cgpa
    });
  } catch (err) {
    console.error('Record grade error:', err);
    res.status(500).json({ success: false, message: 'Failed to record grade.' });
  }
});

// GET /api/academic/transcript/:studentId - Generate PDF transcript
router.get('/transcript/:studentId', authenticateToken, async (req, res) => {
  try {
    const { studentId } = req.params;
    const student = await prisma.student.findUnique({
      where: { id: studentId },
      include: { enrollments: { include: { course: true } } }
    });
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }
    // Set PDF headers
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${student.regNo}_transcript.pdf"`);
    await generateTranscriptPDF(student, res);
  } catch (err) {
    console.error('Transcript error:', err);
    res.status(500).json({ success: false, message: 'Failed to generate transcript.' });
  }
});

module.exports = router;
