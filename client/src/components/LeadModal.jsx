import { useState, useEffect } from 'react';
import { X, Save, Trash2, Mail, CalendarClock, CheckCircle2, Circle, Clock3 } from 'lucide-react';
import api from '../lib/api';

const getDefaultDueAt = () => {
  const date = new Date(Date.now() + 24 * 60 * 60 * 1000);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
};

const formatDateTime = (value) => new Date(value).toLocaleString([], {
  dateStyle: 'medium',
  timeStyle: 'short',
});

const LeadModal = ({ lead, onClose, onUpdate, onDelete }) => {
  const [formData, setFormData] = useState({ status: '', notes: '' });
  const [loading, setLoading] = useState(false);
  const [reminders, setReminders] = useState([]);
  const [activities, setActivities] = useState([]);
  const [reminderForm, setReminderForm] = useState({
    title: 'Follow up with lead',
    notes: '',
    dueAt: getDefaultDueAt(),
  });
  const [reminderLoading, setReminderLoading] = useState(false);
  const [reminderError, setReminderError] = useState('');

  useEffect(() => {
    if (!lead) return;
    setFormData({ status: lead.status || 'new', notes: lead.notes || '' });
    const loadEngagement = async () => {
      const [reminderResponse, activityResponse] = await Promise.all([
        api.get(`/leads/${lead._id}/follow-ups`),
        api.get(`/leads/${lead._id}/activities`),
      ]);
      setReminders(reminderResponse.data);
      setActivities(activityResponse.data);
    };
    loadEngagement().catch(() => setReminderError('Unable to load follow-up history.'));
  }, [lead]);

  if (!lead) return null;
  const { status, notes } = formData;
  const onChange = (event) => setFormData({ ...formData, [event.target.name]: event.target.value });

  const onSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    try {
      const response = await api.put(`/leads/${lead._id}`, formData);
      onUpdate(response.data);
    } catch (error) {
      alert(error.response?.data?.message || 'Unable to update lead.');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Delete this lead? This action cannot be undone.')) return;
    setLoading(true);
    try {
      await api.delete(`/leads/${lead._id}`);
      onDelete(lead._id);
    } catch (error) {
      alert(error.response?.data?.message || 'Unable to delete lead.');
    } finally {
      setLoading(false);
    }
  };

  const createReminder = async (event) => {
    event.preventDefault();
    setReminderLoading(true);
    setReminderError('');
    try {
      const response = await api.post(`/leads/${lead._id}/follow-ups`, {
        ...reminderForm,
        dueAt: new Date(reminderForm.dueAt).toISOString(),
      });
      setReminders((current) => [...current, response.data].sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt)));
      setReminderForm({ title: '', notes: '', dueAt: getDefaultDueAt() });
      const activityResponse = await api.get(`/leads/${lead._id}/activities`);
      setActivities(activityResponse.data);
    } catch (error) {
      setReminderError(error.response?.data?.message || 'Unable to create reminder.');
    } finally {
      setReminderLoading(false);
    }
  };

  const updateReminder = async (reminder, nextStatus) => {
    setReminderError('');
    try {
      const response = await api.patch(`/leads/${lead._id}/follow-ups/${reminder._id}`, { status: nextStatus });
      setReminders((current) => current.map((item) => item._id === reminder._id ? response.data : item));
      const activityResponse = await api.get(`/leads/${lead._id}/activities`);
      setActivities(activityResponse.data);
    } catch (error) {
      setReminderError(error.response?.data?.message || 'Unable to update reminder.');
    }
  };

  const isOverdue = (reminder) => reminder.status === 'pending' && new Date(reminder.dueAt) < new Date();

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content glass-panel" onClick={(event) => event.stopPropagation()} style={{ padding: '2rem', maxWidth: '680px' }}>
        <button className="modal-close" onClick={onClose} aria-label="Close lead details"><X /></button>
        <h2 style={{ fontSize: '1.5rem', fontWeight: '700', marginBottom: '1.5rem' }}>Lead Details</h2>
        <div style={{ backgroundColor: 'var(--surface)', padding: '1rem', borderRadius: '8px', marginBottom: '1.5rem' }}>
          <div style={{ fontWeight: '600' }}>{lead.name}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-muted)' }}><Mail size={14} /> {lead.email}</div>
          <small style={{ color: 'var(--text-muted)' }}>Source: {lead.source || 'Unknown'}</small>
        </div>

        <form onSubmit={onSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="lead-status">Status</label>
            <select id="lead-status" name="status" value={status} onChange={onChange} className="form-select">
              <option value="new">New Lead</option>
              <option value="contacted">Contacted</option>
              <option value="converted">Converted</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="lead-notes">Lead Notes</label>
            <textarea id="lead-notes" name="notes" value={notes} onChange={onChange} className="form-textarea" maxLength={5000} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '1.5rem' }}>
            <button type="button" className="btn btn-secondary" onClick={handleDelete} disabled={loading} style={{ color: 'var(--danger)' }}><Trash2 size={16} /> Delete</button>
            <div style={{ display: 'flex', gap: '1rem' }}>
              <button type="button" className="btn btn-secondary" onClick={onClose} disabled={loading}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={loading}><Save size={16} /> {loading ? 'Saving...' : 'Save lead'}</button>
            </div>
          </div>
        </form>

        <section style={{ borderTop: '1px solid var(--border)', marginTop: '2rem', paddingTop: '1.5rem' }} aria-labelledby="reminder-title">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '1rem' }}>
            <CalendarClock size={19} />
            <h3 id="reminder-title" style={{ fontSize: '1.1rem', fontWeight: '650' }}>Follow-up reminders</h3>
          </div>
          <form onSubmit={createReminder} style={{ background: 'var(--surface)', padding: '1rem', borderRadius: '10px', marginBottom: '1rem' }}>
            <div className="form-group">
              <label className="form-label" htmlFor="reminder-title-input">Reminder</label>
              <input id="reminder-title-input" className="form-input" value={reminderForm.title} onChange={(event) => setReminderForm({ ...reminderForm, title: event.target.value })} minLength={2} maxLength={120} required placeholder="e.g. Call about proposal" />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="reminder-due">Due date and time</label>
              <input id="reminder-due" className="form-input" type="datetime-local" value={reminderForm.dueAt} onChange={(event) => setReminderForm({ ...reminderForm, dueAt: event.target.value })} required />
            </div>
            <div className="form-group" style={{ marginBottom: '0.75rem' }}>
              <label className="form-label" htmlFor="reminder-notes">Context (optional)</label>
              <input id="reminder-notes" className="form-input" value={reminderForm.notes} onChange={(event) => setReminderForm({ ...reminderForm, notes: event.target.value })} maxLength={1000} placeholder="What should you remember?" />
            </div>
            <button className="btn btn-primary" type="submit" disabled={reminderLoading || reminderForm.title.trim().length < 2 || !reminderForm.dueAt}>
              <CalendarClock size={16} /> {reminderLoading ? 'Adding...' : 'Add reminder'}
            </button>
          </form>
          {reminderError && <p role="alert" style={{ color: 'var(--danger)', fontSize: '0.85rem', marginBottom: '0.75rem' }}>{reminderError}</p>}
          {reminders.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>No reminders yet. Add a follow-up to keep this lead moving.</p>
          ) : reminders.map((reminder) => (
            <div key={reminder._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', padding: '0.85rem 0', borderBottom: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', gap: '0.65rem', minWidth: 0 }}>
                {reminder.status === 'completed' ? <CheckCircle2 size={18} color="var(--success)" /> : <Circle size={18} color={isOverdue(reminder) ? 'var(--danger)' : 'var(--text-muted)'} />}
                <div>
                  <strong style={{ display: 'block', fontSize: '0.9rem' }}>{reminder.title}</strong>
                  <span style={{ display: 'block', color: isOverdue(reminder) ? 'var(--danger)' : 'var(--text-muted)', fontSize: '0.78rem' }}>
                    {isOverdue(reminder) ? 'Overdue · ' : ''}{formatDateTime(reminder.dueAt)}
                  </span>
                  {reminder.notes && <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginTop: '0.2rem' }}>{reminder.notes}</p>}
                  {reminder.status !== 'pending' && <span style={{ fontSize: '0.72rem', textTransform: 'capitalize', color: 'var(--text-muted)' }}>{reminder.status}</span>}
                </div>
              </div>
              {reminder.status === 'pending' && (
                <div style={{ display: 'flex', gap: '0.4rem', flexShrink: 0 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => updateReminder(reminder, 'completed')} style={{ padding: '0.45rem 0.65rem', whiteSpace: 'nowrap' }}>
                    <CheckCircle2 size={14} /> Done
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={() => updateReminder(reminder, 'cancelled')} aria-label={`Cancel ${reminder.title}`} style={{ padding: '0.45rem 0.65rem' }}>
                    Cancel
                  </button>
                </div>
              )}
            </div>
          ))}
        </section>

        <section style={{ borderTop: '1px solid var(--border)', marginTop: '1.5rem', paddingTop: '1.5rem' }} aria-labelledby="activity-title">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '1rem' }}>
            <Clock3 size={18} />
            <h3 id="activity-title" style={{ fontSize: '1.05rem', fontWeight: '650' }}>Activity timeline</h3>
          </div>
          {activities.length === 0 ? <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No activity recorded.</p> : activities.map((activity) => (
            <div key={activity._id} style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', padding: '0.55rem 0', borderBottom: '1px solid var(--border)' }}>
              <div>
                <strong style={{ fontSize: '0.82rem', textTransform: 'capitalize' }}>{activity.action.replaceAll('_', ' ')}</strong>
                {(activity.changes || []).map((change) => <p key={change} style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>{change}</p>)}
              </div>
              <time style={{ color: 'var(--text-muted)', fontSize: '0.72rem', whiteSpace: 'nowrap' }}>{formatDateTime(activity.createdAt)}</time>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
};

export default LeadModal;
