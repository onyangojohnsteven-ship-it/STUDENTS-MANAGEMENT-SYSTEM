const express = require('express');
const prisma = require('../config/db');
const { authenticateToken, requireRoles, ROLES } = require('../middleware/auth');

const router = express.Router();

// GET /api/audit-logs - Super Admin & Registrar access only
router.get('/', authenticateToken, requireRoles(ROLES.SUPER_ADMIN, ROLES.REGISTRAR), async (req, res) => {
  try {
    const { entity, action, limit } = req.query;

    const where = {};
    if (entity) where.entity = entity;
    if (action) where.action = action;

    const logs = await prisma.auditLog.findMany({
      where,
      orderBy: { timestamp: 'desc' },
      take: limit ? parseInt(limit, 10) : 100
    });

    res.json({ success: true, count: logs.length, logs });
  } catch (err) {
    console.error('Audit logs error:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch audit logs.' });
  }
});

module.exports = router;

