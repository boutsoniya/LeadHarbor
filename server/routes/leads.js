const express = require('express');
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');
const Lead = require('../models/Lead');
const LeadActivity = require('../models/LeadActivity');
const FollowUp = require('../models/FollowUp');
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

router.get('/follow-ups/overview', auth, async (req, res) => {
  try {
    const now = new Date();
    const horizon = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const overdueFilter = { status: 'pending', dueAt: { $lt: now } };
    const upcomingFilter = { status: 'pending', dueAt: { $gte: now, $lte: horizon } };
    const [overdue, upcoming, overdueCount, upcomingCount] = await Promise.all([
      FollowUp.find(overdueFilter).sort({ dueAt: 1 }).limit(50)
        .populate('leadId', 'name email status').lean(),
      FollowUp.find(upcomingFilter).sort({ dueAt: 1 }).limit(50)
        .populate('leadId', 'name email status').lean(),
      FollowUp.countDocuments(overdueFilter),
      FollowUp.countDocuments(upcomingFilter),
    ]);
    return res.json({ overdue, upcoming, overdueCount, upcomingCount });
  } catch (error) {
    console.error('Follow-up overview failed:', error.message);
    return res.status(500).json({ message: 'Unable to retrieve follow-ups.' });
  }
});


router.get('/export.csv', auth, async (req, res) => {
  const csvCell = (value) => {
    let text = value == null ? '' : String(value);
    if (/^[\\s]*[=+\\-@]/.test(text)) text = "'" + text;
    return /[",\\r\\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  };
  try {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="leadharbor-leads.csv"');
    res.write('id,name,email,source,status,notes,createdAt,updatedAt\\r\\n');
    const cursor = Lead.find().sort({ createdAt: -1 }).lean().cursor();
    for await (const lead of cursor) {
      const row = [lead._id, lead.name, lead.email, lead.source, lead.status, lead.notes, lead.createdAt?.toISOString(), lead.updatedAt?.toISOString()];
      res.write(row.map(csvCell).join(',') + '\\r\\n');
    }
    return res.end();
  } catch (error) {
    console.error('Lead CSV export failed:', error.message);
    if (!res.headersSent) return res.status(500).json({ message: 'Unable to export leads.' });
    return res.end();
  }
});

router.post('/import', auth, express.text({ type: 'text/csv', limit: '1mb' }), async (req, res) => {
  if (typeof req.body !== 'string' || !req.body.trim()) {
    return res.status(400).json({ message: 'Upload a non-empty CSV file using the text/csv content type.' });
  }
  try {
    const { parseCsv } = require('../services/csv');
    const matrix = parseCsv(req.body);
    if (matrix.length < 2) return res.status(400).json({ message: 'CSV must include a header and at least one data row.' });
    const headers = matrix[0].map((value) => value.trim().toLowerCase());
    if (!headers.includes('name') || !headers.includes('email')) {
      return res.status(400).json({ message: 'CSV must include name and email columns.' });
    }
    const rows = matrix.slice(1).filter((row) => row.some((cell) => cell.trim()));
    if (rows.length > 500) return res.status(413).json({ message: 'Import is limited to 500 rows per file.' });
    const existingEmails = new Set((await Lead.find({}, { email: 1 }).lean()).map((lead) => lead.email.toLowerCase()));
    const seenEmails = new Set(existingEmails);
    const records = [];
    const errors = [];
    rows.forEach((row, index) => {
      const values = Object.fromEntries(headers.map((header, column) => [header, row[column] || '']));
      const name = (values.name || '').trim();
      const email = (values.email || '').trim().toLowerCase();
      const source = (values.source || 'CSV import').trim() || 'CSV import';
      const notes = (values.notes || '').trim();
      const status = (values.status || 'new').trim().toLowerCase() || 'new';
      const line = index + 2;
      if (name.length < 2 || name.length > 100) errors.push({ row: line, reason: 'Name must be between 2 and 100 characters.' });
      else if (email.length > 254 || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) errors.push({ row: line, reason: 'A valid email address is required.' });
      else if (source.length > 100 || notes.length > 5000) errors.push({ row: line, reason: 'Source or notes exceed the allowed length.' });
      else if (!validStatuses.includes(status)) errors.push({ row: line, reason: 'Status must be new, contacted or converted.' });
      else if (seenEmails.has(email)) errors.push({ row: line, reason: 'Duplicate email skipped.' });
      else {
        seenEmails.add(email);
        records.push({ name, email, source, notes, status });
      }
    });
    const created = records.length ? await Lead.insertMany(records, { ordered: true }) : [];
    if (created.length) {
      await LeadActivity.insertMany(created.map((lead) => ({
        leadId: lead._id, actorId: req.user.id, action: 'created', changes: ['Lead imported from CSV'],
      })));
    }
    return res.status(200).json({ created: created.length, skipped: rows.length - created.length, errors, totalRows: rows.length });
  } catch (error) {
    if (error.name === 'SyntaxError') return res.status(400).json({ message: error.message });
    console.error('Lead CSV import failed:', error.message);
    return res.status(500).json({ message: 'Unable to import leads.' });
  }
});

router.post('/:id/follow-ups', auth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid lead identifier.' });
  }
  const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
  const notes = typeof req.body.notes === 'string' ? req.body.notes.trim() : '';
  const dueAt = new Date(req.body.dueAt);
  if (title.length < 2 || title.length > 120) {
    return res.status(400).json({ message: 'Reminder title must be between 2 and 120 characters.' });
  }
  if (Number.isNaN(dueAt.getTime())) {
    return res.status(400).json({ message: 'A valid due date is required.' });
  }
  if (notes.length > 1000) {
    return res.status(400).json({ message: 'Reminder notes must be at most 1,000 characters.' });
  }

  try {
    const lead = await Lead.findById(req.params.id).select('_id');
    if (!lead) return res.status(404).json({ message: 'Lead not found.' });
    const reminder = await FollowUp.create({
      leadId: lead._id,
      createdBy: req.user.id,
      title,
      notes,
      dueAt,
    });
    await recordActivity({
      leadId: lead._id,
      actorId: req.user.id,
      action: 'reminder_created',
      changes: [`Reminder created: ${title}`],
    });
    return res.status(201).json(reminder);
  } catch (error) {
    console.error('Follow-up creation failed:', error.message);
    return res.status(500).json({ message: 'Unable to create follow-up reminder.' });
  }
});

