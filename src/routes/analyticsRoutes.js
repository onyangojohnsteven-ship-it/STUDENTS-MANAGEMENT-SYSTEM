const express = require('express');
const { authenticateToken } = require('../middleware/auth');
const { getDashboardAnalytics } = require('../services/analyticsService');

const router = express.Router();

// GET /api/analytics/overview - Live dashboard charts & metrics
router.get('/overview', authenticateToken, async (req, res) => {
  try {
    const data = await getDashboardAnalytics();
    res.json({ success: true, ...data });
  } catch (err) {
    console.error('Analytics error:', err);
    res.status(500).json({ success: false, message: 'Failed to compute analytics.' });
  }
});

module.exports = router;

