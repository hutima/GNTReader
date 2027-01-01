import { useAppStore } from '@/state/store';
import { useSheetDrag } from './useSheetDrag';
import { editionNames, readingParts } from './variants';

const Greek = ({ children }: { children: string }) => <span className="grc" lang="el">{children}</span>;

/** One variant note, opened from its letter in the text. */
export function VariantSheet() {
  const close = () => useAppStore.getState().openPanel('none');
  const variant = useAppStore((s) => s.variant);
  const { sheetProps } = useSheetDrag(close);
  if (!variant) return null;
  const { letter, ref, note: [, text, editions, readings] } = variant.shown;
  const title = `Variant ${letter}, ${variant.book} ${ref}`;
  return (
    <div className="sheet-backdrop" onClick={close}>
      <section
        className="panel-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        {...sheetProps}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="grabber">{title}</div>
        <div className="panel-desktop-actions">
          <button type="button" className="close" aria-label="Close variant note" onClick={close}>✕</button>
        </div>
        <div className="settings variant-note">
          <section className="settings-section">
            <h3>Printed here</h3>
            <p><Greek>{text}</Greek></p>
            <p className="settings-note">{editionNames(editions)}</p>
          </section>
          <section className="settings-section">
            <h3>{readings.length > 1 ? 'Other readings' : 'Other reading'}</h3>
            {readings.map(([reading, who]) => {
              const [say, greek] = readingParts(reading, text);
              return (
                <div key={`${reading} ${who}`}>
                  <p>{say}{say && greek && (reading.startsWith('+ verses') ? ': ' : ' ')}{greek && <Greek>{greek}</Greek>}</p>
                  <p className="settings-note">{editionNames(who)}</p>
                </div>
              );
            })}
          </section>
          <p className="settings-note">These are differences between printed editions, not a list of manuscripts.</p>
        </div>
      </section>
    </div>
  );
}
