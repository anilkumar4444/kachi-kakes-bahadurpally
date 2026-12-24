import { Component } from 'react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div style={{ maxWidth: 680, margin: '64px auto', padding: 28, background: '#fff', border: '1.5px solid #eadcd0', borderRadius: 16, fontFamily: 'sans-serif', color: '#3b2318' }}>
          <h2 style={{ marginTop: 0, color: '#9b2c2c' }}>Something went wrong rendering this page</h2>
          <pre style={{ background: '#fdf2f2', padding: 14, borderRadius: 10, overflowX: 'auto', fontSize: 13 }}>
            {String(this.state.error?.message || this.state.error)}
          </pre>
          <button
            onClick={() => window.location.reload()}
            style={{ marginTop: 12, padding: '10px 18px', borderRadius: 999, border: 'none', background: '#3b2318', color: '#fff', cursor: 'pointer', fontWeight: 600 }}
          >
            Reload Page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
