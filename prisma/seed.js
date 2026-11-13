const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Cavendish University database...');

  // Clean existing data
  await prisma.attendanceRecord.deleteMany();
  await prisma.attendanceSession.deleteMany();
  await prisma.enrollment.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.course.deleteMany();
  await prisma.lecturer.deleteMany();
  await prisma.student.deleteMany();
  await prisma.user.deleteMany();

  // Create Users
  const salt = await bcrypt.genSalt(10);
  const defaultPassword = await bcrypt.hash('Cavendish@2026', salt);

  const adminUser = await prisma.user.create({
    data: {
      email: 'admin@cavendish.ac.ug',
      passwordHash: defaultPassword,
      name: 'System Administrator',
      role: 'SUPER_ADMIN'
    }
  });

  const registrarUser = await prisma.user.create({
    data: {
      email: 'registrar@cavendish.ac.ug',
      passwordHash: defaultPassword,
      name: 'Academic Registrar',
      role: 'REGISTRAR'
    }
  });

  const financeUser = await prisma.user.create({
    data: {
      email: 'finance@cavendish.ac.ug',
      passwordHash: defaultPassword,
      name: 'Finance Officer',
      role: 'FINANCE'
    }
  });

  const lecturerUser1 = await prisma.user.create({
    data: {
      email: 'okello@cavendish.ac.ug',
      passwordHash: defaultPassword,
      name: 'Dr. James Okello',
      role: 'LECTURER'
    }
  });

  const lecturerUser2 = await prisma.user.create({
    data: {
      email: 'atim@cavendish.ac.ug',
      passwordHash: defaultPassword,
      name: 'Ms. Grace Atim',
      role: 'LECTURER'
    }
  });

  const studentUser1 = await prisma.user.create({
    data: {
      email: 'john.musoke@student.cavendish.ac.ug',
      passwordHash: defaultPassword,
      name: 'John Musoke',
      role: 'STUDENT'
    }
  });

  const studentUser2 = await prisma.user.create({
    data: {
      email: 'sarah.namono@student.cavendish.ac.ug',
      passwordHash: defaultPassword,
      name: 'Sarah Namono',
      role: 'STUDENT'
    }
  });

  // Create Lecturers
  const lecturer1 = await prisma.lecturer.create({
    data: {
      staffId: 'CU/LEC/001',
      name: 'Dr. James Okello',
      department: 'Computer Science & IT',
      userId: lecturerUser1.id
    }
  });

  const lecturer2 = await prisma.lecturer.create({
    data: {
      staffId: 'CU/LEC/002',
      name: 'Ms. Grace Atim',
      department: 'Computer Science & IT',
      userId: lecturerUser2.id
    }
  });

  // Create Courses
  const course1 = await prisma.course.create({
    data: {
      code: 'BIT212',
      title: 'System Analysis & Design',
      credits: 3,
      department: 'Faculty of Science & Tech',
      lecturerId: lecturer1.id
    }
  });

  const course2 = await prisma.course.create({
    data: {
      code: 'BIT213',
      title: 'Database Systems',
      credits: 4,
      department: 'Faculty of Science & Tech',
      lecturerId: lecturer2.id
    }
  });

  const course3 = await prisma.course.create({
    data: {
      code: 'BIT214',
      title: 'Web Application Development',
      credits: 3,
      department: 'Faculty of Science & Tech',
      lecturerId: lecturer1.id
    }
  });

  // Create Students
  const student1 = await prisma.student.create({
    data: {
      regNo: 'CU/BIT/2024/001',
      firstName: 'John',
      lastName: 'Musoke',
      email: 'john.musoke@student.cavendish.ac.ug',
      program: 'BIT',
      yearOfStudy: 2,
      status: 'Active',
      academicStanding: 'Normal Progress',
      userId: studentUser1.id
    }
  });

  const student2 = await prisma.student.create({
    data: {
      regNo: 'CU/BBA/2024/002',
      firstName: 'Sarah',
      lastName: 'Namono',
      email: 'sarah.namono@student.cavendish.ac.ug',
      program: 'BBA',
      yearOfStudy: 1,
      status: 'Active',
      academicStanding: 'Normal Progress',
      userId: studentUser2.id
    }
  });

  // Enrollments for Student 1
  // Course 1: Score 82 -> A (GP 5.0)
  await prisma.enrollment.create({
    data: {
      studentId: student1.id,
      courseId: course1.id,
      semester: 'Year 2 Sem 1',
      coursework: 28,
      exam: 54,
      finalScore: 82,
      grade: 'A',
      gradePoint: 5.0,
      status: 'Completed'
    }
  });

  // Course 2: Score 74 -> B (GP 4.0)
  await prisma.enrollment.create({
    data: {
      studentId: student1.id,
      courseId: course2.id,
      semester: 'Year 2 Sem 1',
      coursework: 24,
      exam: 50,
      finalScore: 74,
      grade: 'B',
      gradePoint: 4.0,
      status: 'Completed'
    }
  });

  // Course 3: Score 68 -> C+ (GP 3.5)
  await prisma.enrollment.create({
    data: {
      studentId: student1.id,
      courseId: course3.id,
      semester: 'Year 2 Sem 1',
      coursework: 22,
      exam: 46,
      finalScore: 68,
      grade: 'C+',
      gradePoint: 3.5,
      status: 'Completed'
    }
  });

  // Payments
  await prisma.payment.create({
    data: {
      reference: 'PAY-1715000001',
      studentId: student1.id,
      amount: 2300000,
      purpose: 'Tuition Fees - Semester 1',
      status: 'Completed'
    }
  });

  await prisma.payment.create({
    data: {
      reference: 'PAY-1715000002',
      studentId: student2.id,
      amount: 1500000,
      purpose: 'Tuition Fees - Semester 1',
      status: 'Completed'
    }
  });

  // Attendance Sessions & Records
  const session1 = await prisma.attendanceSession.create({
    data: {
      courseId: course1.id,
      lecturerId: lecturer1.id,
      topic: 'Context Diagrams & Data Flow Diagrams',
      token: 'SESSION-BIT212-001',
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
    }
  });

  await prisma.attendanceRecord.create({
    data: {
      sessionId: session1.id,
      studentId: student1.id,
      status: 'Present'
    }
  });

  // Audit Log Entry
  await prisma.auditLog.create({
    data: {
      userId: adminUser.id,
      userName: adminUser.name,
      userRole: adminUser.role,
      action: 'SYSTEM_INIT',
      entity: 'DATABASE',
      entityId: 'ROOT',
      newValue: JSON.stringify({ message: 'Initial database seeding completed successfully' }),
      ipAddress: '127.0.0.1'
    }
  });

  console.log('Seeding completed successfully!');
  console.log('Default credentials for all seeded accounts: Password = "Cavendish@2026"');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

