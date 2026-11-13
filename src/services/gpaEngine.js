/**
 * Automated GPA & Academic Standing Engine for Cavendish University
 */

function calculateGrade(score) {
  if (score === null || score === undefined || isNaN(score)) {
    return { grade: 'N/A', gradePoint: 0.0, remark: 'Incomplete' };
  }

  const s = parseFloat(score);
  if (s >= 80) return { grade: 'A', gradePoint: 5.0, remark: 'Excellent' };
  if (s >= 75) return { grade: 'B+', gradePoint: 4.5, remark: 'Very Good' };
  if (s >= 70) return { grade: 'B', gradePoint: 4.0, remark: 'Good' };
  if (s >= 65) return { grade: 'C+', gradePoint: 3.5, remark: 'Fairly Good' };
  if (s >= 60) return { grade: 'C', gradePoint: 3.0, remark: 'Pass' };
  if (s >= 55) return { grade: 'D+', gradePoint: 2.5, remark: 'Marginal Pass' };
  if (s >= 50) return { grade: 'D', gradePoint: 2.0, remark: 'Bare Pass' };
  return { grade: 'F', gradePoint: 0.0, remark: 'Fail' };
}

/**
 * Compute Semester GPA and Cumulative CGPA from enrollments
 * @param {Array} enrollments - List of enrollment objects with course & grade details
 */
function computeStudentGPA(enrollments) {
  // Group by semester
  const semesterMap = {};

  enrollments.forEach(en => {
    const sem = en.semester || 'Semester 1';
    if (!semesterMap[sem]) {
      semesterMap[sem] = [];
    }
    semesterMap[sem].push(en);
  });

  const semesterResults = [];
  let totalCumulativeCredits = 0;
  let totalCumulativeQualityPoints = 0;

  for (const [semester, courses] of Object.entries(semesterMap)) {
    let semCredits = 0;
    let semQualityPoints = 0;

    courses.forEach(c => {
      const credits = c.course ? c.course.credits : 3;
      const gp = c.gradePoint !== null && c.gradePoint !== undefined ? c.gradePoint : calculateGrade(c.finalScore).gradePoint;
      
      semCredits += credits;
      semQualityPoints += (credits * gp);
    });

    const gpa = semCredits > 0 ? (semQualityPoints / semCredits) : 0.0;
    
    totalCumulativeCredits += semCredits;
    totalCumulativeQualityPoints += semQualityPoints;

    semesterResults.push({
      semester,
      credits: semCredits,
      qualityPoints: semQualityPoints,
      gpa: parseFloat(gpa.toFixed(2)),
      courses: courses.map(c => ({
        code: c.course ? c.course.code : 'UNKNOWN',
        title: c.course ? c.course.title : 'Course Title',
        credits: c.course ? c.course.credits : 3,
        coursework: c.coursework,
        exam: c.exam,
        finalScore: c.finalScore,
        grade: c.grade || calculateGrade(c.finalScore).grade,
        gradePoint: c.gradePoint !== null && c.gradePoint !== undefined ? c.gradePoint : calculateGrade(c.finalScore).gradePoint
      }))
    });
  }

  const cgpa = totalCumulativeCredits > 0 
    ? (totalCumulativeQualityPoints / totalCumulativeCredits) 
    : 0.0;

  // Determine Academic Standing
  let standing = 'Normal Progress';
  if (cgpa < 2.0) {
    standing = 'Academic Probation';
  }

  // Check if multiple semesters are under 2.0
  const failingSemesters = semesterResults.filter(s => s.gpa < 2.0).length;
  if (failingSemesters >= 2) {
    standing = 'Discontinued';
  }

  return {
    semesterResults,
    totalCredits: totalCumulativeCredits,
    totalQualityPoints: totalCumulativeQualityPoints,
    cgpa: parseFloat(cgpa.toFixed(2)),
    academicStanding: standing
  };
}

module.exports = {
  calculateGrade,
  computeStudentGPA
};

