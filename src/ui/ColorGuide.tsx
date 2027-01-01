import type { ReactNode } from 'react';
import { useAppStore } from '@/state/store';
import { useSheetDrag } from './useSheetDrag';

/** The reader's own classes, so that the guide always shows the colors in use. */
const ROLES: readonly (readonly [cls: string, label: string, help: string])[] = [
  ['syn-s', 'Subject', 'Who or what the clause is about. Colored also where it stands in another clause, if the source links it.'],
  ['syn-v', 'Verb', 'The verb of the tapped clause. It can be a participle or an infinitive, which is then underlined too.'],
  ['syn-o', 'Object', 'Whom or what the verb acts on.'],
  ['syn-io', 'Indirect object', 'To or for whom.'],
  ['syn-p', 'Predicate', 'What the subject is or is like; also a linking verb, “is”.'],
  ['syn-adv', 'Adverbial', 'When, where, how or why; most prepositional phrases.'],
  ['syn-aux', 'Outside the clause', 'An address, “behold”, or a topic named first. In the Septuagint, a helping verb.'],
  ['syn-other', 'Other', 'A part that fits none of these.'],
];

function Row({ swatch, label, children }: { swatch: string; label: string; children: ReactNode }) {
  return (
    <div className="guide-row">
      <dt><span className={`syn-chip ${swatch}`}>{label}</span></dt>
      <dd>{children}</dd>
    </div>
  );
}

const Word = ({ cls = '', children }: { cls?: string; children: string }) => <span className={`guide-word ${cls}`}>{children}</span>;

const Greek = ({ children }: { children: string }) => <span className="grc" lang="el">{children}</span>;

/** What the highlighting of a tapped word means, opened from the top bar. */
export function ColorGuide() {
  const close = () => useAppStore.getState().openPanel('none');
  const syntaxOn = useAppStore((s) => s.syntaxHighlight);
  const { sheetProps } = useSheetDrag(close);
  return (
    <div className="sheet-backdrop" onClick={close}>
      <section
        className="panel-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Highlight colors"
        {...sheetProps}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="grabber">Highlight colors</div>
        <div className="panel-desktop-actions">
          <button type="button" className="close" aria-label="Close highlight colors" onClick={close}>✕</button>
        </div>
        <div className="settings">
          {!syntaxOn && (
            <p className="settings-note">Highlighting is off now. Turn on “Syntax highlight” in Settings to see it.</p>
          )}
          <section className="settings-section">
            <h3>Example</h3>
            <p className="guide-example grc" lang="el">
              <span className="clause same-subject">
                <Word cls="opens-clause">ἐν</Word> ᾧ καὶ <Word cls="syn-s closes-clause">ὑμεῖς</Word>
              </span>{' '}
              <span className="clause current">
                <Word cls="opens-clause participle-verb guide-tapped">ἀκούσαντες</Word> <Word cls="syn-o">τὸν</Word>{' '}
                <Word cls="syn-o closes-clause">λόγον</Word>
              </span>{' … '}
              <span className="clause same-subject"><Word cls="finite-verb">ἐσφραγίσθητε</Word></span>
            </p>
            <p className="settings-note">
              From Ephesians 1:13, with <Greek>ἀκούσαντες</Greek> “having heard” tapped: a participle, so it is underlined. Its clause has the object in green. The subject,{' '}
              <Greek>ὑμεῖς</Greek> “you”, stands in the clause around it, whose verb is orange: “you were sealed”.
            </p>
          </section>

          <section className="settings-section">
            <h3>The tapped clause: what each part does</h3>
            <dl className="guide-list">
              {ROLES.map(([cls, label, help]) => <Row key={cls} swatch={cls} label={label}>{help}</Row>)}
            </dl>
            <p className="settings-note">Words that only join or introduce the clause, such as <Greek>καί</Greek>, have no color.</p>
          </section>

          <section className="settings-section">
            <h3>The rest of the sentence</h3>
            <dl className="guide-list">
              <Row swatch="clause same-subject" label="Strong yellow">A clause with the same subject as the tapped one.</Row>
              <Row swatch="clause" label="Pale yellow">A clause with another subject, or one the source does not name.</Row>
              <Row swatch="finite-verb" label="Finite verb">
                A verb with a person of its own, such as “he said”. The main verb is one of these. Greek only, like the next two.
              </Row>
              <Row swatch="participle-verb" label="Participle">“Saying”, “the one who says”: it goes with a noun or with another verb. Underlined in the tapped clause too.</Row>
              <Row swatch="infinitive-verb" label="Infinitive">“To say”: it usually completes or explains another word. Underlined in the tapped clause too.</Row>
              <div className="guide-row">
                <dt><strong>[ ]</strong></dt>
                <dd>Where a clause begins and ends. One clause can stand inside another.</dd>
              </div>
            </dl>
          </section>

          <section className="settings-section">
            <h3>Who a pronoun refers to</h3>
            <p className="settings-note">
              Tap a pronoun in the Greek New Testament, such as <Greek>αὐτός</Greek> “he” or <Greek>ὅς</Greek> “who”. Where the source links it to the
              word it stands for (its antecedent), the word details name that word and its verse under “Refers to”. In <Greek>αὐτοῖς</Greek> “to
              them” in Mark 9:4, that is Jesus, Peter, James and John. The link is the source editors’ reading.
            </p>
            <dl className="guide-list">
              <Row swatch="antecedent" label="Blue outline">
                The word the tapped pronoun refers to. Tap <Greek>ὅς</Greek> “who” in Hebrews 1:3, and <Greek>υἱῷ</Greek> “Son” in 1:2 is outlined.
              </Row>
            </dl>
            <p className="settings-note">
              If the pronoun is also the subject of its clause, that word is filled in blue too when it stands in the same sentence.
            </p>
          </section>

          <section className="settings-section">
            <h3>Finding the main verb in Greek</h3>
            <p className="settings-note">
              Start with the verbs filled in orange, and the red or purple one if the tapped clause has a finite verb. Set aside those in clauses that
              open with a word such as <Greek>ὅτι</Greek> “that”, <Greek>ἵνα</Greek> “so that”, <Greek>εἰ</Greek> “if”, <Greek>ὅτε</Greek> “when” or <Greek>ὅς</Greek> “who”: these depend on another
              clause. What is left is usually the main verb. A sentence can have several, or none where “is” is left out.
            </p>
          </section>

          <section className="settings-section">
            <h3>Good to know</h3>
            <p className="settings-note">
              In Hebrew, a “sentence” is always one verse, as its source goes by verses. In the Septuagint the colors come from
              labels made by machine, so take them as provisional. The English text has no highlighting.
            </p>
          </section>
        </div>
      </section>
    </div>
  );
}
