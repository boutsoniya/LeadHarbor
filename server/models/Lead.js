const mongoose = require('mongoose');

const leadSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 100,
  },
  email: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    maxlength: 254,
    match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  },
  source: {
    type: String,
    default: 'Website Contact Form',
    trim: true,
    maxlength: 100,
  },
  status: {
    type: String,
    enum: ['new', 'contacted', 'converted'],
    default: 'new',
    index: true,
  },
  notes: {
    type: String,
    default: '',
    maxlength: 5000,
  },
}, { timestamps: true });

leadSchema.index({ createdAt: -1 });
leadSchema.index({ email: 1 });

module.exports = mongoose.model('Lead', leadSchema);
