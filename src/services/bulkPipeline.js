const xlsx = require('xlsx');
const prisma = require('../config/db');
const { calculateGrade, computeStudentGPA } = require('./gpaEngine');
const bcrypt = require('bcryptjs');

/**
 * Parse an uploaded buffer (CSV or XLSX) into JSON array
 * @param {Buffer} buffer
 */
function parseFileBuffer(buffer) {
  const workbook = xlsx.read(buffer, { type: 'buffer' });
  const firstSheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[firstSheetName];
  return xlsx.utils.sheet_to_json(worksheet, { defval: '' });
}

/**
 * Validate Student Onboarding data before committing
 * @param {Array<Object>} rows
 */
async function validateStudentImport(rows) {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const existingRegNos = new Set((await prisma.student.findMany({ select: { regNo: true } })).map(s => s.regNo.toUpperCase()));
  const existingEmails = new Set((await prisma.student.findMany({ select: { email: true } })).map(s => s.email.toLowerCase()));

  const seenInFileRegNos = new Set();
  const seenInFileEmails = new Set();

  const preview = [];
  let validCount = 0;
  let invalidCount = 0;

  for (let i = 0; i < rows.length; i++) {
    const raw = rows[i];
    const errors = [];

    // Normalize keys (trim and case-insensitive)
    const row = {};
    for (const key of Object.keys(raw)) {
      row[key.trim().toLowerCase()] = String(raw[key]).trim();
    }

    const firstName = row.firstname || row['first name'] || '';
    const lastName = row.lastname || row['last name'] || '';
    const email = (row.email || '').toLowerCase();
    const program = (row.program || 'BIT').toUpperCase();
    const yearOfStudy = parseInt(row.yearofstudy || row.year || '1', 10);
    const regNo = (row.regno || row['student id'] || row.id || `CU/${program}/2026/${String(i + 1).padStart(3, '0')}`).toUpperCase();

    // Required checks
    if (!firstName) errors.push('Missing First Name');
    if (!lastName) errors.push('Missing Last Name');
    if (!email) {
      errors.push('Missing Email Address');
    } else if (!emailRegex.test(email)) {
      errors.push('Invalid Email Format');
    }

    // In-file duplicate checks
    if (seenInFileRegNos.has(regNo)) {
      errors.push(`Duplicate Registration Number in file (${regNo})`);
    } else {
      seenInFileRegNos.add(regNo);
    }

    if (seenInFileEmails.has(email)) {
      errors.push(`Duplicate Email in file (${email})`);
    } else if (email) {
      seenInFileEmails.add(email);
    }

    // Database duplicate checks
    if (existingRegNos.has(regNo)) {
      errors.push(`Registration Number already exists in database (${regNo})`);
    }
    if (existingEmails.has(email)) {
      errors.push(`Email already registered in database (${email})`);
    }

    const isValid = errors.length === 0;
    if (isValid) validCount++; else invalidCount++;

    preview.push({
      rowNumber: i + 1,
      data: {
        regNo,
        firstName,
        lastName,
        email,
        program,
        yearOfStudy: isNaN(yearOfStudy) ? 1 : yearOfStudy
      },
      isValid,
      errors
    });
  }

  return {
    totalRows: rows.length,
    validCount,
    invalidCount,
    canCommit: invalidCount === 0 && validCount > 0,
    preview
  };
}

/**
 * Atomically commit validated students into the database
 * @param {Array<Object>} validatedRows
 */
async function commitStudentImport(validatedRows) {
  const salt = await bcrypt.genSalt(10);
  const defaultPassword = await bcrypt.hash('Student@2026', salt);

  const results = await prisma.$transaction(async (tx) => {
    const createdStudents = [];

    for (const item of validatedRows) {
      const { regNo, firstName, lastName, email, program, yearOfStudy } = item.data;

      // Create linked user login
      const user = await tx.user.create({
        data: {
          email,
          passwordHash: defaultPassword,
          name: `${firstName} ${lastName}`,
          role: 'STUDENT'
        }
      });

      // Create student record
      const student = await tx.student.create({
        data: {
          regNo,
          firstName,
          lastName,
          email,
          program,
          yearOfStudy,
          status: 'Active',
          academicStanding: 'Normal Progress',
          userId: user.id
        }
      });

      createdStudents.push(student);
    }

    return createdStudents;
  });

  return {
    success: true,
    count: results.length,
    createdStudents: results
  };
}

