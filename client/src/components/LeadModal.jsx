import { useState, useEffect } from 'react';
import { X, Save, Trash2, Mail } from 'lucide-react';
import api from '../lib/api';

const LeadModal = ({ lead, onClose, onUpdate, onDelete }) => {
  const [formData, setFormData] = useState({ status: '', notes: '' });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (lead) setFormData({ status: lead.status || 'new', notes: lead.notes || '' });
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

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content glass-panel" onClick={(event) => event.stopPropagation()} style={{ padding: '2rem' }}>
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
            <label className="form-label" htmlFor="lead-notes">Follow-up Notes</label>
            <textarea id="lead-notes" name="notes" value={notes} onChange={onChange} className="form-textarea" maxLength={5000} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '2rem' }}>
            <button type="button" className="btn btn-secondary" onClick={handleDelete} disabled={loading} style={{ color: 'var(--danger)' }}><Trash2 size={16} /> Delete</button>
            <div style={{ display: 'flex', gap: '1rem' }}>
              <button type="button" className="btn btn-secondary" onClick={onClose} disabled={loading}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={loading}><Save size={16} /> {loading ? 'Saving...' : 'Save'}</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default LeadModal;
