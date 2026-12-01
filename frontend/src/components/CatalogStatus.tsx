import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { activeCatalog, checkCatalogUpdate, saveCatalogUpdate, type CatalogUpdate } from '../lib/catalogSnapshot';

export default function CatalogStatus({ active, locked }: { active: boolean; locked: boolean }) {
  const [update, setUpdate] = useState<CatalogUpdate | null>(null);
  const [dismissedHash, setDismissedHash] = useState<string>();
  const [error, setError] = useState('');

  useEffect(() => {
    if (!active) return;
    let request: AbortController | undefined;
    function check() {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      void checkCatalogUpdate(AbortSignal.any([controller.signal, AbortSignal.timeout(6000)]))
        .then(candidate => {
          if (!controller.signal.aborted) {
            setUpdate(candidate);
            setError('');
          }
        })
        .catch(() => { /* Keep the accepted catalog during a failed background check. */ });
    }
    check();
    window.addEventListener('online', check);
    return () => {
      request?.abort();
      window.removeEventListener('online', check);
    };
  }, [active]);

  if (!active || !update || update.hash === dismissedHash) return null;
  const candidate = update;
  function apply() {
    try {
      saveCatalogUpdate(candidate);
      window.location.reload();
    } catch {
      setError('Could not save the catalog on this device. Try again.');
    }
  }

  return <div className="pwa-banner catalog-update-banner">
    <RefreshCw size={17} aria-hidden="true"/>
    <span role="status">{error || `Catalog revision ${candidate.revision} is available. You’re using revision ${activeCatalog.revision}.`}</span>
    <div className="catalog-update-actions">
      <button className="text-button" onClick={() => setDismissedHash(candidate.hash)}>Later</button>
      <button className="text-button" disabled={locked} onClick={apply}>Update and reload</button>
    </div>
  </div>;
}
