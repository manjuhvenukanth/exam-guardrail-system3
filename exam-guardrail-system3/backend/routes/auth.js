const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const router = express.Router();

// @route   POST /api/auth/login
// @desc    Authenticate user & get token (also stores media/permissions)
router.post('/login', async (req, res) => {
  const { username, password, cameraGranted, micGranted, locationGranted,
          cameraSnapshot, voiceSample, lat, lng } = req.body;

  try {
    let user = await User.findOne({ username });

    if (user) {
      // Compare password (for demo we use plain "password" if new)
      const isMatch = await bcrypt.compare(password, user.password);
      if (!isMatch) return res.status(400).json({ msg: 'Invalid credentials' });
    } else {
      // Create new user with hashed password (default to 'password' if not provided)
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password || 'password', salt);
      user = new User({
        username,
        password: hashedPassword,
        cameraGranted,
        micGranted,
        locationGranted,
        cameraSnapshot,
        voiceSample,
        locationCoords: (lat && lng) ? { lat, lng } : undefined
      });
      await user.save();
    }

    // Return JWT
    const payload = { userId: user.id };
    jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '1h' }, (err, token) => {
      if (err) throw err;
      res.json({ token, userId: user.id });
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server error');
  }
});

module.exports = router;