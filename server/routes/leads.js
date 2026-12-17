const express = require('express');
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');
const Lead = require('../models/Lead');
const LeadActivity = require('../models/LeadActivity');
const scoreLead = require('../services/leadScoring');

async function recordActivity(activity) {
  try {
    await LeadActivity.create(activity);
  } catch (error) {
    // Keep the lead operation available if the audit collection is temporarily unavailable.
    console.error('Lead activity recording failed:', error.message);
  }
}

const router = express.Router();
const validStatuses = ['new', 'contacted', 'converted'];

router.post('/', rateLimit({ windowMs: 15 * 60 * 1000, max: 8 }), async (req, res) => {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const source = typeof req.body.source === 'string' ? req.body.source.trim() : 'Website Contact Form';
  const notes = typeof req.body.notes === 'string' ? req.body.notes.trim() : '';

  if (name.length < 2 || name.length > 100) {
    return res.status(400).json({ message: 'Name must be between 2 and 100 characters.' });
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ message: 'A valid email address is required.' });
  }
  if (source.length > 100 || notes.length > 5000) {
    return res.status(400).json({ message: 'Source or message is too long.' });
  }

  try {
    const lead = await Lead.create({ name, email, source, notes });
    await recordActivity({ leadId: lead._id, action: 'created', changes: ['Lead submitted'] });
    return res.status(201).json(lead);
  } catch (error) {
    console.error('Lead creation failed:', error.message);
    return res.status(500).json({ message: 'Unable to submit your inquiry.' });
  }
});

router.get('/analytics/overview', auth, async (req, res) => {
  try {
    const [total, statusBreakdown, sourceBreakdown, recentLeads] = await Promise.all([
      Lead.countDocuments(),
      Lead.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      Lead.aggregate([
        { $group: { _id: { $ifNull: ['$source', 'Unknown'] }, count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
        { $limit: 10 },
      ]),
      Lead.countDocuments({ createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } }),
    ]);

    const statuses = { new: 0, contacted: 0, converted: 0 };
    statusBreakdown.forEach(({ _id, count }) => {
      if (Object.hasOwn(statuses, _id)) statuses[_id] = count;
    });

    return res.json({
      total,
      statuses,
      conversionRate: total ? Number(((statuses.converted / total) * 100).toFixed(1)) : 0,
      recentLeads,
      sources: sourceBreakdown.map(({ _id, count }) => ({ source: _id || 'Unknown', count })),
    });
  } catch (error) {
    console.error('Lead analytics retrieval failed:', error.message);
    return res.status(500).json({ message: 'Unable to retrieve lead analytics.' });
  }
});

router.get('/', auth, async (req, res) => {
  try {
    const leads = await Lead.find().sort({ createdAt: -1 }).lean();
    return res.json(leads.map((lead) => ({ ...lead, scoring: scoreLead(lead) })));
  } catch (error) {
    console.error('Lead retrieval failed:', error.message);
    return res.status(500).json({ message: 'Unable to retrieve leads.' });
  }
});

router.get('/:id/activities', auth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid lead identifier.' });
  }

  try {
    const activities = await LeadActivity.find({ leadId: req.params.id })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return res.json(activities);
  } catch (error) {
    console.error('Lead activity retrieval failed:', error.message);
    return res.status(500).json({ message: 'Unable to retrieve lead activity.' });
  }
});

router.put('/:id', auth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid lead identifier.' });
  }

  const updates = {};
  const changes = [];
  if (req.body.status !== undefined) {
    if (!validStatuses.includes(req.body.status)) {
      return res.status(400).json({ message: 'Invalid lead status.' });
    }
    updates.status = req.body.status;
    changes.push('Status changed');
  }
  if (req.body.notes !== undefined) {
    if (typeof req.body.notes !== 'string' || req.body.notes.length > 5000) {
      return res.status(400).json({ message: 'Notes must be text with at most 5,000 characters.' });
    }
    updates.notes = req.body.notes.trim();
    changes.push('Notes updated');
  }
  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ message: 'At least one valid field is required.' });
  }

  try {
    const lead = await Lead.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { returnDocument: 'after', runValidators: true }
    );
    if (!lead) return res.status(404).json({ message: 'Lead not found.' });
    await recordActivity({ leadId: lead._id, actorId: req.user.id, action: 'updated', changes });
    const leadData = lead.toObject();
    return res.json({ ...leadData, scoring: scoreLead(leadData) });
  } catch (error) {
    console.error('Lead update failed:', error.message);
    return res.status(500).json({ message: 'Unable to update lead.' });
  }
});

router.delete('/:id', auth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid lead identifier.' });
  }

  try {
    const lead = await Lead.findByIdAndDelete(req.params.id);
    if (!lead) return res.status(404).json({ message: 'Lead not found.' });
    await recordActivity({ leadId: lead._id, actorId: req.user.id, action: 'deleted', changes: ['Lead deleted'] });
    return res.json({ message: 'Lead removed.' });
  } catch (error) {
    console.error('Lead deletion failed:', error.message);
    return res.status(500).json({ message: 'Unable to delete lead.' });
  }
});

module.exports = router;
