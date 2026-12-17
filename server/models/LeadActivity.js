const mongoose = require('mongoose');

const leadActivitySchema = new mongoose.Schema({
  leadId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    index: true,
  },
  actorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  action: {
    type: String,
    enum: ['created', 'updated', 'deleted', 'reminder_created', 'reminder_completed', 'reminder_cancelled'],
    required: true,
  },
  changes: {
    type: [String],
    default: [],
  },
}, { timestamps: true });

leadActivitySchema.index({ leadId: 1, createdAt: -1 });

module.exports = mongoose.model('LeadActivity', leadActivitySchema);
