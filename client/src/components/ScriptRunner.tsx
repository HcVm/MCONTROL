import { RuntimePanel } from './RuntimePanel';

export function ScriptRunner({ projectIndex }: { projectIndex: number }) {
  return <RuntimePanel projectIndex={projectIndex} />;
}
