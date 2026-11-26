/**
 * Cambridge Capture — Popup entry point.
 *
 * Bootstraps the React dashboard, loads persisted consent, and mounts into
 * #root. Runs in the popup context so MediaStreams can be bound to <video>.
 */

import React from 'react';
import ReactDOM from 'react-dom/client';
import { Dashboard } from '@/components/Dashboard';
import '../../styles/popup.css';

if (typeof document !== 'undefined') {
  const root = document.getElementById('root');
  if (root) {
    const reactRoot = ReactDOM.createRoot(root);
    reactRoot.render(<Dashboard />);
  }
}
