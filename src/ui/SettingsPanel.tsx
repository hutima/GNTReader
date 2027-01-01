import { useEffect, useRef, useState } from 'react';
import { useInstallPrompt } from '@/pwa/install';
import { usePwa } from '@/pwa/pwa';
import { downloadAllScripture, type DownloadResult } from '@/io/download';
import { applyBackup, buildBackup, parseBackup } from '@/state/backup';
import {
  READING_SCALE_MAX,
  READING_SCALE_MIN,
  READING_SCALE_STEP,
  useAppStore,
  type ThemeChoice,
} from '@/state/store';
import { useSheetDrag } from './useSheetDrag';
import { OutdatedNotice } from './OutdatedNotice';
import { KnownWordsModal } from './KnownWordsModal';
import { ProgressModal } from './ProgressModal';
import { AboutModal } from './AboutModal';
import { SourcesModal } from './SourcesModal';

const THEMES: { id: ThemeChoice; label: string }[] = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

const STATUS_LABEL: Record<string, string> = {
  idle: '',
  checking: 'Checking for updates…',
  uptodate: 'You have the latest version.',
  error: 'Service worker unavailable in this context.',
};

interface DlState {
  done: number;
  total: number;
  label: string;
}

/**
 * Settings sheet (opened from the header ⚙️): appearance (theme override +
 * reading size), offline download of the whole corpus, the Strong's lexicon
 * entry point, and the app update / cache utilities.
 */
