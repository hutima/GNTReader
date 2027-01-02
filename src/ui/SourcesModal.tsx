import type { ReactNode } from 'react';
import { useSheetDrag } from './useSheetDrag';

function Link({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>;
}

const CC_BY = <Link href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Link>;
const CC_BY_SA = <Link href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</Link>;

/**
 * Sources and licences of the texts and data, opened from Settings. A short form of
 * docs/data-sources-and-licenses.md: change both together.
 */
export function SourcesModal({ onClose }: { onClose: () => void }) {
  const { sheetProps } = useSheetDrag(onClose);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section
        className="panel-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Sources"
        {...sheetProps}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="grabber">Sources</div>
        <div className="panel-desktop-actions">
          <button type="button" className="close" aria-label="Close sources" onClick={onClose}>✕</button>
        </div>
        <div className="settings sources">
          <section className="settings-section">
            <h3>English</h3>
            <p className="settings-note">
              <strong>Berean Standard Bible (BSB)</strong>, public domain, from{' '}
              <Link href="https://berean.bible/">berean.bible</Link>, loaded through the{' '}
              <Link href="https://bible.helloao.org/">Free Use Bible API</Link>. The word-by-word view uses the
              publisher&apos;s translation tables.
            </p>
            <p className="settings-note">
              <strong>The BSB text shown here is modified.</strong> The BSB capitalizes pronouns for God (He, You, My).
              This app shows them in lowercase unless they start a sentence or a quotation. Titles such as Holy One
              keep their capitals, and section headings are unchanged. LORD is set in small capitals. No words are changed.
            </p>
            <p className="settings-note">
              <strong>World English Bible Updated</strong>, public domain, from{' '}
              <Link href="https://ebible.org/bible/details.php?id=engwebu">eBible.org</Link>, for most books that only the
              Greek Old Testament has. The words are unchanged; the verses carry Swete&apos;s numbers.
            </p>
            <p className="settings-note">
              <strong>Machine translation</strong> made for this app, for Tobit (Sinaiticus), Odes, Psalms of Solomon and the
              Old Greek of Daniel, Susanna and Bel. No person has checked it. It follows the licence of its Greek, {CC_BY_SA}.
            </p>
          </section>

          <section className="settings-section">
            <h3>Greek New Testament</h3>
            <p className="settings-note">
              SBL Greek New Testament, © Society of Biblical Literature, {CC_BY}, with grammar, syntax and glosses from{' '}
              <Link href="https://github.com/Clear-Bible/macula-greek">MACULA Greek</Link>, {CC_BY}. The glosses are
              modified: pronouns for God are in lowercase, as in the BSB text above.
            </p>
            <p className="settings-note">
              Variant notes from the apparatus of the{' '}
              <Link href="https://github.com/LogosBible/SBLGNT">SBL Greek New Testament</Link>, © Society of Biblical
              Literature and Logos Bible Software, {CC_BY}. They are modified: rearranged into one file per book, with
              the names of the editions and the words “adds” and “leaves out” written out.
            </p>
          </section>

          <section className="settings-section">
            <h3>Hebrew Old Testament</h3>
            <p className="settings-note">
              Westminster Leningrad Codex, public domain, with grammar, syntax and glosses from{' '}
              <Link href="https://github.com/Clear-Bible/macula-hebrew">MACULA Hebrew</Link>, {CC_BY}. The glosses
              are modified: each English word stands at the part of the Hebrew or Aramaic word it translates.
            </p>
          </section>

          <section className="settings-section">
            <h3>Greek Old Testament</h3>
            <p className="settings-note">
              Henry Barclay Swete, <em>The Old Testament in Greek</em>, digitized by the{' '}
              <Link href="https://github.com/OpenGreekAndLatin/First1KGreek/tree/eb81494731fd632f582c4b94634127bdbd596b43/data/tlg0527">
                First Thousand Years of Greek project
              </Link>
              , {CC_BY_SA}. Scan errors and missing passages are verified against the public-domain printed Swete scans on the Internet Archive (
              <Link href="https://archive.org/details/theoldtestamenti00unknuoft">Vol. I</Link>,{' '}
              <Link href="https://archive.org/details/oldtestamenting02swet">Vol. II</Link>,{' '}
              <Link href="https://archive.org/details/oldtestgreek00unknuoft">Vol. III</Link>) and{' '}
              <Link href="https://github.com/sleeptillseven/LXX-Swete">LXX-Swete</Link> by Christoph Jasinski ({CC_BY_SA}).
              The adapted text stays under {CC_BY_SA}.
            </p>
            <p className="settings-note">
              Word analysis is adapted from{' '}
              <Link href="https://github.com/OpenScriptorium/lxx-morph">OpenScriptorium lxx-morph</Link> ({CC_BY}), with text,
              analyses and glosses from <Link href="https://openlxx.org/data/">Open LXX</Link> (CC0) and glosses drawn from{' '}
              <Link href="https://ebible.org/bible/details.php?id=eng-Brenton">Brenton&apos;s Septuagint</Link> (public domain).
              Syntax labels are made by machine and provisional.
            </p>
          </section>

          <section className="settings-section">
            <h3>Dictionaries</h3>
            <p className="settings-note">
              Strong&apos;s Greek and Hebrew dictionaries: public domain, Open Scriptures edition (CC BY-SA). Word origins use the{' '}
              <Link href="https://github.com/morphgnt/strongs-dictionary-xml">edition of Ulrik Sandborg-Petersen</Link> (CC0).
            </p>
            <p className="settings-note">
              Greek definitions:{' '}
              <Link href="https://github.com/biblicalhumanities/Dodson-Greek-Lexicon">Dodson Greek Lexicon</Link>, public domain.
              Hebrew definitions: Brown-Driver-Briggs, public domain, in the{' '}
              <Link href="https://github.com/openscriptures/HebrewLexicon">Open Scriptures edition</Link>, {CC_BY}.
              Some Aramaic entries have a short meaning made for this app, as their windows say.
            </p>
            <p className="settings-note">
              Greek senses: G. Abbott-Smith, A Manual Greek Lexicon of the New Testament (1922), public domain, from the{' '}
              <Link href="https://github.com/translatable-exegetical-tools/Abbott-Smith">digital edition of Translatable Exegetical Tools</Link>.
              The entries were condensed by machine, then checked and corrected. The English is lightly modernized, some verses
              and details are left out, and a few entries with dated or disputed judgments show only the short definition.
            </p>
          </section>

          <section className="settings-section">
            <h3>Fonts</h3>
            <p className="settings-note">
              Gentium Book Plus (SIL International), Noto Serif Hebrew (The Noto Project) and Source Sans 3 (Adobe), SIL Open Font License 1.1.
            </p>
          </section>

          <p className="settings-note">
            The{' '}
            <Link href="https://github.com/hutima/GNTReader/blob/main/docs/data-sources-and-licenses.md">full list</Link>{' '}
            gives exact versions and every change.
          </p>
        </div>
      </section>
    </div>
  );
}
