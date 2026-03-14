const express = require('express');
const User = require('../models/User');
const Violation = require('../models/Violation');
const router = express.Router();

// GET all users (simplified, no auth for demo)
router.get('/users', async (req, res) => {
  try {
    const users = await User.find().select('-password -cameraSnapshot -voiceSample');
    res.json(users);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server error');
  }
});

// GET violations for a user
router.get('/violations/:userId', async (req, res) => {
  try {
    const violations = await Violation.find({ userId: req.params.userId }).sort({ timestamp: -1 });
    res.json(violations);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server error');
  }
});

// GET trust score for a user (simple heuristic)
router.get('/trustscore/:userId', async (req, res) => {
  try {
    const violations = await Violation.find({ userId: req.params.userId });
    let score = 100;
    violations.forEach(v => {
      switch (v.type) {
        case 'tab-switch':
          score -= (v.details.duration || 1) * 2; // 2 points per second away
          break;
        case 'resize':
          score -= 10;
          break;
        case 'keyboard':
          score -= 15;
          break;
        case 'idle':
          score -= 5;
          break;
      }
    });
    // Ensure score >= 0
    score = Math.max(0, Math.min(100, score));
    res.json({ userId: req.params.userId, trustScore: score });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server error');
  }
});

module.exports = router;