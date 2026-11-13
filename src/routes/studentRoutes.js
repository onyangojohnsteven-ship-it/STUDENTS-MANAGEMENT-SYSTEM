const express = require('express');
const bcrypt = require('bcryptjs');
const prisma = require('../config/db');
const { authenticateToken, requireRoles, ROLES } = require('../middleware/auth');
const { logAudit } = require('../middleware/audit');
const { computeStudentGPA } = require('../services/gpaEngine');
const { generateTranscriptPDF } = require('../services/transcriptPdf');

const router = express.Router();

// GET /api/students - List all students
router.get('/', authenticateToken, async (req, res) => {
  try {
    const { search, program } = req.query;

    const where = {};
    if (program) where.program = program;
    if (search) {
      where.OR = [
        { regNo: { contains: search } },
        { firstName: { contains: search } },
        { lastName: { contains: search } },
        { email: { contains: search } }
      ];
    }

    const students = await prisma.student.findMany({
      where,
      include: {
        enrollments: {
          include: { course: true }
        },
        payments: true
      },
      orderBy: { createdAt: 'desc' }
    });

    // Attach computed GPA and balance
    const enriched = students.map(s => {
      const gpaData = computeStudentGPA(s.enrollments);
      const totalPaid = s.payments.reduce((sum, p) => sum + p.amount, 0);
      const feeBalance = Math.max(0, 3500000 - totalPaid);

      return {
        id: s.id,
        regNo: s.regNo,
        firstName: s.firstName,
        lastName: s.lastName,
        fullName: `${s.firstName} ${s.lastName}`,
        email: s.email,
        program: s.program,
        yearOfStudy: s.yearOfStudy,
        status: s.status,
        academicStanding: gpaData.academicStanding,
        cgpa: gpaData.cgpa,
        feeBalance,
        totalPaid
      };
    });

    res.json({ success: true, count: enriched.length, students: enriched });
  } catch (err) {
    console.error('Fetch students error:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch students list.' });
  }
});

// GET /api/students/:id - Single student details
router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    // Authorization check: Students can only view their own record unless staff
    if (req.user.role === ROLES.STUDENT && req.user.studentId !== id) {
      return res.status(403).json({ success: false, message: 'Access denied. You can only view your own student record.' });
    }

    const student = await prisma.student.findUnique({
      where: { id },
      include: {
        enrollments: {
          include: { course: true }
        },
        payments: true,
        attendance: {
          include: {
            session: {
              include: { course: true }
            }
          }
        }
      }
    });

    if (!student) {
      return res.status(404).json({ success: false, message: 'Student record not found.' });
    }

    const gpaData = computeStudentGPA(student.enrollments);
    const totalPaid = student.payments.reduce((sum, p) => sum + p.amount, 0);
    const balance = Math.max(0, 3500000 - totalPaid);

    res.json({
      success: true,
      student: {
        ...student,
        gpaData,
        financialSummary: {
          expectedTuition: 3500000,
          totalPaid,
          balance
        }
      }
    });
  } catch (err) {
    console.error('Fetch single student error:', err);
    res.status(500).json({ success: false, message: 'Failed to retrieve student record.' });
  }
});

// POST /api/students - Register new student
router.post('/', authenticateToken, requireRoles(ROLES.REGISTRAR, ROLES.SUPER_ADMIN), async (req, res) => {
  try {
    const { firstName, lastName, email, program, yearOfStudy } = req.body;

    if (!firstName || !lastName || !email || !program) {
      return res.status(400).json({ success: false, message: 'Please provide all required fields.' });
    }

    // Check duplicate email
    const existing = await prisma.student.findUnique({ where: { email: email.toLowerCase().trim() } });
    if (existing) {
      return res.status(409).json({ success: false, message: `Email '${email}' is already registered.` });
    }

    // Count students for auto-generating Registration Number
    const count = await prisma.student.count();
    const currentYear = new Date().getFullYear();
    const regNo = `CU/${program}/${currentYear}/${String(count + 1).padStart(3, '0')}`;

    // Create user login account with default password
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash('Student@2026', salt);

    const user = await prisma.user.create({
      data: {
        email: email.toLowerCase().trim(),
        name: `${firstName} ${lastName}`,
        passwordHash,
        role: ROLES.STUDENT
      }
    });

    const student = await prisma.student.create({
      data: {
        regNo,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.toLowerCase().trim(),
        program,
        yearOfStudy: parseInt(yearOfStudy, 10) || 1,
        status: 'Active',
        academicStanding: 'Normal Progress',
        userId: user.id
      }
    });

    await logAudit({
      req,
      action: 'CREATE',
      entity: 'STUDENT',
      entityId: student.id,
      newValue: { regNo: student.regNo, name: `${firstName} ${lastName}`, program }
    });

    res.status(201).json({
      success: true,
      message: 'Student registered successfully!',
      student
    });
  } catch (err) {
    console.error('Create student error:', err);
    res.status(500).json({ success: false, message: 'Failed to register student.' });
  }
});

// GET /api/students/:id/transcript - Download official PDF Transcript
router.get('/:id/transcript', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    // Check student permissions
    if (req.user.role === ROLES.STUDENT && req.user.studentId !== id) {
      return res.status(403).json({ success: false, message: 'Unauthorized transcript request.' });
    }

    const student = await prisma.student.findUnique({
      where: { id },
      include: {
        enrollments: {
          include: { course: true }
        }
      }
    });

    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="Transcript_${student.regNo.replace(/\//g, '_')}.pdf"`);

    await generateTranscriptPDF(student, res);

    await logAudit({
      req,
      action: 'TRANSCRIPT_DOWNLOAD',
      entity: 'STUDENT',
      entityId: student.id,
      newValue: { regNo: student.regNo }
    });
  } catch (err) {
    console.error('Transcript generation error:', err);
    if (!res.headersSent) {
      res.status(500).json({ success: false, message: 'Failed to generate academic transcript.' });
    }
  }
});

module.exports = router;

