import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { downloadAllScripture, type Corpus, type DownloadProgress, type MissingBooks } from '@/io/download';

/** Before a search over books that are not on the device: download them all first, or search at once. */
export function DownloadPrompt({ corpus, name, missing, onSearch, onClose }: {
  corpus: Corpus; name: string; missing: MissingBooks; onSearch(): void; onClose(): void;
}) {
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [failed, setFailed] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const firstRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    firstRef.current?.focus();
    // Before the word's own window hears it, which would close as well.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      abortRef.current?.abort();
    };
  }, []);

  async function download() {
    const controller = new AbortController();
    abortRef.current = controller;
    setFailed(0);
    setProgress({ done: 0, total: 0, label: '' });
    const result = await downloadAllScripture({ corpus, signal: controller.signal, onProgress: setProgress });
    if (controller.signal.aborted) return;
    setProgress(null);
    if (result.failed.length) setFailed(result.failed.length);
    else onSearch();
  }

  const size = `about ${missing.megabytes} MB`;
  return createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="downloadPromptTitle"
        onClick={event => event.stopPropagation()}>
        <h2 className="modal-title" id="downloadPromptTitle">{progress ? 'Downloading books' : 'This search will be slow'}</h2>
        {progress ? (
          <>
            <div className="progress" role="status">
              <progress value={progress.done} max={progress.total || 1} />{' '}
              {progress.total ? Math.round((progress.done / progress.total) * 100) : 0}%
            </div>
            <p className="hint">The search starts when the download is finished.</p>
            <div className="modal-actions">
              <button type="button" className="mini reject" onClick={onClose}>Stop</button>
            </div>
          </>
        ) : (
          <>
            <p className="hint">{failed > 0
              ? `${failed} ${corpus === 'hbo' ? 'chapter' : 'book'}${failed === 1 ? '' : 's'} could not be downloaded. Check your connection.`
              : `${missing.books.length} of the ${missing.total} ${name} books are not downloaded, so the search has to fetch them one by one. Download them all first (${size})? They then stay on this device, also offline.`}</p>
            <div className="modal-actions">
              <button type="button" className="mini accept" ref={firstRef} onClick={() => void download()}>
                {failed > 0 ? 'Try again' : `Download all (${size})`}
              </button>
              <button type="button" className="mini" onClick={onSearch}>Search anyway</button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
