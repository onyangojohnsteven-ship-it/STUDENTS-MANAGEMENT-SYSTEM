const express = require('express');
const multer = require('multer');
const prisma = require('../config/db');
const { authenticateToken, requireRoles, ROLES } = require('../middleware/auth');
const { logAudit } = require('../middleware/audit');
const {
  parseFileBuffer,
  validateStudentImport,
  commitStudentImport,
  validateGradesImport,
  commitGradesImport,
  exportToExcelBuffer
} = require('../services/bulkPipeline');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } }); // 10MB limit

// POST /api/import/students/validate - Pre-commit validation preview
router.post('/students/validate', authenticateToken, requireRoles(ROLES.REGISTRAR, ROLES.SUPER_ADMIN), upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please upload a CSV or Excel (.xlsx) file.' });
    }

    const rows = parseFileBuffer(req.file.buffer);
    if (!rows || rows.length === 0) {
      return res.status(400).json({ success: false, message: 'Uploaded file contains no rows.' });
    }

    const validation = await validateStudentImport(rows);

    res.json({
      success: true,
      filename: req.file.originalname,
      ...validation
    });
  } catch (err) {
    console.error('Validation import error:', err);
    res.status(500).json({ success: false, message: 'Failed to parse and validate file.' });
  }
});

// POST /api/import/students/commit - Atomic commit of validated rows
router.post('/students/commit', authenticateToken, requireRoles(ROLES.REGISTRAR, ROLES.SUPER_ADMIN), async (req, res) => {
  try {
    const { validatedRows } = req.body;

    if (!Array.isArray(validatedRows) || validatedRows.length === 0) {
      return res.status(400).json({ success: false, message: 'No valid rows provided for commit.' });
    }

    // Filter to only valid rows
    const rowsToCommit = validatedRows.filter(r => r.isValid);

    const result = await commitStudentImport(rowsToCommit);

    await logAudit({
      req,
      action: 'BULK_IMPORT',
      entity: 'STUDENT',
      entityId: `BATCH_${Date.now()}`,
      newValue: { count: result.count }
    });

    res.status(201).json({
      success: true,
      message: `Successfully onboarded ${result.count} students!`,
      result
    });
  } catch (err) {
    console.error('Commit import error:', err);
    res.status(500).json({ success: false, message: 'Failed to commit students batch.' });
  }
});

// POST /api/import/grades/validate - Pre-commit validation for grades
router.post('/grades/validate', authenticateToken, requireRoles(ROLES.LECTURER, ROLES.REGISTRAR, ROLES.SUPER_ADMIN), upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please upload a CSV or Excel (.xlsx) file.' });
    }

    const rows = parseFileBuffer(req.file.buffer);
    if (!rows || rows.length === 0) {
      return res.status(400).json({ success: false, message: 'Uploaded file contains no rows.' });
    }

    const validation = await validateGradesImport(rows);

    res.json({
      success: true,
      filename: req.file.originalname,
      ...validation
    });
  } catch (err) {
    console.error('Grade validate error:', err);
    res.status(500).json({ success: false, message: 'Failed to parse and validate exam results.' });
  }
});

// POST /api/import/grades/commit - Commit validated grades
router.post('/grades/commit', authenticateToken, requireRoles(ROLES.LECTURER, ROLES.REGISTRAR, ROLES.SUPER_ADMIN), async (req, res) => {
  try {
    const { validatedRows } = req.body;

    if (!Array.isArray(validatedRows) || validatedRows.length === 0) {
      return res.status(400).json({ success: false, message: 'No valid rows provided.' });
    }

    const rowsToCommit = validatedRows.filter(r => r.isValid);
    const result = await commitGradesImport(rowsToCommit);

    await logAudit({
      req,
      action: 'BULK_IMPORT',
      entity: 'GRADE',
      entityId: `BATCH_GRADES_${Date.now()}`,
      newValue: { count: result.count }
    });

    res.status(201).json({
      success: true,
      message: `Successfully committed ${result.count} exam results!`,
      result
    });
  } catch (err) {
    console.error('Commit grades error:', err);
    res.status(500).json({ success: false, message: 'Failed to commit exam results batch.' });
  }
});

// GET /api/export/students - Download complete student directory Excel file
router.get('/students/export', authenticateToken, async (req, res) => {
  try {
    const students = await prisma.student.findMany({
      include: {
        enrollments: { include: { course: true } },
        payments: true
      },
      orderBy: { regNo: 'asc' }
    });

    const exportData = students.map(s => ({
      'Registration Number': s.regNo,
      'First Name': s.firstName,
      'Last Name': s.lastName,
      'Email': s.email,
      'Program': s.program,
      'Year of Study': s.yearOfStudy,
      'Status': s.status,
      'Academic Standing': s.academicStanding,
      'Total Fees Paid (UGX)': s.payments.reduce((sum, p) => sum + p.amount, 0),
      'Registration Date': s.createdAt.toISOString().split('T')[0]
    }));

    const buffer = exportToExcelBuffer(exportData, 'Students Directory');

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Cavendish_Students_Directory.xlsx"');
    res.send(buffer);
  } catch (err) {
    console.error('Export error:', err);
    res.status(500).json({ success: false, message: 'Failed to export students.' });
  }
});

module.exports = router;

