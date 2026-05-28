import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import { Plus, Play, CheckCircle2, XCircle, Clock, AlertCircle } from 'lucide-react';

export default function Dashboard() {
  const [pipelines, setPipelines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchPipelines();
  }, []);

  const fetchPipelines = async () => {
    try {
      setLoading(true);
      const { data } = await api.get('/pipeline');
      setPipelines(data.pipelines);
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'completed': return <CheckCircle2 size={16} className="status-completed" />;
      case 'failed': return <XCircle size={16} className="status-failed" />;
      case 'running': return <Play size={16} className="status-running" />;
      case 'paused': return <AlertCircle size={16} className="status-paused" />;
      default: return <Clock size={16} className="status-pending" />;
    }
  };

  const getStatusBadgeClass = (status) => {
    switch (status) {
      case 'completed': return 'badge-success';
      case 'failed': return 'badge-danger';
      case 'running': return 'badge-info';
      case 'paused': return 'badge-warning';
      default: return 'badge-neutral';
    }
  };

  const formatStageName = (stage) => {
    if (!stage) return 'Unknown';
    return stage.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  };

  return (
    <div className="animate-fade-in">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
        <div>
          <h1 className="heading-1">Pipeline Dashboard</h1>
          <p className="text-muted">Monitor and manage your AI-native development pipelines.</p>
        </div>
        <Link to="/pipelines/new" className="btn btn-primary" style={{ padding: '0.75rem 1.25rem', fontSize: '1rem' }}>
          <Plus size={20} /> New Pipeline
        </Link>
      </div>

      {error && (
        <div style={{ padding: '16px', backgroundColor: 'var(--status-danger-bg)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: 'var(--radius-md)', marginBottom: '24px', color: 'var(--status-danger)' }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ display: 'grid', gap: '16px' }}>
          {[1,2,3].map(i => (
            <div key={i} className="glass-card" style={{ height: '90px', animation: 'pulse-glow 2s infinite cubic-bezier(0.4, 0, 0.6, 1)', opacity: 0.5 }} />
          ))}
        </div>
      ) : pipelines.length === 0 ? (
        <div className="glass-card" style={{ padding: '64px', textAlign: 'center' }}>
          <div style={{ width: '64px', height: '64px', backgroundColor: 'var(--bg-surface-hover)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
            <Play size={24} color="var(--text-tertiary)" />
          </div>
          <h3 className="heading-2">No pipelines yet</h3>
          <p className="text-muted" style={{ marginBottom: '24px' }}>Create your first pipeline from a feature specification.</p>
          <Link to="/pipelines/new" className="btn btn-secondary">Create Pipeline</Link>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '16px' }}>
          {pipelines.map(pipeline => (
            <Link 
              key={pipeline._id} 
              to={`/pipelines/${pipeline._id}`}
              className="glass-card pipeline-card"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px 24px', cursor: 'pointer', transition: 'all 0.2s', textDecoration: 'none', color: 'inherit' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
                <div style={{ 
                  color: pipeline.status === 'completed' ? 'var(--status-success)' :
                         pipeline.status === 'failed' ? 'var(--status-danger)' :
                         pipeline.status === 'running' ? 'var(--status-info)' :
                         'var(--status-warning)'
                }}>
                  {getStatusIcon(pipeline.status)}
                </div>
                
                <div>
                  <h3 style={{ fontSize: '1.125rem', fontWeight: 600, marginBottom: '4px' }}>
                    {pipeline.specId?.title || 'Unknown Spec'}
                  </h3>
                  <div style={{ display: 'flex', gap: '16px', fontSize: '0.875rem', color: 'var(--text-secondary)', alignItems: 'center' }}>
                    <span>Stage: <strong>{formatStageName(pipeline.currentStage)}</strong></span>
                    <span style={{ width: '4px', height: '4px', borderRadius: '50%', backgroundColor: 'var(--border-color-light)' }} />
                    <span>Started {new Date(pipeline.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                <span className={`badge ${getStatusBadgeClass(pipeline.status)}`}>
                  {pipeline.status}
                </span>
              </div>
            </Link>
          ))}
          <style>{`
            .pipeline-card:hover {
              transform: translateY(-2px);
              border-color: var(--border-color-light);
              box-shadow: var(--shadow-lg);
            }
          `}</style>
        </div>
      )}
    </div>
  );
}
