import { tr } from '../language';
import { useState } from 'react';
import { Page } from './operations';
import { projectApi, request, useData, message, demo } from './operationsApi';
interface Capture {
  id: string;
  method: string;
  path: string;
  receivedAt: string;
  body: unknown;
  query: object;
  headers: object;
}
interface Result {
  status: number;
  statusText: string;
  latencyMs: number;
  headers: object;
  body: unknown;
}
const json = (v: unknown) => JSON.stringify(v, null, 2);
function Details({ value }: { value: Capture | Result }) {
  const headers = Object.fromEntries(
    Object.entries(value.headers || {}).map(([k, v]) => [
      k,
      /auth|cookie|token|key|secret|signature/i.test(k) ? '••••••' : v,
    ]),
  );
  return (
    <section className="op-panel">
      <h2>
        {'method' in value ? (
          value.method + ' ' + value.path
        ) : (
          <span className={value.status >= 200 && value.status < 300 ? 'ok' : 'pending'}>
            {value.status} {value.statusText} · {value.latencyMs} ms
          </span>
        )}
      </h2>
      {'receivedAt' in value && <p>{new Date(value.receivedAt).toLocaleString(document.documentElement.lang)}</p>}
      <pre>{typeof value.body === 'string' ? value.body : json(value.body)}</pre>
      <details>
        <summary>{tr("Headers")}</summary>
        <pre>{json(headers)}</pre>
      </details>
      {'query' in value && (
        <details>
          <summary>{tr("Query parameters")}</summary>
          <pre>{json(value.query)}</pre>
        </details>
      )}
    </section>
  );
}
function Inbox({ base }: { base: string }) {
  const [paused, pause] = useState(false);
  const [search, find] = useState('');
  const [id, select] = useState('');
  const [issue, setIssue] = useState('');
  const [clearing, clear] = useState(false);
  const { data, loading, error, refresh } = useData<{ webhooks: Capture[] }>(
    base + 'received',
    paused ? 0 : 3000,
  );
  const rows = (data?.webhooks ?? []).filter((w) =>
    (w.method + ' ' + w.path + ' ' + json(w.body)).toLowerCase().includes(search.toLowerCase()),
  );
  const selected = rows.find((w) => w.id === id) ?? rows[0];
  async function remove() {
    if (!confirm(tr('Clear all captured requests from the shared listener?'))) return;
    clear(true);
    setIssue('');
    try {
      await request(base + 'clear', {});
      select('');
      refresh();
    } catch (e) {
      setIssue(message(e));
    } finally {
      clear(false);
    }
  }
  return (
    <>
      <p>{demo ? tr('Simulated inbox') : tr('Shared listener · http://localhost:5000/api/webhooks/listener')}</p>
      <div className="op-bar">
        <input
          type="search"
          placeholder={tr("Find requests")}
          value={search}
          onChange={(e) => find(e.target.value)}
        />
        <button onClick={() => pause(!paused)}>{paused ? tr('Resume') : tr('Pause')}</button>
        <button onClick={refresh}>{tr("Refresh")}</button>
        <button disabled={loading || clearing || !data?.webhooks.length} onClick={remove}>
          {tr("Clear all")}
        </button>
      </div>
      {(issue || error) && <p role="alert">{issue || error}</p>}
      <div className="op-split">
        <section className="op-panel inbox">
          {rows.map((w) => (
            <button key={w.id} aria-pressed={selected?.id === w.id} onClick={() => select(w.id)}>
              <strong>
                {w.method} {w.path}
              </strong>
              <small>{new Date(w.receivedAt).toLocaleString(document.documentElement.lang)}</small>
            </button>
          ))}
          {!rows.length && <p>{loading ? tr('Loading…') : tr('No matching requests.')}</p>}
        </section>
        {selected && <Details value={selected} />}
      </div>
    </>
  );
}
export function WebhookDispatcher({ projectIndex }: { projectIndex: number }) {
  const base = projectApi(projectIndex) + 'webhooks/';
  const [inbox, open] = useState(false);
  const [url, target] = useState(demo ? 'https://store.example.invalid/orders' : '');
  const [payload, edit] = useState(
    json(
      demo
        ? { event: 'order.paid', orderId: 1042, currency: 'PEN' }
        : { event: 'manual_test', timestamp: new Date().toISOString() },
    ),
  );
  const [result, show] = useState<Result>();
  const [error, report] = useState('');
  const [busy, setBusy] = useState(false);
  async function send(format = false) {
    report('');
    show(undefined);
    try {
      const body = JSON.parse(payload);
      if (format) {
        edit(json(body));
        return;
      }
      if (!/^https?:\/\//i.test(url)) throw new Error(tr('Enter an HTTP or HTTPS URL.'));
      setBusy(true);
      show(await request<Result>(base + 'trigger', { url, payload: body }));
    } catch (e) {
      report(e instanceof SyntaxError ? 'Invalid JSON. Check the request body.' : message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page title="Webhooks" subtitle={demo ? tr('Local simulation') : tr('HTTP requests')} error={inbox ? '' : error}>
      <nav className="tool-tabs">
        <button aria-pressed={!inbox} onClick={() => open(false)}>
          {tr("Send request")}
        </button>
        <button aria-pressed={inbox} onClick={() => open(true)}>
          {tr("Inbox")}
        </button>
      </nav>
      {inbox ? (
        <Inbox base={base} />
      ) : (
        <>
          {demo && <p>{tr("Requests stay in this tab. Send an event to inspect it in the inbox.")}</p>}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <div className="op-bar">
              <strong>POST</strong>
              <input
                type="url"
                required
                readOnly={demo}
                disabled={busy}
                placeholder="https://…"
                aria-label={tr("Destination URL")}
                value={url}
                onChange={(e) => {
                  target(e.target.value);
                  show(undefined);
                }}
              />
              <button className="primary" disabled={busy}>
                {busy ? tr('Sending…') : demo ? tr('Simulate POST') : tr('Send POST')}
              </button>
            </div>
            <div className="op-split">
              <section className="op-panel">
                <div className="tool-row">
                  <strong>{tr("JSON body")}</strong>
                  <button type="button" disabled={busy} onClick={() => send(true)}>
                    {tr("Format JSON")}
                  </button>
                </div>
                <textarea
                  spellCheck={false}
                  aria-label={tr("JSON body")}
                  rows={15}
                  disabled={busy}
                  value={payload}
                  onChange={(e) => {
                    edit(e.target.value);
                    show(undefined);
                  }}
                />
              </section>
              {result ? (
                <Details value={result} />
              ) : (
                <section className="op-panel">
                  <h2>{tr("Response")}</h2>
                  <p>
                    {busy
                      ? tr('Waiting for response…')
                      : tr('Send a request to inspect its status, headers and body.')}
                  </p>
                </section>
              )}
            </div>
          </form>
        </>
      )}
    </Page>
  );
}
