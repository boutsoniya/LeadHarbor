const mongoose = require('mongoose');

const followUpSchema = new mongoose.Schema({
  leadId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Lead',
    required: true,
    index: true,
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  title: {
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 120,
  },
  notes: {
    type: String,
    default: '',
    maxlength: 1000,
  },
  dueAt: {
    type: Date,
    required: true,
    index: true,
  },
  status: {
    type: String,
    enum: ['pending', 'completed', 'cancelled'],
    default: 'pending',
    index: true,
  },
  completedAt: {
    type: Date,
    default: null,
  },
}, { timestamps: true });

followUpSchema.index({ status: 1, dueAt: 1 });
followUpSchema.index({ leadId: 1, dueAt: 1 });

module.exports = mongoose.model('FollowUp', followUpSchema);
