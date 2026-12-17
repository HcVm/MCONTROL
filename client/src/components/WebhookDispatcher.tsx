import React, { useState, useEffect } from 'react';

interface WebhookDispatcherProps {
  projectIndex: number;
}

export const WebhookDispatcher: React.FC<WebhookDispatcherProps> = ({ projectIndex }) => {
  const [subTab, setSubTab] = useState<'dispatcher' | 'listener'>('dispatcher');

  // Dispatcher States
  const [targetUrl, setTargetUrl] = useState('');
  const [jsonPayload, setJsonPayload] = useState('{\n  "event": "manual_test",\n  "timestamp": ' + Date.now() + ',\n  "data": {\n    "message": "Hello from Mission Control!"\n  }\n}');
  const [triggering, setTriggering] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Listener States
  const [receivedWebhooks, setReceivedWebhooks] = useState<any[]>([]);
  const [selectedWebhookId, setSelectedWebhookId] = useState<string>('');
  const [loadingListener, setLoadingListener] = useState(false);

  const handleTrigger = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetUrl.trim()) return;
    setTriggering(true);
    setErrorMsg('');
    setResult(null);

    let parsedPayload = {};
    try {
      if (jsonPayload.trim()) {
        parsedPayload = JSON.parse(jsonPayload);
      }
    } catch {
      setErrorMsg('Invalid JSON Payload. Please correct syntax before triggering.');
      setTriggering(false);
      return;
    }

    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/webhooks/trigger`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: targetUrl, payload: parsedPayload })
      });
      if (res.ok) {
        const data = await res.json();
        setResult(data);
      } else {
        setErrorMsg('Failed to trigger webhook dispatcher backend service.');
      }
    } catch {
      setErrorMsg('Network error dispatching webhook request.');
    } finally {
      setTriggering(false);
    }
  };

  const fetchReceivedWebhooks = async () => {
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/webhooks/received`);
      if (res.ok) {
        const data = await res.json();
        setReceivedWebhooks(data.webhooks || []);
      }
    } catch (err) {
      console.error('Failed to fetch webhooks', err);
    }
  };

  const handleClearWebhooks = async () => {
    if (!confirm('Are you sure you want to clear all captured webhooks?')) return;
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/webhooks/clear`, { method: 'POST' });
      if (res.ok) {
        setReceivedWebhooks([]);
        setSelectedWebhookId('');
      }
    } catch {
      alert('Failed to clear webhooks.');
    }
  };

  // Poll webhooks when listener is active
  useEffect(() => {
    if (subTab === 'listener') {
      fetchReceivedWebhooks();
      const interval = setInterval(fetchReceivedWebhooks, 3000);
      return () => clearInterval(interval);
    }
  }, [subTab, projectIndex]);

  const selectedWebhook = receivedWebhooks.find(w => w.id === selectedWebhookId);

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <div>
          <h2 style={styles.title}>Webhook Pipeline Cockpit</h2>
          <p style={styles.subtitle}>Dispatch simulated payloads to target webhooks or monitor incoming requests locally</p>
        </div>
      </div>

      {/* Sub tabs navigation */}
      <div style={styles.tabBar}>
        <button
          onClick={() => setSubTab('dispatcher')}
          style={{
            ...styles.tabItem,
            ...(subTab === 'dispatcher' ? styles.tabItemActive : {})
          }}
        >
          🚀 Dispatcher HUD
        </button>
        <button
          onClick={() => {
            setSubTab('listener');
            setLoadingListener(true);
            fetchReceivedWebhooks().finally(() => setLoadingListener(false));
          }}
          style={{
            ...styles.tabItem,
            ...(subTab === 'listener' ? styles.tabItemActive : {})
          }}
        >
          📥 Incoming Listener HUD
        </button>
      </div>

      {subTab === 'dispatcher' ? (
        <div style={styles.layout}>
          {/* Left Column: Form Config */}
          <div className="glass-panel" style={styles.formPanel}>
            <h3 style={styles.sectionTitle}>Webhook Configuration</h3>
            <form onSubmit={handleTrigger} style={styles.form}>
              <div style={styles.formGroup}>
                <label style={styles.formLabel}>Target Webhook URL</label>
                <input
                  type="url"
                  required
                  placeholder="https://api.example.com/webhooks/listener"
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                  disabled={triggering}
                  style={styles.input}
                />
              </div>
              
              <div style={styles.formGroup}>
                <label style={styles.formLabel}>JSON Payload POST Body</label>
                <textarea
                  rows={10}
                  value={jsonPayload}
                  onChange={(e) => setJsonPayload(e.target.value)}
                  disabled={triggering}
                  style={styles.textarea}
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                disabled={triggering || !targetUrl.trim()}
                style={styles.submitBtn}
              >
                {triggering ? 'Dispatching Test webhook...' : '🚀 Dispatch Webhook Event'}
              </button>
            </form>
          </div>

          {/* Right Column: Audit Response Details */}
          <div className="glass-panel" style={styles.auditPanel}>
            <h3 style={styles.sectionTitle}>HTTP Audit Response</h3>
            {errorMsg && (
              <div style={styles.errorBanner}>
                ⚠️ {errorMsg}
              </div>
            )}

            {result ? (
              <div style={styles.resultDetails}>
                <div style={styles.metricsRow}>
                  <div style={styles.metricCard}>
                    <span style={styles.metricLabel}>HTTP Status</span>
                    <span 
                      style={{
                        ...styles.metricValue,
                        color: result.status >= 200 && result.status < 300 ? '#10b981' : '#f87171'
                      }}
                    >
                      {result.status} {result.statusText}
                    </span>
                  </div>
                  <div style={styles.metricCard}>
                    <span style={styles.metricLabel}>Latency</span>
                    <span style={styles.metricValue}>{result.latencyMs} ms</span>
                  </div>
                </div>

                <div style={{ marginTop: '16px' }}>
                  <h4 style={styles.subTitle}>Headers</h4>
                  <div style={styles.headersBlock}>
                    {Object.entries(result.headers || {}).map(([key, val]) => (
                      <div key={key} style={styles.headerRow}>
                        <span style={styles.headerKey}>{key}:</span>
                        <span style={styles.headerVal}>{String(val)}</span>
                      </div>
                    ))}
                    {Object.keys(result.headers || {}).length === 0 && (
                      <span style={{ fontSize: '13px', fontStyle: 'italic', color: 'var(--color-smoke)' }}>No headers returned.</span>
                    )}
                  </div>
                </div>

                <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', flexGrow: 1, overflow: 'hidden' }}>
                  <h4 style={styles.subTitle}>Response Body</h4>
                  <pre style={styles.bodyConsole}>
                    {typeof result.body === 'object' 
                      ? JSON.stringify(result.body, null, 2) 
                      : String(result.body || 'Empty response')}
                  </pre>
                </div>
              </div>
            ) : (
              <div style={styles.empty}>Configure a webhook and click dispatch to review latency metrics.</div>
            )}
          </div>
        </div>
      ) : (
        <div style={styles.layout}>
          {/* Left Column: Received requests */}
          <div className="glass-panel" style={styles.formPanel}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={styles.sectionTitle}>Captured Webhooks ({receivedWebhooks.length})</h3>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button onClick={fetchReceivedWebhooks} className="btn btn-secondary" style={{ padding: '4px 10px', fontSize: '12px' }}>
                  🔄 Refresh
                </button>
                <button 
                  onClick={handleClearWebhooks} 
                  className="btn btn-secondary" 
                  disabled={receivedWebhooks.length === 0} 
                  style={{ padding: '4px 10px', fontSize: '12px', color: '#f87171' }}
                >
                  🗑️ Clear All
                </button>
              </div>
            </div>

            <div style={styles.webhookListContainer}>
              <div style={styles.listenerBanner}>
                📡 <strong>Local Endpoint:</strong> <code style={styles.endpointCode}>POST http://localhost:5000/api/webhooks/listener</code>
              </div>

              {loadingListener ? (
                <div style={styles.empty}>Scanning queue...</div>
              ) : receivedWebhooks.length > 0 ? (
                <div style={styles.cardList}>
                  {receivedWebhooks.map(wh => {
                    const isSelected = wh.id === selectedWebhookId;
                    const dateStr = new Date(wh.receivedAt).toLocaleTimeString();
                    return (
                      <div 
                        key={wh.id} 
                        onClick={() => setSelectedWebhookId(wh.id)}
                        style={{
                          ...styles.webhookCard,
                          ...(isSelected ? styles.webhookCardActive : {})
                        }}
                      >
                        <div style={styles.cardHeader}>
                          <span style={styles.methodBadge}>{wh.method}</span>
                          <span style={styles.cardTime}>{dateStr}</span>
                        </div>
                        <div style={styles.cardPath}>{wh.path}</div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div style={styles.empty}>
                  No webhooks captured yet. Send requests to the endpoint to inspect them.
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Webhook Details */}
          <div className="glass-panel" style={styles.auditPanel}>
            <h3 style={styles.sectionTitle}>Request Payload Inspector</h3>
            {selectedWebhook ? (
              <div style={styles.resultDetails}>
                <div style={styles.metricsRow}>
                  <div style={styles.metricCard}>
                    <span style={styles.metricLabel}>Method & Path</span>
                    <span style={styles.metricValue}>{selectedWebhook.method} {selectedWebhook.path}</span>
                  </div>
                  <div style={styles.metricCard}>
                    <span style={styles.metricLabel}>Captured At</span>
                    <span style={styles.metricValue}>{new Date(selectedWebhook.receivedAt).toLocaleString()}</span>
                  </div>
                </div>

                <div style={{ marginTop: '16px' }}>
                  <h4 style={styles.subTitle}>HTTP Headers</h4>
                  <div style={styles.headersBlock}>
                    {Object.entries(selectedWebhook.headers || {}).map(([key, val]) => (
                      <div key={key} style={styles.headerRow}>
                        <span style={styles.headerKey}>{key}:</span>
                        <span style={styles.headerVal}>{String(val)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {Object.keys(selectedWebhook.query || {}).length > 0 && (
                  <div style={{ marginTop: '16px' }}>
                    <h4 style={styles.subTitle}>Query Parameters</h4>
                    <div style={styles.headersBlock}>
                      {Object.entries(selectedWebhook.query || {}).map(([key, val]) => (
                        <div key={key} style={styles.headerRow}>
                          <span style={styles.headerKey}>{key}:</span>
                          <span style={styles.headerVal}>{String(val)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', flexGrow: 1, overflow: 'hidden' }}>
                  <h4 style={styles.subTitle}>POST Body Payload</h4>
                  <pre style={styles.bodyConsole}>
                    {selectedWebhook.body 
                      ? typeof selectedWebhook.body === 'object'
                        ? JSON.stringify(selectedWebhook.body, null, 2)
                        : String(selectedWebhook.body)
                      : 'Empty Body'}
                  </pre>
                </div>
              </div>
            ) : (
              <div style={styles.empty}>Select a webhook from the left list to audit header & body payload metadata.</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  container: {
    padding: '24px',
    fontFamily: 'var(--font-dm-sans)',
  },
  header: {
    marginBottom: '16px',
  },
  title: {
    fontSize: '24px',
    fontWeight: 500,
    color: 'var(--color-paper)',
    margin: 0,
  },
  subtitle: {
    fontSize: '14px',
    color: 'var(--color-smoke)',
    margin: '4px 0 0 0',
  },
  tabBar: {
    display: 'flex',
    gap: '12px',
    marginBottom: '20px',
    borderBottom: '1px solid rgba(229, 229, 229, 0.08)',
    paddingBottom: '8px',
  },
  tabItem: {
    background: 'transparent',
    border: 'none',
    color: 'var(--color-mist)',
    padding: '8px 16px',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: 500,
    transition: 'color 0.2s',
  },
  tabItemActive: {
    color: 'var(--color-paper)',
    borderBottom: '2px solid var(--color-paper)',
  },
  layout: {
    display: 'grid',
    gridTemplateColumns: 'var(--tool-columns, minmax(0, 1fr) minmax(0, 1fr))',
    gap: '24px',
    height: 'var(--tool-height, calc(100vh - 180px))',
  },
  formPanel: {
    padding: '20px',
    display: 'flex',
    flexDirection: 'column',
    overflowY: 'auto',
  },
  auditPanel: {
    padding: '20px',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
  },
  sectionTitle: {
    fontSize: '12px',
    color: 'var(--color-smoke)',
    fontWeight: 700,
    letterSpacing: '0.5px',
    margin: 0,
    textTransform: 'uppercase',
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
    marginTop: '16px',
  },
  formGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
  },
  formLabel: {
    fontSize: '13px',
    color: 'var(--color-smoke)',
    fontWeight: 500,
  },
  input: {
    background: 'var(--color-void)',
    border: '1px solid rgba(229,229,229,0.08)',
    borderRadius: '10px',
    padding: '10px 14px',
    color: 'var(--color-bone)',
    fontSize: '14px',
    outline: 'none',
  },
  textarea: {
    background: 'var(--color-void)',
    border: '1px solid rgba(229,229,229,0.08)',
    borderRadius: '10px',
    padding: '12px',
    color: 'var(--color-bone)',
    fontSize: '13px',
    fontFamily: 'monospace',
    outline: 'none',
    resize: 'none',
  },
  submitBtn: {
    padding: '10px 24px',
    fontSize: '14px',
    borderRadius: 'var(--radius-pill)',
    alignSelf: 'flex-start',
    marginTop: '10px',
  },
  errorBanner: {
    background: 'rgba(239,68,68,0.08)',
    border: '1px solid rgba(239,68,68,0.2)',
    padding: '12px',
    borderRadius: '10px',
    color: '#f87171',
    fontSize: '13px',
    marginBottom: '16px',
  },
  resultDetails: {
    display: 'flex',
    flexDirection: 'column',
    flexGrow: 1,
    overflow: 'hidden',
  },
  metricsRow: {
    display: 'flex',
    gap: '16px',
  },
  metricCard: {
    flexGrow: 1,
    background: 'var(--color-void)',
    border: '1px solid rgba(229,229,229,0.06)',
    borderRadius: '8px',
    padding: '12px',
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  metricLabel: {
    fontSize: '11px',
    color: 'var(--color-smoke)',
    textTransform: 'uppercase',
  },
  metricValue: {
    fontSize: '15px',
    fontWeight: 600,
    color: 'var(--color-bone)',
    wordBreak: 'break-all',
  },
  subTitle: {
    fontSize: '13px',
    fontWeight: 600,
    color: 'var(--color-smoke)',
    margin: '0 0 8px 0',
  },
  headersBlock: {
    maxHeight: '120px',
    overflowY: 'auto',
    background: 'rgba(255,255,255,0.01)',
    border: '1px solid rgba(229,229,229,0.04)',
    borderRadius: '8px',
    padding: '10px',
  },
  headerRow: {
    display: 'flex',
    gap: '8px',
    fontSize: '12px',
    lineHeight: '1.4',
  },
  headerKey: {
    color: 'var(--color-mist)',
    fontWeight: 500,
  },
  headerVal: {
    color: 'var(--color-smoke)',
    wordBreak: 'break-all',
  },
  bodyConsole: {
    flexGrow: 1,
    overflow: 'auto',
    background: 'rgba(10, 10, 10, 0.95)',
    borderRadius: '8px',
    padding: '12px',
    border: '1px solid rgba(229,229,229,0.06)',
    color: '#38bdf8',
    fontFamily: 'monospace',
    fontSize: '12px',
    margin: 0,
  },
  empty: {
    fontSize: '13px',
    color: 'var(--color-smoke)',
    fontStyle: 'italic',
    marginTop: '12px',
  },
  webhookListContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    marginTop: '12px',
  },
  listenerBanner: {
    background: 'rgba(255,255,255,0.03)',
    border: '1px solid rgba(229,229,229,0.06)',
    borderRadius: '8px',
    padding: '10px 14px',
    fontSize: '13px',
    color: 'var(--color-bone)',
  },
  endpointCode: {
    color: '#38bdf8',
    background: 'rgba(0,0,0,0.2)',
    padding: '2px 6px',
    borderRadius: '4px',
    fontFamily: 'monospace',
  },
  cardList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  webhookCard: {
    padding: '12px',
    background: 'rgba(255,255,255,0.01)',
    border: '1px solid rgba(229,229,229,0.04)',
    borderRadius: '8px',
    cursor: 'pointer',
    transition: 'background 0.2s',
  },
  webhookCardActive: {
    background: 'rgba(255,255,255,0.05)',
    borderColor: 'rgba(229,229,229,0.15)',
  },
  cardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '6px',
  },
  methodBadge: {
    background: 'rgba(56, 189, 248, 0.1)',
    border: '1px solid rgba(56, 189, 248, 0.2)',
    color: '#38bdf8',
    fontSize: '10px',
    fontWeight: 700,
    padding: '2px 6px',
    borderRadius: '4px',
    textTransform: 'uppercase',
  },
  cardTime: {
    fontSize: '11px',
    color: 'var(--color-smoke)',
  },
  cardPath: {
    fontSize: '13px',
    color: 'var(--color-bone)',
    fontFamily: 'monospace',
  },
};
