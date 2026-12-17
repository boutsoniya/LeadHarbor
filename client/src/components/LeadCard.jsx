import { Mail, Clock, FileText } from 'lucide-react';

const LeadCard = ({ lead, onClick }) => {
  const formatDate = (dateString) => new Date(dateString).toLocaleDateString();
  const getBadgeClass = (status) => {
    switch(status) {
      case 'new': return 'badge-new';
      case 'contacted': return 'badge-contacted';
      case 'converted': return 'badge-converted';
      default: return 'badge-new';
    }
  };

  return (
    <div className="glass-panel" onClick={() => onClick(lead)} style={{ padding: '1.5rem', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h3 style={{ fontSize: '1.125rem', fontWeight: '600' }}>{lead.name}</h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-muted)', fontSize: '0.875rem' }}><Mail style={{ width: '14px', height: '14px' }} /> <span>{lead.email}</span></div>
        </div>
        <span className={`badge ${getBadgeClass(lead.status)}`}>{lead.status}</span>
      </div>
      {lead.scoring && (
        <div aria-label={`Lead priority score ${lead.scoring.score} out of 100`} style={{ background: 'var(--surface)', borderRadius: '8px', padding: '0.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Rule-based priority</span>
            <strong style={{ fontSize: '0.9rem', textTransform: 'capitalize' }}>{lead.scoring.tier === 'closed' ? 'Closed' : `${lead.scoring.score}/100 · ${lead.scoring.tier}`}</strong>
          </div>
          {lead.scoring.tier !== 'closed' && <div style={{ height: '6px', borderRadius: '6px', background: 'var(--border)', overflow: 'hidden' }}><div style={{ height: '100%', width: `${lead.scoring.score}%`, background: 'var(--primary)' }} /></div>}
          <ul style={{ margin: '0.5rem 0 0', paddingLeft: '1rem', color: 'var(--text-muted)', fontSize: '0.72rem' }}>
            {lead.scoring.reasons.slice(0, 2).map((reason) => <li key={reason}>{reason}</li>)}
          </ul>
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: 'auto' }}>
        {lead.notes && (
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', fontSize: '0.875rem', backgroundColor: 'var(--surface)', padding: '0.75rem', borderRadius: '8px' }}>
            <FileText style={{ width: '14px', height: '14px', flexShrink: 0, color: 'var(--text-muted)' }} />
            <span style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{lead.notes}</span>
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-muted)', fontSize: '0.75rem' }}><Clock style={{ width: '12px', height: '12px' }} /> <span>{formatDate(lead.createdAt)}</span></div>
        </div>
      </div>
    </div>
  );
};
export default LeadCard;
