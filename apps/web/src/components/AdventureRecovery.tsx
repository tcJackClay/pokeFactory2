import { Component, lazy, useSyncExternalStore, type ComponentType, type ErrorInfo, type ReactNode } from 'react';
import { actions } from '../utils/actionClient';
import { progressUi } from '../data/uiStrings';

// React.lazy caches rejected imports. A save re-read cannot repair a missing
// chunk. Leave the original preload event untouched for the update flow.
class AdventureLoadError extends Error {}

export function lazyAdventure<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      return await load();
    } catch (cause) {
      throw new AdventureLoadError(progressUi.resourceFailed, { cause });
    }
  });
}

type RecoveryProps = {
  title: string;
  hint?: string;
  retry: () => void;
  retryLabel?: string;
  onGoTown: () => void;
};

export function AdventureRecoveryPanel({ title, hint, retry, retryLabel, onGoTown }: RecoveryProps) {
  const checking = useSyncExternalStore(actions.subscribe, actions.hasReview);
  return (
    <div className="flex h-full flex-col items-center overflow-y-auto p-5 text-center text-[var(--wf-ink)]">
      <div className="wf-panel my-auto w-full max-w-xs shrink-0 space-y-3 p-4">
        <div role="alert" className="space-y-2">
          <h2 className="break-words text-base font-black">{title}</h2>
          {hint && <p className="text-sm text-[var(--wf-ink-muted)]">{hint}</p>}
        </div>
        {(!checking || retryLabel) && (
          <button type="button" onClick={retry} className="wf-btn wf-btn-cyan h-11 w-full text-sm">
            {retryLabel ?? progressUi.reload}
          </button>
        )}
        <button type="button" onClick={onGoTown} className="wf-btn wf-btn-slate h-11 w-full text-sm">
          {progressUi.town}
        </button>
      </div>
    </div>
  );
}

interface BoundaryProps {
  children: (generation: number) => ReactNode;
  onGoTown: () => void;
  onTopBarStatusChange?: (region: string, balls: number) => void;
}

type BoundaryState = { failure: 'resource' | 'render' | null; generation: number };

export class AdventureRecovery extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { failure: null, generation: 0 };

  static getDerivedStateFromError(error: unknown) {
    return { failure: error instanceof AdventureLoadError ? 'resource' : 'render' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[AdventureRecovery]', error, info.componentStack);
    this.props.onTopBarStatusChange?.('自由冒险', 0);
  }

  render() {
    const { failure, generation } = this.state;
    if (!failure) return this.props.children(generation);
    const resource = failure === 'resource';
    return (
      <AdventureRecoveryPanel
        title={resource ? progressUi.resourceFailed : progressUi.displayFailed}
        hint={resource ? progressUi.resourceHint : progressUi.displayHint}
        retryLabel={resource ? progressUi.reloadPage : progressUi.reload}
        retry={() => {
          if (resource) window.location.reload();
          else this.setState({ failure: null, generation: generation + 1 });
        }}
        onGoTown={this.props.onGoTown}
      />
    );
  }
}
