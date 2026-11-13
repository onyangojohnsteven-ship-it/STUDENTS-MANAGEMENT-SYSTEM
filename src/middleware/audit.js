const prisma = require('../config/db');

/**
 * Record an immutable audit log entry
 * @param {Object} params
 * @param {Object} params.req - Express request object (extracts user and IP)
 * @param {string} params.action - e.g. CREATE, UPDATE, DELETE, GRADE_OVERRIDE, BULK_IMPORT
 * @param {string} params.entity - e.g. GRADE, PAYMENT, STUDENT, ATTENDANCE
 * @param {string} params.entityId - Primary identifier of the affected record
 * @param {any} [params.oldValue] - Previous state before modification
 * @param {any} [params.newValue] - New state after modification
 */
async function logAudit({ req, action, entity, entityId, oldValue = null, newValue = null }) {
  try {
    const userId = req && req.user ? req.user.id : null;
    const userName = req && req.user ? req.user.name : 'System';
    const userRole = req && req.user ? req.user.role : 'SYSTEM';
    const ipAddress = req ? (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1') : '127.0.0.1';
    const userAgent = req ? req.headers['user-agent'] : 'Internal Service';

    const log = await prisma.auditLog.create({
      data: {
        userId,
        userName,
        userRole,
        action,
        entity,
        entityId: String(entityId),
        oldValue: oldValue ? JSON.stringify(oldValue) : null,
        newValue: newValue ? JSON.stringify(newValue) : null,
        ipAddress: String(ipAddress),
        userAgent: String(userAgent)
      }
    });

    return log;
  } catch (err) {
    console.error('Failed to write audit log:', err);
    // Non-fatal for client flow, but logged on server
    return null;
  }
}

module.exports = {
  logAudit
};

