const DEFAULT_SOURCE = 'website contact form';

function scoreLead(lead, now = new Date()) {
  if (lead.status === 'converted') {
    return {
      score: 0,
      tier: 'closed',
      reasons: ['Already converted — no follow-up required.'],
    };
  }

  let score = 0;
  const reasons = [];

  if (typeof lead.name === 'string' && lead.name.trim().length >= 2) {
    score += 15;
    reasons.push('Contact name is available (+15).');
  }

  if (typeof lead.email === 'string' && /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(lead.email)) {
    score += 20;
    reasons.push('Valid email is available (+20).');
  }

  const source = typeof lead.source === 'string' ? lead.source.trim() : '';
  if (source && source.toLowerCase() !== DEFAULT_SOURCE && source.toLowerCase() !== 'unknown') {
    score += 15;
    reasons.push('Acquisition source is identified (+15).');
  }

  const notes = typeof lead.notes === 'string' ? lead.notes.trim() : '';
  if (notes.length >= 30) {
    score += 20;
    reasons.push('Detailed inquiry or notes are available (+20).');
  } else if (notes.length > 0) {
    score += 10;
    reasons.push('Some inquiry context is available (+10).');
  }

  if (lead.status === 'contacted') {
    score += 15;
    reasons.push('Lead has entered the contacted stage (+15).');
  }

  const createdAt = new Date(lead.createdAt);
  const ageInDays = Number.isNaN(createdAt.getTime())
    ? Infinity
    : Math.max(0, (now.getTime() - createdAt.getTime()) / 86400000);

  if (ageInDays <= 7) {
    score += 15;
    reasons.push('Lead is recent (last 7 days) (+15).');
  } else if (ageInDays <= 30) {
    score += 8;
    reasons.push('Lead arrived within the last 30 days (+8).');
  }

  const tier = score >= 70 ? 'high' : score >= 40 ? 'medium' : 'low';
  if (reasons.length === 0) reasons.push('Insufficient qualification signals; review manually.');

  return { score, tier, reasons };
}

module.exports = scoreLead;
