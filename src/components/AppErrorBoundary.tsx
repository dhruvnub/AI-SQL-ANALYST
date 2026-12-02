import { Component, type ReactNode } from 'react';

export class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;

    return (
      <main className="mx-auto grid min-h-dvh max-w-lg content-center gap-4 px-6">
        <h1 className="text-2xl font-semibold">AI SQL Analyst could not continue</h1>
        <p role="alert" className="text-[var(--text-secondary)]">
          Reload to restart the app. A dataset saved on this device can be restored after reload.
        </p>
        <button
          type="button"
          className="w-fit rounded-lg border border-[var(--surface-border)] px-4 py-2"
          onClick={() => window.location.reload()}
        >
          Reload app
        </button>
      </main>
    );
  }
}
