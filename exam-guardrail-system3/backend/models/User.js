const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true }, // hashed
  cameraGranted: Boolean,
  micGranted: Boolean,
  locationGranted: Boolean,
  cameraSnapshot: String,   // base64 image
  voiceSample: String,      // base64 audio (short)
  locationCoords: {
    lat: Number,
    lng: Number
  },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('User', UserSchema);