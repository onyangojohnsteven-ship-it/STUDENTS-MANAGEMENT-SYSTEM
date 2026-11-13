const prisma = require('../config/db');

async function getDashboardAnalytics() {
  // 1. KPI Counts
  const totalStudents = await prisma.student.count();
  const totalCourses = await prisma.course.count();
  
  const payments = await prisma.payment.findMany({ select: { amount: true, paidAt: true } });
  const totalRevenue = payments.reduce((sum, p) => sum + p.amount, 0);
  const expectedRevenue = totalStudents * 3500000; // Flat UGX 3.5M benchmark

  // 2. Pass / Fail Rates
  const enrollments = await prisma.enrollment.findMany({
    where: { grade: { not: null } },
    select: { grade: true, gradePoint: true, courseId: true, course: { select: { code: true } } }
  });

  const totalGraded = enrollments.length;
  const passedCount = enrollments.filter(e => e.grade !== 'F').length;
  const overallPassRate = totalGraded > 0 ? parseFloat(((passedCount / totalGraded) * 100).toFixed(1)) : 100.0;

  // Grade Distribution Counts
  const gradeDistribution = {
    'A (80-100%)': 0,
    'B+ (75-79%)': 0,
    'B (70-74%)': 0,
    'C+ (65-69%)': 0,
    'C (60-64%)': 0,
    'D+ (55-59%)': 0,
    'D (50-54%)': 0,
    'F (<50%)': 0
  };

  enrollments.forEach(e => {
    if (e.grade === 'A') gradeDistribution['A (80-100%)']++;
    else if (e.grade === 'B+') gradeDistribution['B+ (75-79%)']++;
    else if (e.grade === 'B') gradeDistribution['B (70-74%)']++;
    else if (e.grade === 'C+') gradeDistribution['C+ (65-69%)']++;
    else if (e.grade === 'C') gradeDistribution['C (60-64%)']++;
    else if (e.grade === 'D+') gradeDistribution['D+ (55-59%)']++;
    else if (e.grade === 'D') gradeDistribution['D (50-54%)']++;
    else if (e.grade === 'F') gradeDistribution['F (<50%)']++;
  });

  // 3. Program Enrollment Distribution
  const students = await prisma.student.findMany({ select: { program: true } });
  const programDistribution = {};
  students.forEach(s => {
    programDistribution[s.program] = (programDistribution[s.program] || 0) + 1;
  });

  // 4. Attendance Risk Cohorts
  const sessions = await prisma.attendanceSession.findMany({
    include: { records: true, course: true }
  });

  let safeAttendance = 0;
  let moderateAttendance = 0;
  let criticalAttendance = 0;

  if (students.length > 0 && sessions.length > 0) {
    for (const student of students) {
      // Calculate individual attendance across sessions
      const totalSessions = sessions.length;
      const attended = sessions.filter(s => s.records.some(r => r.studentId === student.id)).length;
      const rate = totalSessions > 0 ? (attended / totalSessions) * 100 : 100;

      if (rate >= 85) safeAttendance++;
      else if (rate >= 75) moderateAttendance++;
      else criticalAttendance++;
    }
  } else {
    safeAttendance = students.length;
  }

  return {
    kpis: {
      totalStudents,
      totalCourses,
      totalRevenue,
      expectedRevenue,
      collectionRate: expectedRevenue > 0 ? parseFloat(((totalRevenue / expectedRevenue) * 100).toFixed(1)) : 0,
      overallPassRate
    },
    gradeDistribution,
    programDistribution,
    attendanceCohorts: {
      'Good (>85%)': safeAttendance,
      'Moderate (75-84%)': moderateAttendance,
      'Critical At-Risk (<75%)': criticalAttendance
    }
  };
}

module.exports = {
  getDashboardAnalytics
};

