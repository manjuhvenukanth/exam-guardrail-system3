const mongoose = require('mongoose');

const ViolationSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, enum: ['tab-switch', 'resize', 'keyboard', 'idle'], required: true },
  details: mongoose.Schema.Types.Mixed,  // e.g. { duration: 5 }, { key: 'Ctrl+C' }, { below80: true }
  timestamp: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Violation', ViolationSchema);