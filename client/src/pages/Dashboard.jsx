import { useState, useEffect, useCallback } from 'react';
import { LogOut, Users, RefreshCw, Inbox } from 'lucide-react';
import LeadCard from '../components/LeadCard';
import LeadModal from '../components/LeadModal';
import api from '../lib/api';

const Dashboard = ({ logout }) => {
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [selectedLead, setSelectedLead] = useState(null);
  const [analytics, setAnalytics] = useState(null);

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [response, analyticsResponse] = await Promise.all([
        api.get('/leads'),
        api.get('/leads/analytics/overview'),
      ]);
      setLeads(response.data);
      setAnalytics(analyticsResponse.data);
    } catch (requestError) {
      if (requestError.response?.status === 401) {
        logout();
        return;
      }
      setError(requestError.response?.data?.message || 'Unable to load leads. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [logout]);

  useEffect(() => { fetchLeads(); }, [fetchLeads]);

  const handleUpdateLead = (updatedLead) => {
    setLeads((current) => current.map((lead) => lead._id === updatedLead._id ? updatedLead : lead));
    setSelectedLead(null);
  };

  const handleDeleteLead = (id) => {
    setLeads((current) => current.filter((lead) => lead._id !== id));
    setSelectedLead(null);
  };

  const stats = {
    all: leads.length,
    new: leads.filter((lead) => lead.status === 'new').length,
    contacted: leads.filter((lead) => lead.status === 'contacted').length,
    converted: leads.filter((lead) => lead.status === 'converted').length,
  };
  const filteredLeads = filter === 'all' ? leads : leads.filter((lead) => lead.status === filter);

  return (
    <div className="app-container" style={{ backgroundColor: 'transparent' }}>
      <aside className="glass-panel" style={{ width: '260px', margin: '1.5rem', display: 'flex', flexDirection: 'column', padding: '1.5rem', borderRadius: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '3rem' }}>
          <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Users style={{ color: 'white' }} /></div>
          <h1 style={{ fontSize: '1.25rem', fontWeight: '700' }}>LeadHarbor</h1>
        </div>
        <nav aria-label="Lead status filters" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: 1 }}>
          {Object.entries(stats).map(([key, count]) => (
            <button key={key} className={`btn ${filter === key ? 'btn-primary' : 'btn-secondary'}`} style={{ justifyContent: 'space-between', border: filter === key ? 'none' : '1px solid transparent' }} onClick={() => setFilter(key)}>
              <span style={{ textTransform: 'capitalize' }}>{key === 'all' ? 'All Leads' : key}</span>
              <span style={{ backgroundColor: filter === key ? 'rgba(255,255,255,0.2)' : 'var(--surface)', padding: '2px 8px', borderRadius: '12px', fontSize: '0.75rem' }}>{count}</span>
            </button>
          ))}
        </nav>
        <button className="btn btn-secondary" style={{ width: '100%', marginTop: 'auto', borderColor: 'rgba(239, 68, 68, 0.3)', color: 'var(--danger)' }} onClick={logout}><LogOut size={18} /> Sign Out</button>
      </aside>

      <main className="main-content">
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2.5rem' }}>
          <div><h2 style={{ fontSize: '1.875rem', fontWeight: '700' }}>Overview</h2><p style={{ color: 'var(--text-muted)' }}>Track and manage incoming customer inquiries.</p></div>
          <button className="btn btn-secondary" onClick={fetchLeads} disabled={loading}><RefreshCw size={16} /> Refresh</button>
        </header>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '1rem', marginBottom: '2.5rem' }}>
          {[
            { label: 'Total Leads', value: stats.all, color: 'var(--primary)' },
            { label: 'New', value: stats.new, color: '#818cf8' },
            { label: 'Contacted', value: stats.contacted, color: '#fbbf24' },
            { label: 'Converted', value: stats.converted, color: '#34d399' },
          ].map((stat) => (
            <div key={stat.label} className="glass-panel" style={{ padding: '1.5rem', borderLeft: `4px solid ${stat.color}` }}>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.875rem', fontWeight: '500' }}>{stat.label}</div>
              <div style={{ fontSize: '2rem', fontWeight: '700' }}>{stat.value}</div>
            </div>
          ))}
        </div>

        <section aria-labelledby="lead-list-title" style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
            <h3 id="lead-list-title" style={{ fontSize: '1.25rem', fontWeight: '600' }}>{filter === 'all' ? 'All Leads' : `${filter[0].toUpperCase() + filter.slice(1)} Leads`}</h3>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>{filteredLeads.length} records</span>
          </div>
          {error && <div role="alert" style={{ color: 'var(--danger)', marginBottom: '1rem' }}>{error}</div>}
          {loading ? <p>Loading leads...</p> : filteredLeads.length === 0 ? (
            <div className="glass-panel" style={{ padding: '3rem', textAlign: 'center' }}>
              <Inbox size={32} style={{ color: 'var(--text-muted)', marginBottom: '1rem' }} />
              <h4 style={{ marginBottom: '0.5rem' }}>No leads found</h4>
              <p style={{ color: 'var(--text-muted)' }}>New inquiries submitted through your contact form will appear here.</p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1.5rem' }}>
              {filteredLeads.map((lead) => <LeadCard key={lead._id} lead={lead} onClick={setSelectedLead} />)}
            </div>
          )}
        </section>
      </main>
      {selectedLead && <LeadModal lead={selectedLead} onClose={() => setSelectedLead(null)} onUpdate={handleUpdateLead} onDelete={handleDeleteLead} />}
    </div>
  );
};

export default Dashboard;