router.get('/:id/follow-ups', auth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid lead identifier.' });
  }
  try {
    const reminders = await FollowUp.find({ leadId: req.params.id })
      .sort({ dueAt: 1, createdAt: -1 }).lean();
    return res.json(reminders);
  } catch (error) {
    console.error('Follow-up retrieval failed:', error.message);
    return res.status(500).json({ message: 'Unable to retrieve follow-ups.' });
  }
});

router.patch('/:id/follow-ups/:followUpId', auth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id) || !mongoose.isValidObjectId(req.params.followUpId)) {
    return res.status(400).json({ message: 'Invalid lead or follow-up identifier.' });
  }
  const { status } = req.body;
  if (!['completed', 'cancelled'].includes(status)) {
    return res.status(400).json({ message: 'Follow-up status must be completed or cancelled.' });
  }
  try {
    const reminder = await FollowUp.findOne({
      _id: req.params.followUpId,
      leadId: req.params.id,
      status: 'pending',
    });
    if (!reminder) return res.status(404).json({ message: 'Pending follow-up not found.' });
    reminder.status = status;
    reminder.completedAt = status === 'completed' ? new Date() : null;
    await reminder.save();
    await recordActivity({
      leadId: reminder.leadId,
      actorId: req.user.id,
      action: status === 'completed' ? 'reminder_completed' : 'reminder_cancelled',
      changes: [`Reminder ${status}: ${reminder.title}`],
    });
    return res.json(reminder);
  } catch (error) {
    console.error('Follow-up update failed:', error.message);
    return res.status(500).json({ message: 'Unable to update follow-up reminder.' });
  }
});

router.get('/', auth, async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
  const status = typeof req.query.status === 'string' ? req.query.status : 'all';
  const source = typeof req.query.source === 'string' ? req.query.source.trim().slice(0, 100) : 'all';
  const priority = typeof req.query.priority === 'string' ? req.query.priority : 'all';
  const sort = typeof req.query.sort === 'string' ? req.query.sort : 'newest';
  const page = Math.max(1, Math.min(100000, Number.parseInt(req.query.page, 10) || 1));
  const pageSize = Math.max(1, Math.min(50, Number.parseInt(req.query.pageSize, 10) || 12));

  if (status !== 'all' && !validStatuses.includes(status)) {
    return res.status(400).json({ message: 'Invalid lead status filter.' });
  }
  if (!['all', 'high', 'medium', 'low', 'closed'].includes(priority)) {
    return res.status(400).json({ message: 'Invalid priority filter.' });
  }
  if (!['newest', 'oldest', 'priority'].includes(sort)) {
    return res.status(400).json({ message: 'Invalid lead sort order.' });
  }

  const filter = {};
  if (status !== 'all') filter.status = status;
  if (source && source !== 'all') filter.source = source;
  if (search) {
    const escaped = search.replace(/[|\\{}()[\]^$+*?.-]/g, '\\$&');
    const expression = new RegExp(escaped, 'i');
    filter.$or = [{ name: expression }, { email: expression }];
  }

  try {
    const direction = sort === 'oldest' ? 1 : -1;
    if (priority !== 'all' || sort === 'priority') {
      const candidates = await Lead.find(filter).sort({ createdAt: direction, _id: direction }).lean();
      let ranked = candidates.map((lead) => ({ ...lead, scoring: scoreLead(lead) }));
      if (priority !== 'all') ranked = ranked.filter((lead) => lead.scoring.tier === priority);
      if (sort === 'priority') ranked.sort((a, b) => b.scoring.score - a.scoring.score || new Date(b.createdAt) - new Date(a.createdAt));
      const total = ranked.length;
      const totalPages = Math.ceil(total / pageSize);
      const items = ranked.slice((page - 1) * pageSize, page * pageSize);
      return res.json({ items, pagination: { page, pageSize, total, totalPages } });
    }

    const [total, leads] = await Promise.all([
      Lead.countDocuments(filter),
      Lead.find(filter).sort({ createdAt: direction, _id: direction })
        .skip((page - 1) * pageSize).limit(pageSize).lean(),
    ]);
    const items = leads.map((lead) => ({ ...lead, scoring: scoreLead(lead) }));
    return res.json({ items, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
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
