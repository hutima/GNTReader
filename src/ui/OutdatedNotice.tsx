import { useEffect } from 'react';
import { usePwa } from '@/pwa/pwa';
import { useOutdated } from '@/state/outdated';

/** Leaves the chapter being opened, and those next to it, time to be read again by themselves. */
const CHECK_DELAY_MS = 4000;

/** Warns that saved books are from an older version of the app, and downloads them again. */
export function OutdatedNotice({ inSettings = false }: { inSettings?: boolean }) {
  const { outdated, progress, failed, hidden, check, update, hide } = useOutdated();
  const { offline } = usePwa();

  useEffect(() => {
    const timer = window.setTimeout(() => void check(), inSettings ? 0 : CHECK_DELAY_MS);
    return () => clearTimeout(timer);
  }, [check, inSettings]);

  if (!outdated?.books || (hidden && !inSettings)) return null;
  const one = outdated.books === 1;
  return (
    <div className={`outdated-notice${inSettings ? ' in-settings' : ''}`} role="status">
      {progress ? (
        <p>
          Updating saved books…{' '}
          <progress value={progress.done} max={progress.total || 1} />{' '}
          {progress.total ? Math.round((progress.done / progress.total) * 100) : 0}%
        </p>
      ) : (
        <>
          <p>
            {failed
              ? `${outdated.books} saved book${one ? '' : 's'} could not be updated. Check your connection.`
              : `${outdated.books} saved book${one ? ' is' : 's are'} from an older version of the app and lack${one ? 's' : ''} its latest word and clause details.`}
            {offline && ' Connect to the internet to download again.'}
          </p>
          <div className="outdated-actions">
            {!offline && (
              <button type="button" className="mini accept" onClick={() => void update()}>
                {failed ? 'Try again' : `Download again (about ${outdated.megabytes} MB)`}
              </button>
            )}
            {!inSettings && <button type="button" className="mini" onClick={hide}>Later</button>}
          </div>
        </>
      )}
    </div>
  );
}
