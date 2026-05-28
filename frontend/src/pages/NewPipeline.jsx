import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import { UploadCloud, Code, FileText, CheckCircle, AlertCircle, Play } from 'lucide-react';

export default function NewPipeline() {
  const navigate = useNavigate();
  const [content, setContent] = useState('');
  const [title, setTitle] = useState('');
  const [format, setFormat] = useState('markdown');
  const [validationResult, setValidationResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleValidate = async () => {
    if (!content.trim()) {
      setError('Please provide specification content');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      // Create spec first
      const { data } = await api.post('/specs', {
        title: title || 'Untitled Specification',
        content,
        format
      });

      setValidationResult(data);
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleStartPipeline = async () => {
    if (!validationResult?.spec?._id) return;

    if (!validationResult.validation.isValid) {
      setError('Cannot start pipeline with invalid specification');
      return;
    }

    try {
      setLoading(true);
      const { data } = await api.post('/pipeline/start', {
        specId: validationResult.spec._id
      });
      navigate(`/pipelines/${data._id}`);
    } catch (err) {
      setError(err.response?.data?.error || err.message);
      setLoading(false);
    }
  };

  return (
    <div className="animate-fade-in" style={{ maxWidth: '800px' }}>
      <h1 className="heading-1">New Pipeline</h1>
      <p className="text-muted" style={{ marginBottom: '32px' }}>Define your feature specification to initialize the AI development pipeline.</p>

      {error && (
        <div style={{ padding: '16px', backgroundColor: 'var(--status-danger-bg)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: 'var(--radius-md)', marginBottom: '24px', color: 'var(--status-danger)' }}>
          {error}
        </div>
      )}

      <div className="glass-card" style={{ padding: '32px', marginBottom: '24px' }}>
        <div style={{ marginBottom: '20px' }}>
          <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, marginBottom: '8px', color: 'var(--text-secondary)' }}>Spec Title</label>
          <input
            type="text"
            className="input-base"
            placeholder="e.g. User Authentication Module"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div style={{ marginBottom: '20px' }}>
          <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, marginBottom: '8px', color: 'var(--text-secondary)' }}>Format</label>
          <div style={{ display: 'flex', gap: '12px' }}>
            {['markdown', 'yaml', 'json'].map(f => (
              <label key={f} style={{
                display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer',
                padding: '12px 16px', borderRadius: 'var(--radius-md)',
                backgroundColor: format === f ? 'var(--primary-accent-light)' : 'rgba(0,0,0,0.2)',
                border: `1px solid ${format === f ? 'var(--primary-accent)' : 'var(--border-color)'}`,
                flex: 1
              }}>
                <input
                  type="radio"
                  name="format"
                  value={f}
                  checked={format === f}
                  onChange={() => setFormat(f)}
                  style={{ display: 'none' }}
                />
                <span style={{ textTransform: 'capitalize', fontWeight: format === f ? 600 : 400, margin: '0 auto' }}>
                  {f}
                </span>
              </label>
            ))}
          </div>
        </div>

        <div style={{ marginBottom: '24px' }}>
          <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, marginBottom: '8px', color: 'var(--text-secondary)' }}>
            Specification Content
          </label>
          <textarea
            className="input-base"
            style={{ minHeight: '300px', resize: 'vertical', fontFamily: 'var(--font-mono)' }}
            placeholder={`Enter your spec here...\n\nExample:\n# Objective\nImplement user signup\n\n# User Story\nAs a user I want to sign up.\n\n# Business Rules\n- Password > 8 chars\n\n# Acceptance Criteria\n- Returns 201 on success`}
            value={content}
            onChange={(e) => setContent(e.target.value)}
          />
        </div>

        <button
          onClick={handleValidate}
          disabled={loading || !content.trim()}
          className="btn btn-secondary"
          style={{ width: '100%' }}
        >
          {loading ? 'Validating...' : 'Parse & Validate Spec'}
        </button>
      </div>

      {validationResult && (
        <div className="glass-card animate-fade-in" style={{ padding: '32px' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div style={{
                width: '40px', height: '40px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                backgroundColor: validationResult.validation.isValid ? 'var(--status-success-bg)' : 'var(--status-danger-bg)',
                color: validationResult.validation.isValid ? 'var(--status-success)' : 'var(--status-danger)'
              }}>
                {validationResult.validation.isValid ? <CheckCircle size={24} /> : <AlertCircle size={24} />}
              </div>
              <div>
                <h3 className="heading-3" style={{ margin: 0 }}>
                  {validationResult.validation.isValid ? 'Validation Passed' : 'Validation Failed'}
                </h3>
                <p className="text-muted text-sm">Parsed {validationResult.validation.summary?.sectionsFound?.length || 0} sections</p>
              </div>
            </div>

            {validationResult.validation.isValid && (
              <button
                onClick={handleStartPipeline}
                disabled={loading}
                className="btn btn-primary"
                style={{ animation: 'pulse-glow 2s infinite' }}
              >
                <Play size={18} /> {loading ? 'Starting...' : 'Start Pipeline Run'}
              </button>
            )}
          </div>

          {!validationResult.validation.isValid && validationResult.validation.errors?.length > 0 && (
            <div style={{ marginBottom: '24px' }}>
              <h4 style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--status-danger)', marginBottom: '8px', paddingLeft: '8px' }}>Errors</h4>
              <ul style={{ listStylePos: 'inside', color: 'var(--text-secondary)', paddingLeft: '16px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {validationResult.validation.errors.map((e, i) => <li key={i}>{e}</li>)}
              </ul>
            </div>
          )}

          {validationResult.validation.warnings?.length > 0 && (
            <div>
              <h4 style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--status-warning)', marginBottom: '8px', paddingLeft: '8px' }}>Warnings</h4>
              <ul style={{ listStylePos: 'inside', color: 'var(--text-secondary)', paddingLeft: '16px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {validationResult.validation.warnings.map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
