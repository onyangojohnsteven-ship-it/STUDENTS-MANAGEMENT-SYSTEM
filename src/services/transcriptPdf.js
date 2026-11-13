const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const { computeStudentGPA } = require('./gpaEngine');

/**
 * Generate official Cavendish University Academic Transcript PDF
 * @param {Object} student - Student record with enrollments and course details
 * @param {WritableStream} outputStream - Stream to pipe PDF bytes into
 */
async function generateTranscriptPDF(student, outputStream) {
  const gpaData = computeStudentGPA(student.enrollments || []);
  
  // Generate verification QR Code as PNG buffer
  const verificationUrl = `https://portal.cavendish.ac.ug/verify/transcript?reg=${encodeURIComponent(student.regNo)}&cgpa=${gpaData.cgpa}&ts=${Date.now()}`;
  const qrBuffer = await QRCode.toBuffer(verificationUrl, {
    width: 90,
    margin: 1,
    color: {
      dark: '#1e293b',
      light: '#ffffff'
    }
  });

  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 36, bottom: 36, left: 36, right: 36 },
    info: {
      Title: `Academic Transcript - ${student.regNo}`,
      Author: 'Cavendish University Uganda',
      Subject: 'Official Student Academic Transcript'
    }
  });

  doc.pipe(outputStream);

  // Background subtle border
  doc.rect(20, 20, doc.page.width - 40, doc.page.height - 40)
     .lineWidth(1.5)
     .strokeColor('#2563eb')
     .stroke();

  doc.rect(24, 24, doc.page.width - 48, doc.page.height - 48)
     .lineWidth(0.5)
     .strokeColor('#94a3b8')
     .stroke();

  // Header Banner
  doc.fillColor('#1e3a8a')
     .fontSize(18)
     .font('Helvetica-Bold')
     .text('CAVENDISH UNIVERSITY UGANDA', { align: 'center' });

  doc.fillColor('#475569')
     .fontSize(10)
     .font('Helvetica')
     .text('P.O. Box 33145, Ggaba Road, Kansanga, Kampala - Uganda', { align: 'center' })
     .text('OFFICE OF THE ACADEMIC REGISTRAR', { align: 'center' });

  doc.moveDown(0.5);
  doc.fillColor('#0f172a')
     .fontSize(13)
     .font('Helvetica-Bold')
     .text('OFFICIAL ACADEMIC TRANSCRIPT', { align: 'center', underline: true });

  doc.moveDown(0.8);

  // Student Bio Section Box
  const startY = doc.y;
  doc.rect(36, startY, doc.page.width - 72, 70)
     .fillColor('#f8fafc')
     .fill()
     .strokeColor('#cbd5e1')
     .stroke();

  doc.fillColor('#1e293b')
     .fontSize(9.5)
     .font('Helvetica');

  // Left Column
  doc.text(`Student Name: `, 48, startY + 10, { continued: true })
     .font('Helvetica-Bold').text(`${student.firstName} ${student.lastName}`);

  doc.font('Helvetica').text(`Registration No: `, 48, startY + 28, { continued: true })
     .font('Helvetica-Bold').text(student.regNo);

  doc.font('Helvetica').text(`Program: `, 48, startY + 46, { continued: true })
     .font('Helvetica-Bold').text(`${student.program} (Year ${student.yearOfStudy})`);

  // Right Column
  doc.font('Helvetica').text(`Cumulative CGPA: `, 320, startY + 10, { continued: true })
     .font('Helvetica-Bold').fillColor(gpaData.cgpa >= 2.0 ? '#16a34a' : '#dc2626')
     .text(`${gpaData.cgpa.toFixed(2)} / 5.00`);

  doc.fillColor('#1e293b')
     .font('Helvetica').text(`Academic Standing: `, 320, startY + 28, { continued: true })
     .font('Helvetica-Bold').text(gpaData.academicStanding);

  doc.font('Helvetica').text(`Date Issued: `, 320, startY + 46, { continued: true })
     .font('Helvetica-Bold').text(new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }));

  doc.y = startY + 82;

  // Render Semester Tables
  gpaData.semesterResults.forEach((sem) => {
    // Check if new page is needed
    if (doc.y > doc.page.height - 180) {
      doc.addPage();
      doc.y = 40;
    }

    doc.fillColor('#1e3a8a')
       .fontSize(10.5)
       .font('Helvetica-Bold')
       .text(sem.semester.toUpperCase(), 36, doc.y);

    doc.moveDown(0.2);

    // Table Header
    const tableTop = doc.y;
    doc.rect(36, tableTop, doc.page.width - 72, 18)
       .fillColor('#e2e8f0')
       .fill();

    doc.fillColor('#0f172a')
       .fontSize(8.5)
       .font('Helvetica-Bold');

    doc.text('CODE', 42, tableTop + 5);
    doc.text('COURSE TITLE', 105, tableTop + 5);
    doc.text('CU', 360, tableTop + 5, { width: 30, align: 'center' });
    doc.text('SCORE', 400, tableTop + 5, { width: 40, align: 'center' });
    doc.text('GRADE', 450, tableTop + 5, { width: 40, align: 'center' });
    doc.text('GP', 500, tableTop + 5, { width: 35, align: 'center' });

    let currentY = tableTop + 20;

    sem.courses.forEach((c, idx) => {
      if (idx % 2 === 1) {
        doc.rect(36, currentY - 2, doc.page.width - 72, 16)
           .fillColor('#f8fafc')
           .fill();
      }

      doc.fillColor('#334155')
         .fontSize(8.5)
         .font('Helvetica');

      doc.text(c.code, 42, currentY);
      doc.text(c.title.length > 45 ? c.title.substring(0, 42) + '...' : c.title, 105, currentY);
      doc.text(String(c.credits), 360, currentY, { width: 30, align: 'center' });
      doc.text(c.finalScore !== null ? `${c.finalScore}%` : 'N/A', 400, currentY, { width: 40, align: 'center' });
      doc.font('Helvetica-Bold').text(c.grade, 450, currentY, { width: 40, align: 'center' });
      doc.font('Helvetica').text(c.gradePoint.toFixed(1), 500, currentY, { width: 35, align: 'center' });

      currentY += 16;
    });

    // Semester Summary Row
    doc.rect(36, currentY, doc.page.width - 72, 16)
       .fillColor('#f1f5f9')
       .fill();

    doc.fillColor('#0f172a')
       .font('Helvetica-Bold')
       .fontSize(8.5);

    doc.text(`Semester Summary: Total Credits = ${sem.credits}  |  Semester GPA = ${sem.gpa.toFixed(2)}`, 42, currentY + 4);
    
    doc.y = currentY + 24;
  });

  // Check for footer spacing
  if (doc.y > doc.page.height - 130) {
    doc.addPage();
    doc.y = 40;
  }

  // Footer Verification & Signature Section
  const footerY = doc.page.height - 115;

  // Insert QR Code
  doc.image(qrBuffer, 36, footerY, { width: 68 });

  doc.fillColor('#64748b')
     .fontSize(7.5)
     .font('Helvetica')
     .text('SECURE VERIFICATION EMBEDDED', 115, footerY + 5)
     .text('Scan the QR code with any smartphone camera to authenticate', 115, footerY + 16)
     .text('official academic records directly from Cavendish University portal.', 115, footerY + 26)
     .text(`Verification Ref: ${student.id}`, 115, footerY + 36);

  // Signatures on right
  doc.strokeColor('#94a3b8')
     .lineWidth(0.8)
     .moveTo(380, footerY + 35)
     .lineTo(520, footerY + 35)
     .stroke();

  doc.fillColor('#0f172a')
     .fontSize(8.5)
     .font('Helvetica-Bold')
     .text('Academic Registrar', 380, footerY + 40, { width: 140, align: 'center' })
     .font('Helvetica')
     .fontSize(7.5)
     .text('Cavendish University Uganda', 380, footerY + 50, { width: 140, align: 'center' });

  doc.end();
}

module.exports = {
  generateTranscriptPDF
};

