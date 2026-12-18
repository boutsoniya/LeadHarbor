import { useState, useEffect, useCallback, useRef } from 'react';
import { LogOut, Users, RefreshCw, Inbox, Download, Upload } from 'lucide-react';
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
  const [sortBy, setSortBy] = useState('newest');
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [pagination, setPagination] = useState({ page: 1, pageSize: 12, total: 0, totalPages: 0 });
  const [followUpQueue, setFollowUpQueue] = useState({ overdue: [], upcoming: [], overdueCount: 0, upcomingCount: 0 });
  const [importing, setImporting] = useState(false);
  const [importSummary, setImportSummary] = useState(null);
  const fileInputRef = useRef(null);

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [response, analyticsResponse, followUpResponse] = await Promise.all([
        api.get('/leads', { params: { search, status: filter, source: sourceFilter, priority: priorityFilter, sort: sortBy, page: pagination.page, pageSize: pagination.pageSize } }),
        api.get('/leads/analytics/overview'),
        api.get('/leads/follow-ups/overview'),
      ]);
      setLeads(response.data.items);
      setPagination(response.data.pagination);
      setAnalytics(analyticsResponse.data);
      setFollowUpQueue(followUpResponse.data);
    } catch (requestError) {
      if (requestError.response?.status === 401) {
        logout();
        return;
      }
      setError(requestError.response?.data?.message || 'Unable to load leads. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [logout, search, filter, sourceFilter, priorityFilter, sortBy, pagination.page, pagination.pageSize]);

  useEffect(() => { fetchLeads(); }, [fetchLeads]);

  const handleUpdateLead = (updatedLead) => {
    setLeads((current) => current.map((lead) => lead._id === updatedLead._id ? updatedLead : lead));
    setSelectedLead(null);
  };

  const handleDeleteLead = (id) => {
    setLeads((current) => current.filter((lead) => lead._id !== id));
    setSelectedLead(null);
  };

  const exportCsv = async () => {
    try {
      const response = await api.get('/leads/export.csv', { responseType: 'blob' });
      const url = URL.createObjectURL(response.data);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'leadharbor-leads.csv';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to export leads.');
    }
  };

  const importCsv = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImportSummary(null);
    setError('');
    if (!file.name.toLowerCase().endsWith('.csv') || file.size > 1024 * 1024) {
      setError('Choose a CSV file no larger than 1 MB.');
      event.target.value = '';
      return;
    }
    setImporting(true);
    try {
      const csv = await file.text();
      const response = await api.post('/leads/import', csv, { headers: { 'Content-Type': 'text/csv' } });
      setImportSummary(response.data);
      if (pagination.page !== 1) setPagination((current) => ({ ...current, page: 1 }));
      else await fetchLeads();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to import this CSV file.');
    } finally {
      setImporting(false);
      event.target.value = '';
    }
  };

  const stats = {
    all: analytics?.total ?? pagination.total,
    new: analytics?.statuses?.new ?? 0,
    contacted: analytics?.statuses?.contacted ?? 0,
    converted: analytics?.statuses?.converted ?? 0,
  };

  return (
    <div className="app-container dashboard-shell" style={{ backgroundColor: 'transparent' }}>
      <aside className="glass-panel dashboard-sidebar" style={{ width: '260px', margin: '1.5rem', display: 'flex', flexDirection: 'column', padding: '1.5rem', borderRadius: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '3rem' }}>
          <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Users style={{ color: 'white' }} /></div>
          <h1 style={{ fontSize: '1.25rem', fontWeight: '700' }}>LeadHarbor</h1>
        </div>
        <nav aria-label="Lead status filters" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: 1 }}>
          {Object.entries(stats).map(([key, count]) => (
            <button key={key} className={`btn ${filter === key ? 'btn-primary' : 'btn-secondary'}`} style={{ justifyContent: 'space-between', border: filter === key ? 'none' : '1px solid transparent' }} onClick={() => { setFilter(key); setPagination((current) => ({ ...current, page: 1 })); }}>
              <span style={{ textTransform: 'capitalize' }}>{key === 'all' ? 'All Leads' : key}</span>
              <span style={{ backgroundColor: filter === key ? 'rgba(255,255,255,0.2)' : 'var(--surface)', padding: '2px 8px', borderRadius: '12px', fontSize: '0.75rem' }}>{count}</span>
            </button>
          ))}
        </nav>
        <button className="btn btn-secondary" style={{ width: '100%', marginTop: 'auto', borderColor: 'rgba(239, 68, 68, 0.3)', color: 'var(--danger)' }} onClick={logout}><LogOut size={18} /> Sign Out</button>
      </aside>

      <main className="main-content dashboard-main">
        <header className="dashboard-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2.5rem' }}>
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

        <section className="glass-panel" aria-labelledby="follow-up-queue-title" style={{ padding: '1.5rem', marginBottom: '2rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
            <div>
              <h3 id="follow-up-queue-title" style={{ fontSize: '1.2rem', fontWeight: '650' }}>Follow-up intelligence</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Reminders due now and over the next seven days</p>
            </div>
            <div style={{ display: 'flex', gap: '1.25rem' }}>
              <div><div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Overdue</div><strong style={{ color: followUpQueue.overdueCount ? 'var(--danger)' : 'var(--text-main)', fontSize: '1.4rem' }}>{followUpQueue.overdueCount}</strong></div>
              <div><div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Upcoming</div><strong style={{ fontSize: '1.4rem' }}>{followUpQueue.upcomingCount}</strong></div>
            </div>
          </div>
          {[...followUpQueue.overdue, ...followUpQueue.upcoming].length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>You're clear. No pending follow-ups are overdue or due in the next seven days.</p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.75rem' }}>
              {[...followUpQueue.overdue, ...followUpQueue.upcoming].slice(0, 6).map((item) => (
                <button key={item._id} type="button" className="btn btn-secondary" onClick={() => {
                  const linkedLead = leads.find((lead) => lead._id === item.leadId?._id);
                  if (linkedLead) setSelectedLead(linkedLead);
                }} style={{ display: 'block', textAlign: 'left', padding: '0.9rem', borderColor: item.dueAt < new Date().toISOString() ? 'rgba(239,68,68,0.45)' : 'var(--border)' }}>
                  <strong style={{ display: 'block', fontSize: '0.85rem' }}>{item.title}</strong>
                  <span style={{ display: 'block', color: 'var(--text-muted)', fontSize: '0.78rem' }}>{item.leadId?.name || 'Lead'} · {new Date(item.dueAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span>
                  {item.dueAt < new Date().toISOString() && <span style={{ color: 'var(--danger)', fontSize: '0.72rem' }}>Overdue</span>}
                </button>
              ))}
            </div>
          )}
        </section>

        {analytics && (
          <section aria-labelledby="analytics-title" className="glass-panel" style={{ padding: '1.5rem', marginBottom: '2.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
              <div>
                <h3 id="analytics-title" style={{ fontSize: '1.25rem', fontWeight: '600' }}>Lead intelligence</h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>Conversion and acquisition overview</p>
              </div>
              <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap' }}>
                <div><div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Conversion rate</div><strong style={{ fontSize: '1.5rem' }}>{analytics.conversionRate}%</strong></div>
                <div><div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Last 30 days</div><strong style={{ fontSize: '1.5rem' }}>{analytics.recentLeads}</strong></div>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.5rem' }}>
              <div>
                <h4 style={{ marginBottom: '0.75rem' }}>Pipeline breakdown</h4>
                {Object.entries(analytics.statuses).map(([status, count]) => (
                  <div key={status} style={{ marginBottom: '0.75rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem', marginBottom: '0.3rem' }}>
                      <span style={{ textTransform: 'capitalize' }}>{status}</span><strong>{count}</strong>
                    </div>
                    <div style={{ height: '8px', borderRadius: '8px', background: 'var(--surface)', overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${analytics.total ? (count / analytics.total) * 100 : 0}%`, background: 'var(--primary)', borderRadius: '8px' }} />
                    </div>
                  </div>
                ))}
              </div>
              <div>
                <h4 style={{ marginBottom: '0.75rem' }}>Top acquisition sources</h4>
                {analytics.sources.length === 0 ? <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>No source data yet.</p> : analytics.sources.map((item) => (
                  <div key={item.source} style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', padding: '0.45rem 0', borderBottom: '1px solid var(--border)', fontSize: '0.875rem' }}>
                    <span>{item.source}</span><strong>{item.count}</strong>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        <section aria-labelledby="lead-list-title" style={{ flex: 1 }}>
          <div className="lead-workspace-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
            <h3 id="lead-list-title" style={{ fontSize: '1.25rem', fontWeight: '600' }}>Lead workspace</h3>
            <div className="lead-toolbar" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <label htmlFor="lead-search" style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Search</label>
              <input id="lead-search" className="form-input" type="search" placeholder="Name or email" value={search} onChange={(event) => { setSearch(event.target.value); setPagination((current) => ({ ...current, page: 1 })); }} style={{ width: '190px' }} />
              <label htmlFor="lead-source" style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Source</label>
              <select id="lead-source" className="form-select" value={sourceFilter} onChange={(event) => { setSourceFilter(event.target.value); setPagination((current) => ({ ...current, page: 1 })); }} style={{ width: 'auto', minWidth: '135px' }}>
                <option value="all">All sources</option>
                {(analytics?.sources || []).map((item) => <option key={item.source} value={item.source}>{item.source}</option>)}
              </select>
              <label htmlFor="lead-priority" style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Priority</label>
              <select id="lead-priority" className="form-select" value={priorityFilter} onChange={(event) => { setPriorityFilter(event.target.value); setPagination((current) => ({ ...current, page: 1 })); }} style={{ width: 'auto', minWidth: '115px' }}>
                <option value="all">All priorities</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option><option value="closed">Closed</option>
              </select>
              <label htmlFor="lead-sort" style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Sort</label>
              <select id="lead-sort" className="form-select" value={sortBy} onChange={(event) => { setSortBy(event.target.value); setPagination((current) => ({ ...current, page: 1 })); }} style={{ width: 'auto', minWidth: '145px' }}>
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="priority">Priority score</option>
              </select>
              <input ref={fileInputRef} type="file" accept=".csv,text/csv" onChange={importCsv} hidden />
              <button type="button" className="btn btn-secondary" onClick={() => fileInputRef.current?.click()} disabled={importing}><Upload size={15} /> {importing ? 'Importing…' : 'Import CSV'}</button>
              <button type="button" className="btn btn-secondary" onClick={exportCsv}><Download size={15} /> Export CSV</button>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>{pagination.total} records</span>
            </div>
          </div>
          {importSummary && <div role="status" className="import-summary"><strong>CSV import complete:</strong> {importSummary.created} created · {importSummary.skipped} skipped {importSummary.errors.length > 0 && <details><summary>Review {importSummary.errors.length} row issues</summary><ul>{importSummary.errors.map((item) => <li key={item.row}>Row {item.row}: {item.reason}</li>)}</ul></details>}</div>}
          {error && <div role="alert" style={{ color: 'var(--danger)', marginBottom: '1rem' }}>{error}</div>}
          {loading ? <p>Loading leads...</p> : leads.length === 0 ? (
            <div className="glass-panel" style={{ padding: '3rem', textAlign: 'center' }}>
              <Inbox size={32} style={{ color: 'var(--text-muted)', marginBottom: '1rem' }} />
              <h4 style={{ marginBottom: '0.5rem' }}>No leads found</h4>
              <p style={{ color: 'var(--text-muted)' }}>New inquiries submitted through your contact form will appear here.</p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1.5rem' }}>
              {leads.map((lead) => <LeadCard key={lead._id} lead={lead} onClick={setSelectedLead} />)}
            </div>
          )}
          {!loading && pagination.total > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', marginTop: '1.25rem', flexWrap: 'wrap' }}>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Page {pagination.page} of {Math.max(1, pagination.totalPages)} · {pagination.total} matching leads</span>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button className="btn btn-secondary" disabled={pagination.page <= 1 || loading} onClick={() => setPagination((current) => ({ ...current, page: current.page - 1 }))}>Previous</button>
                <button className="btn btn-secondary" disabled={pagination.page >= pagination.totalPages || loading} onClick={() => setPagination((current) => ({ ...current, page: current.page + 1 }))}>Next</button>
              </div>
            </div>
          )}
        </section>
      </main>
      {selectedLead && <LeadModal lead={selectedLead} onClose={() => setSelectedLead(null)} onUpdate={handleUpdateLead} onDelete={handleDeleteLead} />}
    </div>
  );
};

export default Dashboard;
