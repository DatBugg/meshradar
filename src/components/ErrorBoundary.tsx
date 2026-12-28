import { Component, type ErrorInfo, type ReactNode } from 'react';
import { clearPersistedState } from '../storage';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Unexpected runtime error',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('MeshRadar ErrorBoundary caught:', error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          padding: '1.5rem',
          background: 'var(--bg-canvas, #0b1b13)',
          color: 'var(--text-primary, #e6faee)',
          fontFamily: 'var(--font-sans, system-ui, sans-serif)',
        }}
      >
        <div
          style={{
            maxWidth: 520,
            width: '100%',
            background: 'var(--bg-surface, #11261b)',
            border: '1px solid var(--rf-bad, #ff5d6c)',
            borderRadius: 10,
            padding: '1.25rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.85rem',
          }}
        >
          <div
            style={{
              fontFamily: 'var(--font-mono, monospace)',
              fontSize: '0.8rem',
              color: 'var(--rf-bad, #ff5d6c)',
              fontWeight: 700,
              letterSpacing: '0.06em',
            }}
          >
            RF-926 // FAULT RECOVERY
          </div>
          <h1 style={{ margin: 0, fontSize: '1.15rem' }}>
            MeshRadar encountered an unexpected error
          </h1>
          <pre
            style={{
              margin: 0,
              padding: '0.65rem',
              background: 'var(--bg-inset, #08140e)',
              borderRadius: 6,
              fontSize: '0.78rem',
              overflowX: 'auto',
              color: 'var(--text-secondary, #a8d5bc)',
            }}
          >
            {this.state.message}
          </pre>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => window.location.reload()}
            >
              Reload App
            </button>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => {
                void clearPersistedState().finally(() => window.location.reload());
              }}
            >
              Reset Local IndexedDB &amp; Reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}