/**
 * Validate Exam Results Bulk Upload
 * @param {Array<Object>} rows
 */
async function validateGradesImport(rows) {
  const allStudents = await prisma.student.findMany({ select: { id: true, regNo: true } });
  const studentMap = new Map(allStudents.map(s => [s.regNo.toUpperCase(), s.id]));

  const allCourses = await prisma.course.findMany({ select: { id: true, code: true, credits: true } });
  const courseMap = new Map(allCourses.map(c => [c.code.toUpperCase(), c]));

  const preview = [];
  let validCount = 0;
  let invalidCount = 0;

  for (let i = 0; i < rows.length; i++) {
    const raw = rows[i];
    const errors = [];

    const row = {};
    for (const key of Object.keys(raw)) {
      row[key.trim().toLowerCase()] = String(raw[key]).trim();
    }

    const regNo = (row.regno || row['student id'] || '').toUpperCase();
    const courseCode = (row.coursecode || row['course code'] || row.course || '').toUpperCase();
    const semester = row.semester || 'Year 1 Sem 1';
    const coursework = parseFloat(row.coursework || row.cw || '0');
    const exam = parseFloat(row.exam || '0');

    if (!regNo) errors.push('Missing Student Registration Number');
    else if (!studentMap.has(regNo)) errors.push(`Student Registration Number '${regNo}' not found in database`);

    if (!courseCode) errors.push('Missing Course Code');
    else if (!courseMap.has(courseCode)) errors.push(`Course Code '${courseCode}' not recognized`);

    if (isNaN(coursework) || coursework < 0 || coursework > 40) {
      errors.push('Coursework must be a number between 0 and 40');
    }

    if (isNaN(exam) || exam < 0 || exam > 70) {
      errors.push('Exam score must be a number between 0 and 70');
    }

    const finalScore = Math.min(100, Math.round((coursework + exam) * 10) / 10);
    const { grade, gradePoint } = calculateGrade(finalScore);

    const isValid = errors.length === 0;
    if (isValid) validCount++; else invalidCount++;

    preview.push({
      rowNumber: i + 1,
      data: {
        studentId: studentMap.get(regNo) || null,
        regNo,
        courseId: courseMap.has(courseCode) ? courseMap.get(courseCode).id : null,
        courseCode,
        semester,
        coursework,
        exam,
        finalScore,
        grade,
        gradePoint
      },
      isValid,
      errors
    });
  }

  return {
    totalRows: rows.length,
    validCount,
    invalidCount,
    canCommit: invalidCount === 0 && validCount > 0,
    preview
  };
}

/**
 * Atomically commit validated exam grades
 * @param {Array<Object>} validatedRows
 */
async function commitGradesImport(validatedRows) {
  const results = await prisma.$transaction(async (tx) => {
    const updatedEnrollments = [];

    for (const item of validatedRows) {
      const { studentId, courseId, semester, coursework, exam, finalScore, grade, gradePoint } = item.data;

      const record = await tx.enrollment.upsert({
        where: {
          studentId_courseId_semester: {
            studentId,
            courseId,
            semester
          }
        },
        update: {
          coursework,
          exam,
          finalScore,
          grade,
          gradePoint,
          status: 'Completed'
        },
        create: {
          studentId,
          courseId,
          semester,
          coursework,
          exam,
          finalScore,
          grade,
          gradePoint,
          status: 'Completed'
        }
      });

      updatedEnrollments.push(record);
    }

    return updatedEnrollments;
  });

  return {
    success: true,
    count: results.length,
    updatedEnrollments: results
  };
}

/**
 * Export data to Excel/CSV Buffer
 * @param {Array<Object>} data
 * @param {string} [sheetName]
 */
function exportToExcelBuffer(data, sheetName = 'Sheet1') {
  const worksheet = xlsx.utils.json_to_sheet(data);
  const workbook = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(workbook, worksheet, sheetName);
  return xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });
}

module.exports = {
  parseFileBuffer,
  validateStudentImport,
  commitStudentImport,
  validateGradesImport,
  commitGradesImport,
  exportToExcelBuffer
};

