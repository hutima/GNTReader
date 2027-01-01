import { useEffect, useState } from 'react';
import { loadStrongs, strongLabel, strongsEntry, type StrongsEntry } from '@/io/strongs';

/** A Hebrew Strong's entry behind an LXX word: the number opens it in the lexicon. */
export function HebrewLoan({ number, onOpen }: { number: string; onOpen: (query: string) => void }) {
  const [entry, setEntry] = useState<StrongsEntry | undefined>();

  useEffect(() => {
    let cancelled = false;
    setEntry(undefined);
    loadStrongs('hbo')
      .then(() => { if (!cancelled) setEntry(strongsEntry('hbo', number)); })
      .catch(() => { /* offline and not installed: the number alone still shows */ });
    return () => { cancelled = true; };
  }, [number]);

  return (
    <>
      <button type="button" className="link" onClick={() => onOpen(number)}>{strongLabel(number)}</button>
      {entry && <> <span className="hbo" lang="he" dir="rtl">{entry.lemma}</span>
        {entry.translit && <> <span lang="hbo-Latn">{entry.translit}</span></>}</>}
    </>
  );
}