export function SettingsPanel() {
  const openPanel = useAppStore((s) => s.openPanel);
  const openStrongs = useAppStore((s) => s.openStrongs);
  const openTutorial = useAppStore((s) => s.openTutorial);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const readingScale = useAppStore((s) => s.readingScale);
  const setReadingScale = useAppStore((s) => s.setReadingScale);
  const lxxBrackets = useAppStore((s) => s.lxxBrackets);
  const setLxxBrackets = useAppStore((s) => s.setLxxBrackets);
  const syntaxHighlight = useAppStore((s) => s.syntaxHighlight);
  const setSyntaxHighlight = useAppStore((s) => s.setSyntaxHighlight);
  const variantNotes = useAppStore((s) => s.variantNotes);
  const setVariantNotes = useAppStore((s) => s.setVariantNotes);
  const holdToSelect = useAppStore((s) => s.holdToSelect);
  const setHoldToSelect = useAppStore((s) => s.setHoldToSelect);
  const vocabMode = useAppStore((s) => s.vocabMode);
  const setVocabMode = useAppStore((s) => s.setVocabMode);
  const vocabMarkLexeme = useAppStore((s) => s.vocabMarkLexeme);
  const setVocabMarkLexeme = useAppStore((s) => s.setVocabMarkLexeme);
  const resetKnown = useAppStore((s) => s.resetKnown);
  const knownCount = useAppStore((s) => s.knownLexemes.size + s.knownParses.size);
  const [showKnown, setShowKnown] = useState(false);
  const [showProgress, setShowProgress] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [showSources, setShowSources] = useState(false);
  const { status, updateAvailable, checkForUpdate, clearCachesAndReload } = usePwa();
  const { canInstall, isStandalone, isIos, promptInstall } = useInstallPrompt();
  const [showIosHelp, setShowIosHelp] = useState(false);
  const { sheetProps } = useSheetDrag(() => openPanel('none'));

  const [dl, setDl] = useState<DlState | null>(null);
  const [dlResult, setDlResult] = useState<DownloadResult | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [backupStatus, setBackupStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(
    null,
  );
  const backupFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  async function runDownload() {
    abortRef.current = new AbortController();
    setDlResult(null);
    setDl({ done: 0, total: 0, label: '' });
    const res = await downloadAllScripture({
      signal: abortRef.current.signal,
      onProgress: (p) => setDl({ done: p.done, total: p.total, label: p.label }),
    });
    setDl(null);
    setDlResult(res);
  }

  const run = async (key: string, fn: () => Promise<void> | void) => {
    setBusy(key);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  };

  function exportBackup() {
    const data = buildBackup();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `gnt-reader-backup-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setBackupStatus({ kind: 'ok', text: 'Backup exported.' });
  }

  async function importBackup(input: HTMLInputElement) {
    const file = input.files?.[0] ?? null;
    input.value = ''; // allow re-importing the same file later
    if (!file) return;
    const text = await file.text();
    const parsed = parseBackup(text);
    if (!parsed.ok) {
      setBackupStatus({ kind: 'error', text: parsed.error });
      return;
    }
    const summary = applyBackup(parsed.backup);
    const counts: string[] = [];
    if (summary.knownLexemes !== null) counts.push(`${summary.knownLexemes} known words`);
    if (summary.knownParses !== null) counts.push(`${summary.knownParses} known forms`);
    setBackupStatus({
      kind: 'ok',
      text: counts.length ? `Backup restored (${counts.join(', ')}).` : 'Backup restored.',
    });
  }

  const pct = Math.round(readingScale * 100);
  const statusLabel = STATUS_LABEL[status] ?? '';

  return (
    <>
      <div className="sheet-backdrop" onClick={() => openPanel('none')}>
      <section
        className="panel-sheet"
        role="dialog"
        aria-label="Settings"
        {...sheetProps}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="grabber">Settings</div>
        <div className="panel-desktop-actions">
          <button
            type="button"
            className="close"
            aria-label="Close settings"
            onClick={() => openPanel('none')}
          >
            ✕
          </button>
        </div>
        <div className="settings">
          <section className="settings-section">
            <h3>How to use</h3>
            <p className="settings-note">
              Greek OT uses Henry Barclay Swete&apos;s Septuagint, digitized by the{' '}
              <a href="https://github.com/OpenGreekAndLatin/First1KGreek/tree/eb81494731fd632f582c4b94634127bdbd596b43/data/tlg0527">
                First Thousand Years of Greek project
              </a>{' '}
              under <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>.
              Tap an annotated word for its
              lemma and parsing, adapted from{' '}
              <a href="https://github.com/OpenScriptorium/lxx-morph">OpenScriptorium</a>{' '}
              under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.
            </p>
            <p className="settings-note">
              Original, Gloss and Both are the three reading views. Both stacks the original text
              over its English gloss — that&apos;s where vocabulary mode lives.
            </p>
            <p className="settings-note">
              Tap a word for details and syntax highlighting. Press and hold to select text,
              then adjust the selection handles and choose Copy. In Both view, only the original
              text is copied. With vocabulary mode on, double-tap to mark or unmark a known
              word, or use the word&apos;s detail panel.
            </p>
            <div className="settings-actions">
              <button
                type="button"
                className="mini"
                onClick={() => {
                  openTutorial();
                  openPanel('none');
                }}
              >
                Replay tour
              </button>
            </div>
          </section>

          <section className="settings-section">
            <h3>Appearance</h3>
            <div className="settings-row">
              <div className="label">
                <span>Theme</span>
              </div>
              <div className="segmented" role="tablist" aria-label="Theme">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={theme === t.id}
                    className={theme === t.id ? 'on' : ''}
                    onClick={() => setTheme(t.id)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="settings-row">
              <div className="label">
                <span>Reading size</span>
                <small>Scales the scripture text</small>
              </div>
              <div className="stepper">
                <button
                  type="button"
                  aria-label="Decrease reading size"
                  disabled={readingScale <= READING_SCALE_MIN}
                  onClick={() => setReadingScale(readingScale - READING_SCALE_STEP)}
                >
                  A−
                </button>
                <span className="value" aria-live="polite">
                  {pct}%
                </span>
                <button
                  type="button"
                  aria-label="Increase reading size"
                  disabled={readingScale >= READING_SCALE_MAX}
                  onClick={() => setReadingScale(readingScale + READING_SCALE_STEP)}
                >
                  A+
                </button>
              </div>
            </div>
            <div className="settings-row">
              <div className="label">
                <span>LXX restored text</span>
                <small>Show Swete brackets as italics or brackets</small>
              </div>
              <div className="segmented" role="tablist" aria-label="LXX restored text">
                <button
                  type="button"
                  role="tab"
                  aria-selected={!lxxBrackets}
                  className={!lxxBrackets ? 'on' : ''}
                  onClick={() => setLxxBrackets(false)}
                >
                  Italics
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={lxxBrackets}
                  className={lxxBrackets ? 'on' : ''}
                  onClick={() => setLxxBrackets(true)}
                >
                  Brackets
                </button>
              </div>
            </div>
            <div className="settings-row">
              <div className="label">
                <span>Syntax highlight</span>
                <small>Tint a tapped word&apos;s clause by grammatical role, and bracket the other clauses of its sentence (in Hebrew, its verse), stronger where the subject is the same, with their verbs in orange in Greek</small>
              </div>
              <div className="segmented" role="group" aria-label="Syntax highlight">
                <button
                  type="button"
                  aria-pressed={!syntaxHighlight}
                  className={!syntaxHighlight ? 'on' : ''}
                  onClick={() => setSyntaxHighlight(false)}
                >
                  Off
                </button>
                <button
                  type="button"
                  aria-pressed={syntaxHighlight}
                  className={syntaxHighlight ? 'on' : ''}
                  onClick={() => setSyntaxHighlight(true)}
                >
                  On
                </button>
              </div>
            </div>
            <div className="settings-row">
              <div className="label">
                <span>Variant notes</span>
                <small>Small letters in the Greek New Testament where printed editions differ. Main: where Westcott-Hort, Tregelles or Nestle-Aland has another reading. All: also where only other texts differ, mostly the Byzantine</small>
              </div>
              <div className="segmented" role="group" aria-label="Variant notes">
                {(['off', 'main', 'all'] as const).map((setting) => (
                  <button
                    key={setting}
                    type="button"
                    aria-pressed={variantNotes === setting}
                    className={variantNotes === setting ? 'on' : ''}
                    onClick={() => setVariantNotes(setting)}
                  >
                    {setting === 'off' ? 'Off' : setting === 'main' ? 'Main' : 'All'}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="settings-section">
            <h3>Press and hold</h3>
            <p className="settings-note">
              Select text is the default. Mark / gloss restores the previous behaviour: hold to
              toggle known words in Gloss/Both with vocabulary mode on, or reveal the gloss otherwise.
              Tapping a word opens its details and syntax highlighting; tapping it again closes them.
            </p>
            <div className="segmented" role="group" aria-label="Press and hold">
              <button type="button" aria-pressed={holdToSelect}
                className={holdToSelect ? 'on' : ''} onClick={() => setHoldToSelect(true)}>
                Select text
              </button>
              <button type="button" aria-pressed={!holdToSelect}
                className={!holdToSelect ? 'on' : ''} onClick={() => setHoldToSelect(false)}>
                Mark / gloss
              </button>
            </div>
          </section>

          <section className="settings-section">
            <h3>Vocabulary</h3>
            <p className="settings-note">
              In Both mode, hide the gloss under words you&apos;ve marked known, so only the words
              you&apos;re still learning keep a gloss. Mark words (or a single form) from a word&apos;s
              detail panel.
            </p>
            <div className="settings-row">
              <div className="label">
                <span>Vocabulary mode</span>
                <small>Hide glosses for known words (Both mode)</small>
              </div>
              <div className="segmented" role="group" aria-label="Vocabulary mode">
                <button
                  type="button"
                  aria-pressed={!vocabMode}
                  className={!vocabMode ? 'on' : ''}
                  onClick={() => setVocabMode(false)}
                >
                  Off
                </button>
                <button
                  type="button"
                  aria-pressed={vocabMode}
                  className={vocabMode ? 'on' : ''}
                  onClick={() => setVocabMode(true)}
                >
                  On
                </button>
              </div>
            </div>
            {vocabMode && (
              <div className="settings-row">
                <div className="label">
                  <span>Quick marking</span>
                  <small>Double-tap to mark or unmark; also applies to hold-to-mark</small>
                </div>
                <div className="segmented" role="group" aria-label="Quick marking">
                  <button
                    type="button"
                    aria-pressed={!vocabMarkLexeme}
                    className={!vocabMarkLexeme ? 'on' : ''}
                    onClick={() => setVocabMarkLexeme(false)}
                  >
                    This form
                  </button>
                  <button
                    type="button"
                    aria-pressed={vocabMarkLexeme}
                    className={vocabMarkLexeme ? 'on' : ''}
                    onClick={() => setVocabMarkLexeme(true)}
                  >
                    Whole word
                  </button>
                </div>
              </div>
            )}
            <div className="settings-actions">
              <button
                type="button"
                className="mini"
                disabled={knownCount === 0}
                onClick={() => setShowKnown(true)}
              >
                Known words{knownCount > 0 ? ` (${knownCount})` : ''}
              </button>
              <button type="button" className="mini" onClick={() => setShowProgress(true)}>
                Vocabulary progress
              </button>
              <button
                type="button"
                className="mini reject"
                disabled={knownCount === 0}
                onClick={() => resetKnown()}
              >
                Reset
              </button>
            </div>
          </section>

          <section className="settings-section">
            <h3>Offline reading</h3>
            <p className="settings-note">
              Download the entire Greek New Testament and Hebrew Old Testament to this device so it
              works with no connection. This can take a few minutes and use tens of MB.
            </p>
            <OutdatedNotice inSettings />
            {dl ? (
              <>
                <div className="progress" role="status">
                  <progress value={dl.done} max={dl.total || 1} />{' '}
                  {dl.total ? Math.round((dl.done / dl.total) * 100) : 0}%
                  {dl.label ? ` · ${dl.label}` : ''}
                </div>
                <div className="settings-actions">
                  <button type="button" className="mini reject" onClick={() => abortRef.current?.abort()}>
                    Stop
                  </button>
                </div>
              </>
            ) : (
              <div className="settings-actions">
                <button type="button" className="mini accept" onClick={() => void runDownload()}>
                  Download all scripture
                </button>
              </div>
            )}
            {dlResult && (
              <p className="status-line">
                {dlResult.aborted ? 'Stopped' : 'Done'} — {dlResult.completed}/{dlResult.total}{' '}
                chapters cached
                {dlResult.failed.length > 0 ? ` · ${dlResult.failed.length} unavailable` : ''}.
              </p>
            )}
          </section>

          <section className="settings-section">
            <h3>Reference</h3>
            <div className="settings-actions">
              <button type="button" className="mini" onClick={() => openStrongs('')}>
                Browse Strong’s lexicon
              </button>
            </div>
          </section>

          <section className="settings-section">
            <h3>App updates &amp; cache</h3>
            <p className="settings-note">
              A new version installs in the background and is applied only when you choose. If
              something looks stale or broken, check for an update or clear the cache.
            </p>
            <div className="settings-actions">
              <button
                type="button"
                className="mini"
                disabled={busy !== null}
                onClick={() => run('check', checkForUpdate)}
              >
                {busy === 'check' ? 'Checking…' : 'Check for updates'}
              </button>
              <button
                type="button"
                className="mini reject"
                disabled={busy !== null}
                onClick={() => run('reset', clearCachesAndReload)}
                title="Unregister the service worker, delete all caches, and reload from the network"
              >
                {busy === 'reset' ? 'Clearing…' : 'Clear cache & reload'}
              </button>
            </div>
            {updateAvailable && <p className="status-line">An update is ready — see the prompt.</p>}
            {statusLabel && <p className="status-line">{statusLabel}</p>}
          </section>

          <section className="settings-section">
            <h3>Backup</h3>
            <p className="settings-note">
              Save or restore your settings and known-words progress as a JSON file.
            </p>
            <div className="settings-actions">
              <button type="button" className="mini" onClick={exportBackup}>
                Export backup
              </button>
              <button type="button" className="mini" onClick={() => backupFileRef.current?.click()}>
                Import backup
              </button>
              <input
                ref={backupFileRef}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={(e) => void importBackup(e.currentTarget)}
              />
            </div>
            {backupStatus && (
              <p className={backupStatus.kind === 'error' ? 'settings-note error' : 'settings-note'}>
                {backupStatus.text}
              </p>
            )}
          </section>

          {!isStandalone && (canInstall || isIos) && (
            <section className="settings-section">
              <h3>Install app</h3>
              <div className="settings-row">
                <div className="label">
                  <span>Install this app</span>
                  <small>Works offline, opens full screen.</small>
                </div>
                <button
                  type="button"
                  className="mini"
                  onClick={() => (canInstall ? void promptInstall() : setShowIosHelp((v) => !v))}
                >
                  {canInstall ? 'Install' : 'How to install'}
                </button>
              </div>
              {!canInstall && isIos && showIosHelp && (
                <p className="settings-note">
                  Tap the Share button, then &quot;Add to Home Screen&quot;, then Add.
                </p>
              )}
            </section>
          )}

          <section className="settings-section">
            <h3>About</h3>
            <div className="settings-actions">
              <button type="button" className="mini" onClick={() => setShowAbout(true)}>
                About the author
              </button>
              <button type="button" className="mini" onClick={() => setShowSources(true)}>
                Sources
              </button>
            </div>
          </section>
        </div>
      </section>
      </div>
      {showKnown && <KnownWordsModal onClose={() => setShowKnown(false)} />}
      {showProgress && <ProgressModal onClose={() => setShowProgress(false)} />}
      {showSources && <SourcesModal onClose={() => setShowSources(false)} />}
      {showAbout && <AboutModal onClose={() => setShowAbout(false)} />}
    </>
  );
}
