import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import api from '../api/client';
import { CheckCircle2, Clock, Play, XCircle, ChevronDown, ChevronRight, FileCode, Check, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export default function PipelineDetail() {
  const { id } = useParams();
  const [pipeline, setPipeline] = useState(null);
  const [approvals, setApprovals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expandedStage, setExpandedStage] = useState(null);
  const [polling, setPolling] = useState(false);
  const [files, setFiles] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [approving, setApproving] = useState(false);

  useEffect(() => {
    fetchPipeline();
    const interval = setInterval(() => {
      if (!pipeline || pipeline.status === 'running') {
        fetchPipeline(true);
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [id, pipeline?.status]);

  const fetchPipeline = async (isPoll = false) => {
    try {
      if (!isPoll) setLoading(true);
      setPolling(isPoll);
      const { data } = await api.get(`/pipeline/${id}`);
      setPipeline(data.pipeline);
      setApprovals(data.approvals);
      
      if (data.pipeline.currentStage === 'deploy_approval' || data.pipeline.status === 'completed') {
        fetchFiles();
      }
    } catch (err) {
      if (!isPoll) setError(err.response?.data?.error || err.message);
    } finally {
      if (!isPoll) setLoading(false);
      setPolling(false);
    }
  };

  const fetchFiles = async () => {
    try {
      const { data } = await api.get(`/pipeline/${id}/files`);
      setFiles(data.files);
    } catch (err) {
      console.error(err);
    }
  };

  const handleFetchFileContent = async (filePath) => {
    try {
      const { data } = await api.get(`/pipeline/${id}/file-content`, { params: { filePath } });
      setSelectedFile(data);
    } catch (err) {
      console.error(err);
    }
  };

  const handleApproval = async (checkpoint, decision) => {
    if (approving) return;
    try {
      setApproving(true);
      await api.post(`/approvals/${id}/decide`, {
        checkpoint,
        decision,
        reviewer: 'Admin User',
        comments: decision === 'approved' ? 'Looks good to me.' : 'Needs revision.'
      });
      // After approval, resume pipeline
      if (decision === 'approved') {
        await api.post(`/pipeline/${id}/resume`);
      }
      fetchPipeline();
    } catch (err) {
      alert(err.response?.data?.error || err.message);
    } finally {
      setApproving(false);
    }
  };

  const STAGES = [
    { key: 'spec_validation', label: 'Spec Validation' },
    { key: 'planning', label: 'AI Planning' },
    { key: 'plan_approval', label: 'Plan Approval', requiresApproval: true },
    { key: 'code_generation', label: 'Code Generation' },
    { key: 'test_generation', label: 'Test Generation' },
    { key: 'quality_gates', label: 'Quality Gates' },
    { key: 'deploy_approval', label: 'Deployment Approval', requiresApproval: true },
    { key: 'deployment', label: 'Deployment' }
  ];

  if (loading) return <div>Loading pipeline...</div>;
  if (error) return <div style={{ color: 'red' }}>{error}</div>;
  if (!pipeline) return <div>Pipeline not found</div>;

  return (
    <div className="animate-fade-in">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
        <div>
          <h1 className="heading-1">{pipeline.specId?.title}</h1>
          <p className="text-muted">Pipeline ID: {pipeline._id}</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          {polling && <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)' }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: 'var(--status-info)', animation: 'pulse-glow 2s infinite' }} />
            <span className="text-sm">Polling...</span>
          </div>}
          <span className={`badge badge-${pipeline.status === 'completed' ? 'success' : pipeline.status === 'failed' ? 'danger' : 'info'}`}>
            {pipeline.status.toUpperCase()}
          </span>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 350px', gap: '24px' }}>
        <div>
          <div className="glass-card" style={{ padding: '24px' }}>
            <h2 className="heading-2">Pipeline Stages</h2>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '24px' }}>
              {STAGES.map((s, index) => {
                const stageData = pipeline.stages.find(st => st.stageName === s.key);
                const status = stageData?.status || 'pending';
                const isExpanded = expandedStage === s.key;
                const isApproval = s.requiresApproval;
                const activeApproval = isApproval && status === 'awaiting_approval';

                return (
                  <div key={s.key} style={{ 
                    border: '1px solid var(--border-color)', 
                    borderRadius: 'var(--radius-md)',
                    overflow: 'hidden',
                    borderColor: status === 'running' ? 'var(--primary-accent)' : 'var(--border-color)'
                  }}>
                    <div 
                      onClick={() => setExpandedStage(isExpanded ? null : s.key)}
                      style={{ 
                        display: 'flex', alignItems: 'center', padding: '16px', cursor: 'pointer',
                        backgroundColor: status === 'running' ? 'var(--primary-accent-light)' : 'rgba(0,0,0,0.1)',
                        gap: '16px'
                      }}
                    >
                      <div style={{ 
                        color: status === 'passed' ? 'var(--status-success)' :
                               status === 'failed' ? 'var(--status-danger)' :
                               status === 'running' || status === 'awaiting_approval' ? 'var(--status-info)' : 'var(--text-tertiary)'
                      }}>
                        {status === 'passed' ? <CheckCircle2 size={24} /> :
                         status === 'failed' ? <XCircle size={24} /> :
                         status === 'running' ? <Play size={24} /> :
                         <Clock size={24} />}
                      </div>
                      
                      <div style={{ flex: 1 }}>
                        <h4 style={{ fontWeight: 600 }}>{index + 1}. {s.label}</h4>
                        <span className="text-sm text-muted" style={{ textTransform: 'capitalize' }}>
                          {status.replace('_', ' ')}
                        </span>
                      </div>

                      {isExpanded ? <ChevronDown size={20} /> : <ChevronRight size={20} />}
                    </div>

                    <AnimatePresence>
                      {isExpanded && (
                        <motion.div 
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          style={{ padding: '16px', backgroundColor: 'var(--bg-surface-hover)', borderTop: '1px solid var(--border-color)' }}
                        >
                          {stageData?.error && (
                            <div style={{ color: 'var(--status-danger)', marginBottom: '16px', padding: '12px', background: 'rgba(239,68,68,0.1)', borderRadius: '4px' }}>
                              {stageData.error}
                            </div>
                          )}

                          {activeApproval ? (
                            <div style={{ padding: '16px', background: 'var(--bg-surface)', borderRadius: 'var(--radius-md)', border: '1px dashed var(--status-info)' }}>
                              <h4 style={{ marginBottom: '16px', color: 'var(--status-warning)' }}>Review Required</h4>
                              <p className="text-sm text-muted" style={{ marginBottom: '16px' }}>Please review the generated artifacts before continuing the pipeline.</p>
                              <div style={{ display: 'flex', gap: '12px' }}>
                                <button className="btn btn-success" disabled={approving} onClick={() => handleApproval(s.key, 'approved')}>
                                  <Check size={16} /> Approve & Continue
                                </button>
                                <button className="btn btn-danger" disabled={approving} onClick={() => handleApproval(s.key, 'rejected')}>
                                  <X size={16} /> Reject & Stop
                                </button>
                              </div>
                            </div>
                          ) : (
                            <pre style={{ 
                              background: 'var(--bg-base)', padding: '16px', borderRadius: '4px',
                              overflow: 'auto', fontSize: '0.875rem', fontFamily: 'var(--font-mono)',
                              maxHeight: '400px'
                            }}>
                              {stageData?.output ? JSON.stringify(stageData.output, null, 2) : 'No output available.'}
                            </pre>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div>
          <div className="glass-card" style={{ padding: '24px', position: 'sticky', top: '24px' }}>
            <h2 className="heading-2">Pipeline Summary</h2>
            <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="text-muted">Total Duration</span>
                <span>{pipeline.metadata?.totalDuration || 0} ms</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="text-muted">Tokens Used</span>
                <span>{pipeline.metadata?.totalTokensUsed || 0}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="text-muted">Files Generated</span>
                <span>{pipeline.metadata?.filesGenerated?.length || 0}</span>
              </div>
            </div>

            {files.length > 0 && (
              <div style={{ marginTop: '32px' }}>
                <h3 className="heading-3">Generated Sandbox</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '12px', maxHeight: '300px', overflow: 'auto' }}>
                  {files.map((file, i) => (
                    <button 
                      key={i} 
                      onClick={() => handleFetchFileContent(file.path)}
                      style={{ 
                        display: 'flex', alignItems: 'center', gap: '8px', 
                        padding: '8px', background: 'transparent',
                        border: '1px solid transparent', borderRadius: '4px',
                        cursor: 'pointer', color: 'var(--text-primary)',
                        textAlign: 'left',
                        backgroundColor: selectedFile?.filePath === file.path ? 'var(--primary-accent-light)' : 'transparent',
                        borderColor: selectedFile?.filePath === file.path ? 'var(--primary-accent)' : 'transparent',
                      }}
                    >
                      <FileCode size={16} color="var(--primary-accent)" />
                      <span style={{ fontSize: '0.875rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {file.path}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            
            {approvals.length > 0 && (
              <div style={{ marginTop: '32px' }}>
                <h3 className="heading-3">Approvals</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '12px' }}>
                  {approvals.map(app => (
                    <div key={app._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px', background: 'rgba(0,0,0,0.2)', borderRadius: '4px' }}>
                      <span className="text-sm" style={{ textTransform: 'capitalize' }}>{app.checkpoint.replace('_', ' ')}</span>
                      <span className={`badge badge-${app.decision === 'approved' ? 'success' : app.decision === 'rejected' ? 'danger' : 'warning'}`}>
                        {app.decision}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {selectedFile && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '40px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '900px', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '16px 24px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 className="heading-3" style={{ margin: 0 }}>{selectedFile.filePath}</h3>
              <button onClick={() => setSelectedFile(null)} className="btn btn-secondary" style={{ padding: '4px 8px' }}>Close</button>
            </div>
            <div style={{ flex: 1, overflow: 'auto', padding: '24px' }}>
              <pre style={{ margin: 0, fontFamily: 'var(--font-mono)', fontSize: '0.875rem', color: '#e5e7eb' }}>
                {selectedFile.content}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
