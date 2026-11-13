const express = require('express');
const prisma = require('../config/db');
const { authenticateToken, requireRoles, ROLES } = require('../middleware/auth');
const { logAudit } = require('../middleware/audit');

const router = express.Router();

// GET /api/finance/overview
router.get('/overview', authenticateToken, async (req, res) => {
  try {
    const students = await prisma.student.findMany({
      include: { payments: true },
      orderBy: { createdAt: 'desc' }
    });

    const flatTuition = 3500000;
    let totalRevenue = 0;
    const totalExpected = students.length * flatTuition;

    const studentBalances = students.map(s => {
      const paid = s.payments.reduce((sum, p) => sum + p.amount, 0);
      totalRevenue += paid;
      return {
        id: s.id,
        regNo: s.regNo,
        fullName: `${s.firstName} ${s.lastName}`,
        program: s.program,
        totalPaid: paid,
        balance: Math.max(0, flatTuition - paid),
        status: paid >= flatTuition ? 'Fully Paid' : (paid > 0 ? 'Partial' : 'Unpaid'),
        dueDate: '15 May 2026'
      };
    });

    const collectionRate = totalExpected > 0 ? parseFloat(((totalRevenue / totalExpected) * 100).toFixed(1)) : 0;

    res.json({
      success: true,
      stats: {
        totalExpected,
        totalRevenue,
        collectionRate
      },
      balances: studentBalances
    });
  } catch (err) {
    console.error('Finance overview error:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch financial records.' });
  }
});

// POST /api/finance/pay - Record student fee payment (Audited!)
router.post('/pay', authenticateToken, requireRoles(ROLES.FINANCE, ROLES.SUPER_ADMIN), async (req, res) => {
  try {
    const { studentId, amount, purpose } = req.body;

    const parsedAmount = parseFloat(amount);
    if (!studentId || isNaN(parsedAmount) || parsedAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Valid student ID and positive payment amount are required.' });
    }

    const student = await prisma.student.findUnique({
      where: { id: studentId },
      include: { payments: true }
    });

    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }

    const reference = `PAY-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const payment = await prisma.payment.create({
      data: {
        reference,
        studentId: student.id,
        amount: parsedAmount,
        purpose: purpose || 'Tuition Fees',
        status: 'Completed'
      }
    });

    const newTotalPaid = student.payments.reduce((sum, p) => sum + p.amount, 0) + parsedAmount;
    const newBalance = Math.max(0, 3500000 - newTotalPaid);

    // Immutable Audit Log
    await logAudit({
      req,
      action: 'PAYMENT_RECORD',
      entity: 'PAYMENT',
      entityId: payment.id,
      newValue: {
        reference,
        studentReg: student.regNo,
        amount: parsedAmount,
        newBalance
      }
    });

    res.status(201).json({
      success: true,
      message: `Payment of UGX ${parsedAmount.toLocaleString()} recorded successfully!`,
      payment,
      newBalance
    });
  } catch (err) {
    console.error('Payment processing error:', err);
    res.status(500).json({ success: false, message: 'Failed to record payment.' });
  }
});

module.exports = router;

