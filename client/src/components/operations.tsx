import { tr } from '../language';
import type { ReactNode } from 'react';
import { demo } from './operationsApi';
import { RefreshCw } from 'lucide-react';
import './operations.css';
export function Page({
  title,
  subtitle,
  error,
  refresh,
  busy,
  children,
  actions,
}: {
  title: string;
  subtitle: string;
  error: string;
  refresh?: () => void;
  busy?: boolean;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="overview tools ops">
      <header className="overview-title">
        <div>
          <div className="project-line">
            {subtitle}
            {demo && <span>Demo</span>}
          </div>
          <h1>{title}</h1>
        </div>
        <div className="tool-actions">
          {actions}
          {refresh && (
            <button className="btn btn-secondary" disabled={busy} onClick={refresh}>
              <RefreshCw size={15} />
              {tr("Refresh")}
            </button>
          )}
        </div>
      </header>
      {error && <p role="alert">{tr(error)}</p>}
      {children}
    </div>
  );
}
