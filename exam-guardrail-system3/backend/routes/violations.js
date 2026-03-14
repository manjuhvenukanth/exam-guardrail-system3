const express = require('express');
const Violation = require('../models/Violation');
const auth = require('../middleware/auth');
const router = express.Router();

// @route   POST /api/violations
// @desc    Log a violation
router.post('/', auth, async (req, res) => {
  try {
    const { type, details } = req.body;
    const violation = new Violation({
      userId: req.userId,
      type,
      details
    });
    await violation.save();
    res.status(201).json(violation);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server error');
  }
});

module.exports = router;