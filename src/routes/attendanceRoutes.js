const express = require('express');
const prisma = require('../config/db');
const { authenticateToken, requireRoles, ROLES } = require('../middleware/auth');
const { logAudit } = require('../middleware/audit');
const {
  createAttendanceSession,
  processScanAttendance,
  getAttendanceAnalyticsAndAlerts
} = require('../services/qrAttendance');

const router = express.Router();

// POST /api/attendance/session/create - Lecturer generates dynamic QR Session
router.post('/session/create', authenticateToken, requireRoles(ROLES.LECTURER, ROLES.REGISTRAR, ROLES.SUPER_ADMIN), async (req, res) => {
  try {
    const { courseId, topic, durationMinutes } = req.body;

    if (!courseId) {
      return res.status(400).json({ success: false, message: 'Course ID is required.' });
    }

    const result = await createAttendanceSession({
      courseId,
      lecturerId: req.user.lecturerId || null,
      topic: topic || 'Class Lecture Session',
      durationMinutes: durationMinutes ? parseInt(durationMinutes, 10) : 15
    });

    await logAudit({
      req,
      action: 'QR_SESSION_CREATE',
      entity: 'ATTENDANCE_SESSION',
      entityId: result.session.id,
      newValue: { course: result.session.course.code, expiresAt: result.expiresAt }
    });

    res.status(201).json({
      success: true,
      message: 'Dynamic QR attendance session generated successfully!',
      session: result.session,
      qrDataUrl: result.qrDataUrl,
      expiresAt: result.expiresAt
    });
  } catch (err) {
    console.error('Create QR session error:', err);
    res.status(500).json({ success: false, message: 'Failed to create attendance session.' });
  }
});

// POST /api/attendance/scan - Mobile student QR scan endpoint
router.post('/scan', authenticateToken, async (req, res) => {
  try {
    const { token, studentId } = req.body;

    // Default to currently logged-in student if not explicitly specified by proctor
    const targetStudentId = req.user.role === ROLES.STUDENT ? req.user.studentId : (studentId || req.user.studentId);

    if (!token) {
      return res.status(400).json({ success: false, message: 'QR Code session token is required.' });
    }

    if (!targetStudentId) {
      return res.status(400).json({ success: false, message: 'Student ID could not be identified.' });
    }

    const scanResult = await processScanAttendance({
      token: token.trim(),
      studentId: targetStudentId
    });

    await logAudit({
      req,
      action: 'ATTENDANCE_SCAN',
      entity: 'ATTENDANCE',
      entityId: targetStudentId,
      newValue: { course: scanResult.course.code, status: 'Present' }
    });

    res.json({
      success: true,
      ...scanResult
    });
  } catch (err) {
    console.error('Scan attendance error:', err);
    res.status(400).json({ success: false, message: err.message || 'Failed to process attendance scan.' });
  }
});

// GET /api/attendance/alerts - Low Attendance Alerts (< 75%)
router.get('/alerts', authenticateToken, requireRoles(ROLES.LECTURER, ROLES.REGISTRAR, ROLES.SUPER_ADMIN), async (req, res) => {
  try {
    const { courseId } = req.query;
    const analytics = await getAttendanceAnalyticsAndAlerts(courseId || null);

    res.json({
      success: true,
      ...analytics
    });
  } catch (err) {
    console.error('Attendance alerts error:', err);
    res.status(500).json({ success: false, message: 'Failed to evaluate attendance alerts.' });
  }
});

// GET /api/attendance/sessions - List active attendance sessions
router.get('/sessions', authenticateToken, async (req, res) => {
  try {
    const sessions = await prisma.attendanceSession.findMany({
      include: {
        course: true,
        _count: { select: { records: true } }
      },
      orderBy: { sessionDate: 'desc' },
      take: 20
    });

    res.json({ success: true, count: sessions.length, sessions });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch sessions.' });
  }
});

module.exports = router;

