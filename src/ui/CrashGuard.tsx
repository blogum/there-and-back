import { Component, type ReactNode } from 'react';

/** Shows a way out instead of a blank page if something in the app breaks. */
export class CrashGuard extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  override render() {
    if (!this.state.broken) return this.props.children;
    return (
      <main className="blank" data-sign="red" style={{ justifyContent: 'center' }}>
        <h1>Something broke</h1>
        <p>Your saved rides are safe. If you were riding, you can carry on after reloading.</p>
        <button className="btn btn-main" onClick={() => location.reload()}>
          Reload
        </button>
      </main>
    );
  }
}
