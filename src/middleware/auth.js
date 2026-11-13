const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'cavendish-default-secret-2026';

const ROLES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  REGISTRAR: 'REGISTRAR',
  LECTURER: 'LECTURER',
  STUDENT: 'STUDENT',
  FINANCE: 'FINANCE'
};

function generateToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      studentId: user.student ? user.student.id : null,
      regNo: user.student ? user.student.regNo : null,
      lecturerId: user.lecturer ? user.lecturer.id : null
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  let token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;

  if (!token && req.query.token) {
    token = req.query.token; // useful for direct PDF download links
  }

  if (!token) {
    return res.status(401).json({ success: false, message: 'Authentication required. Missing token.' });
  }

  jwt.verify(token, JWT_SECRET, (err, decodedUser) => {
    if (err) {
      return res.status(403).json({ success: false, message: 'Invalid or expired token.' });
    }
    req.user = decodedUser;
    next();
  });
}

function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Unauthorized. Please login.' });
    }

    // SUPER_ADMIN has master override
    if (req.user.role === ROLES.SUPER_ADMIN) {
      return next();
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden. Role '${req.user.role}' lacks sufficient privileges. Required: [${allowedRoles.join(', ')}]`
      });
    }

    next();
  };
}

module.exports = {
  ROLES,
  generateToken,
  authenticateToken,
  requireRoles
};

