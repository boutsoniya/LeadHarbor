const express = require('express');
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');
const Lead = require('../models/Lead');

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
    return res.status(201).json(lead);
  } catch (error) {
    console.error('Lead creation failed:', error.message);
    return res.status(500).json({ message: 'Unable to submit your inquiry.' });
  }
});

router.get('/', auth, async (req, res) => {
  try {
    const leads = await Lead.find().sort({ createdAt: -1 }).lean();
    return res.json(leads);
  } catch (error) {
    console.error('Lead retrieval failed:', error.message);
    return res.status(500).json({ message: 'Unable to retrieve leads.' });
  }
});

router.put('/:id', auth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid lead identifier.' });
  }

  const updates = {};
  if (req.body.status !== undefined) {
    if (!validStatuses.includes(req.body.status)) {
      return res.status(400).json({ message: 'Invalid lead status.' });
    }
    updates.status = req.body.status;
  }
  if (req.body.notes !== undefined) {
    if (typeof req.body.notes !== 'string' || req.body.notes.length > 5000) {
      return res.status(400).json({ message: 'Notes must be text with at most 5,000 characters.' });
    }
    updates.notes = req.body.notes.trim();
  }
  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ message: 'At least one valid field is required.' });
  }

  try {
    const lead = await Lead.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { new: true, runValidators: true }
    );
    if (!lead) return res.status(404).json({ message: 'Lead not found.' });
    return res.json(lead);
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
    return res.json({ message: 'Lead removed.' });
  } catch (error) {
    console.error('Lead deletion failed:', error.message);
    return res.status(500).json({ message: 'Unable to delete lead.' });
  }
});

module.exports = router;
