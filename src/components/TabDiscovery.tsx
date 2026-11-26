/**
 * TabDiscovery — real browser tab discovery via chrome.tabs.query.
 *
 * Lists every tab the extension can see. Selecting a tab stores it as the
 * capture source; actual tab capture happens only after explicit consent +
 * start (via chrome.tabs.captureTab in the popup context).
 */

import { useEffect } from 'react';
import { useCaptureStore } from '@/stores/capture';

interface Props {
  selectedTabId: number | null;
  onSelect: (tabId: number) => void;
}

export function TabDiscovery({
  selectedTabId,
  onSelect,
}: Props) {
  const { tabs, isLoadingTabs, state, clearError, discoverTabs } =
    useCaptureStore();
  const { error } = state;

  useEffect(() => {
    void discoverTabs();
    return () => void clearError();
  }, [discoverTabs, clearError]);

  return (
    <section className="panel glass">
      <h2>
        <span className="source-badge">tab</span>
        Browser tabs
      </h2>

      {isLoadingTabs ? (
        <div className="empty">
          <div className="placeholder">Discovering tabs…</div>
        </div>
      ) : tabs.length === 0 ? (
        <div className="empty">
          <div className="placeholder">
            {error?.code === 'tab_query_failed'
              ? 'Unable to query tabs.'
              : 'No tabs available.'}
          </div>
          <button
            className="btn btn-outline btn-icon"
            onClick={() => void discoverTabs()}
          >
            ↻ Retry
          </button>
        </div>
      ) : (
        <div className="source-list">
          {tabs.map((tab) => {
            const selected = tab.id === selectedTabId;
            return (
              <div
                key={tab.id}
                className={`source-item ${selected ? 'selected' : ''}`}
                onClick={() => onSelect(tab.id)}
              >
                <div className="source-info">
                  <div className="source-name">
                    {tab.title || '(no title)'}
                  </div>
                  <div className="source-meta">
                    {tab.url ? new URL(tab.url).hostname : 'unknown host'}
                  </div>
                  {tab.active && (
                    <div className="tab-url">active tab</div>
                  )}
                </div>
                <div className="source-badge">
                  {selected ? 'selected' : tab.active ? 'active' : ''}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
