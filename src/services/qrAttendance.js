const crypto = require('crypto');
const QRCode = require('qrcode');
const prisma = require('../config/db');

/**
 * Generate a dynamic cryptographic session token and QR Code
 * @param {Object} params
 * @param {string} params.courseId
 * @param {string} [params.lecturerId]
 * @param {string} [params.topic]
 * @param {number} [params.durationMinutes] - Session validity (default 15 mins)
 */
async function createAttendanceSession({ courseId, lecturerId, topic = 'Class Lecture', durationMinutes = 15 }) {
  const expiresAt = new Date(Date.now() + durationMinutes * 60 * 1000);
  
  // Cryptographically random secure token
  const rawToken = `${courseId}:${Date.now()}:${crypto.randomBytes(16).toString('hex')}`;
  const token = crypto.createHash('sha256').update(rawToken).digest('hex');

  const session = await prisma.attendanceSession.create({
    data: {
      courseId,
      lecturerId,
      topic,
      token,
      expiresAt,
      isActive: true
    },
    include: {
      course: true
    }
  });

  // Generate QR code Data URL (embeddable directly into HTML <img>)
  // Payload encoded in QR can be a scan URL or raw token
  const qrPayload = JSON.stringify({
    sessionId: session.id,
    courseCode: session.course.code,
    token: session.token,
    expiresAt: session.expiresAt.toISOString()
  });

  const qrDataUrl = await QRCode.toDataURL(qrPayload, {
    errorCorrectionLevel: 'H',
    margin: 2,
    width: 320,
    color: {
      dark: '#0f172a',
      light: '#ffffff'
    }
  });

  return {
    session,
    qrDataUrl,
    expiresAt: session.expiresAt
  };
}

/**
 * Process a student's QR scan
 * @param {Object} params
 * @param {string} params.token - The token scanned from the QR code
 * @param {string} params.studentId - Student attempting to register presence
 */
async function processScanAttendance({ token, studentId }) {
  // 1. Find session by token
  const session = await prisma.attendanceSession.findUnique({
    where: { token },
    include: { course: true }
  });

  if (!session) {
    throw new Error('Invalid attendance QR code. Session not found.');
  }

  // 2. Check if expired
  if (new Date() > new Date(session.expiresAt) || !session.isActive) {
    throw new Error('This attendance session has expired or been closed by the lecturer.');
  }

  // 3. Check student enrollment in the course
  const enrollment = await prisma.enrollment.findFirst({
    where: {
      studentId,
      courseId: session.courseId
    }
  });

  if (!enrollment) {
    throw new Error(`Student is not enrolled in ${session.course.code} - ${session.course.title}.`);
  }

  // 4. Check for duplicate scan
  const existingRecord = await prisma.attendanceRecord.findUnique({
    where: {
      sessionId_studentId: {
        sessionId: session.id,
        studentId
      }
    }
  });

  if (existingRecord) {
    return {
      alreadyMarked: true,
      message: 'Attendance was already recorded for this session.',
      scannedAt: existingRecord.scannedAt,
      course: session.course
    };
  }

  // 5. Record attendance
  const record = await prisma.attendanceRecord.create({
    data: {
      sessionId: session.id,
      studentId,
      status: 'Present'
    },
    include: {
      student: true
    }
  });

  return {
    alreadyMarked: false,
    message: `Attendance confirmed for ${record.student.firstName} ${record.student.lastName}!`,
    course: session.course,
    scannedAt: record.scannedAt
  };
}

/**
 * Calculate attendance rates and detect low attendance (<75%)
 * @param {string} [courseId] - Optional filter by specific course
 */
async function getAttendanceAnalyticsAndAlerts(courseId = null) {
  // Find all courses or specific course
  const courseFilter = courseId ? { id: courseId } : {};
  const courses = await prisma.course.findMany({
    where: courseFilter,
    include: {
      sessions: {
        include: {
          records: true
        }
      },
      enrollments: {
        include: {
          student: true
        }
      }
    }
  });

  const alerts = [];
  const courseStats = [];

  for (const course of courses) {
    const totalSessions = course.sessions.length;
    if (totalSessions === 0) continue;

    for (const enrollment of course.enrollments) {
      const student = enrollment.student;
      
      // Count sessions attended
      const attendedCount = course.sessions.reduce((count, session) => {
        const attended = session.records.some(r => r.studentId === student.id && r.status === 'Present');
        return count + (attended ? 1 : 0);
      }, 0);

      const attendanceRate = totalSessions > 0 ? ((attendedCount / totalSessions) * 100) : 100;
      const roundedRate = parseFloat(attendanceRate.toFixed(1));

      if (roundedRate < 75.0) {
        alerts.push({
          studentId: student.id,
          regNo: student.regNo,
          studentName: `${student.firstName} ${student.lastName}`,
          email: student.email,
          program: student.program,
          courseCode: course.code,
          courseTitle: course.title,
          totalSessions,
          attendedSessions: attendedCount,
          missedSessions: totalSessions - attendedCount,
          attendanceRate: roundedRate,
          status: 'CRITICAL_LOW_ATTENDANCE',
          actionRequired: 'Exam Permit Blocked (Requires Dean Clearance)'
        });
      }
    }

    courseStats.push({
      courseCode: course.code,
      courseTitle: course.title,
      totalSessions,
      totalEnrolled: course.enrollments.length
    });
  }

  return {
    threshold: 75.0,
    totalAlerts: alerts.length,
    alerts,
    courseStats
  };
}

module.exports = {
  createAttendanceSession,
  processScanAttendance,
  getAttendanceAnalyticsAndAlerts
};

