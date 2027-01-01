import type { ShownVariant, VariantSetting } from '@/ui/variants';
import { create } from 'zustand';
import { z } from 'zod';
import type { ReadingToken, Testament } from '@/domain/schema';
import { readerBook } from '@/io/englishLxx';
import { LXX_BOOKS, type OtEdition } from '@/io/lxxBooks';
import type { SearchQuery } from '@/search/morphology';

/**
 * App state. Small and flat; chapter data itself lives in the loader caches
 * (src/io/sources.ts + IndexedDB), not here. Position and display mode
 * persist to localStorage (docs/config.md).
 */

export type DisplayMode = 'original' | 'gloss' | 'both';

export const PositionSchema = z.object({
  testament: z.enum(['gnt', 'ot']),
  bookNum: z.number().int().positive(),
  chapter: z.number().int().positive(),
  edition: z.enum(['hebrew', 'lxx', 'bsb']).optional(),
}).refine(
  (ref) => ref.edition !== 'lxx' || (ref.testament === 'ot' &&
    LXX_BOOKS.some((book) => book.num === ref.bookNum && ref.chapter <= book.chapters)),
  { message: 'Unknown Septuagint chapter.' },
);

const DisplayModeSchema = z.enum(['original', 'gloss', 'both']);

export type ThemeChoice = 'system' | 'light' | 'dark';
const ThemeSchema = z.enum(['system', 'light', 'dark']);

const POSITION_KEY = 'gr:lastRef';
const MODE_KEY = 'gr:displayMode';
const THEME_KEY = 'gr:theme';
const SCALE_KEY = 'gr:readingScale';
const SYNTAX_KEY = 'gr:syntax';
const VARIANTS_KEY = 'gr:variants';
const VOCAB_KEY = 'gr:vocab';
const VOCAB_MARK_KEY = 'gr:vocabMarkLexeme';
const HOLD_SELECT_KEY = 'gr:holdToSelect';
const KNOWN_LEX_KEY = 'gr:knownLexemes';
const KNOWN_PARSE_KEY = 'gr:knownParses';
const TUTORIAL_KEY = 'gr:tutorialSeen';
const LXX_BRACKETS_KEY = 'gr:lxxBrackets';

export type KnownScope = 'lexeme' | 'parse';

/** Reading font-size multiplier bounds (settings; iOS-safe — CSS var, not zoom). */
export const READING_SCALE_MIN = 0.8;
export const READING_SCALE_MAX = 1.8;
export const READING_SCALE_STEP = 0.1;

function clampScale(n: number): number {
  const r = Math.round(n * 10) / 10;
  return Math.min(READING_SCALE_MAX, Math.max(READING_SCALE_MIN, r));
}

/** Joel and Malachi have a chapter more or less in English: stay within the edition. */
function clampChapter(testament: Testament, bookNum: number, chapter: number, edition: OtEdition): number {
  if (edition === 'lxx') return chapter;
  return Math.min(chapter, readerBook(testament, bookNum, edition)?.chapters ?? chapter);
}

function loadPosition(): z.infer<typeof PositionSchema> {
  try {
    const raw = localStorage.getItem(POSITION_KEY);
    if (raw) return PositionSchema.parse(JSON.parse(raw));
  } catch {
    /* fall through to default */
  }
  return { testament: 'gnt', bookNum: 4, chapter: 1 }; // John 1 (bundled fixture)
}

function loadMode(): DisplayMode {
  try {
    const raw = localStorage.getItem(MODE_KEY);
    if (raw) {
      const parsed = DisplayModeSchema.parse(raw);
      return parsed === 'gloss' ? 'both' : parsed;
    }
  } catch {
    /* fall through to default */
  }
  return 'both';
}

function loadLxxBrackets(): boolean {
  try {
    return localStorage.getItem(LXX_BRACKETS_KEY) === 'on';
  } catch {
    return false;
  }
}

function loadTheme(): ThemeChoice {
  try {
    const raw = localStorage.getItem(THEME_KEY);
    if (raw) return ThemeSchema.parse(raw);
  } catch {
    /* fall through to default */
  }
  return 'system';
}

function loadScale(): number {
  try {
    const raw = localStorage.getItem(SCALE_KEY);
    if (raw) {
      const n = Number(raw);
      if (Number.isFinite(n)) return clampScale(n);
    }
  } catch {
    /* fall through to default */
  }
  return 1;
}

function loadSyntax(): boolean {
  try {
    // Default ON — the highlight is only shown for a tapped word.
    return localStorage.getItem(SYNTAX_KEY) !== 'off';
  } catch {
    return true;
  }
}

function loadVariantNotes(): VariantSetting {
  try {
    const saved = localStorage.getItem(VARIANTS_KEY);
    return saved === 'off' || saved === 'all' ? saved : 'main';
  } catch {
    return 'main';
  }
}

function loadVocab(): boolean {
  try {
    // Default ON — vocabulary mode is the first-run reading experience.
    return localStorage.getItem(VOCAB_KEY) !== 'off';
  } catch {
    return true;
  }
}

function loadHoldToSelect(): boolean {
  try {
    // New and existing installations default to native selection.
    return localStorage.getItem(HOLD_SELECT_KEY) !== 'off';
  } catch {
    return true;
  }
}

function loadVocabMarkLexeme(): boolean {
  try {
    // Default off — long-press marks just this parsed form.
    return localStorage.getItem(VOCAB_MARK_KEY) === 'on';
  } catch {
    return false;
  }
}

const TutorialSeenSchema = z.enum(['on', 'off']);

function loadTutorialSeen(): boolean {
  try {
    const raw = localStorage.getItem(TUTORIAL_KEY);
    if (raw) return TutorialSeenSchema.parse(raw) === 'on';
  } catch {
    /* fall through to default */
  }
  return false;
}

function loadKnownSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const arr: unknown = JSON.parse(raw);
      if (Array.isArray(arr)) return new Set(arr.filter((x): x is string => typeof x === 'string'));
    }
  } catch {
    /* fall through to empty */
  }
  return new Set();
}

function safeSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode / quota — persistence is best-effort */
  }
}

/**
 * `visibleChapter` (the chapter the reader is actually scrolled to, distinct
 * from the last *navigated* `chapter` — see Reader.tsx / anchor.ts, FL-008)
 * changes on every scroll tick, so its `gr:lastRef` write is debounced; a
 * `pagehide` listener flushes it immediately so closing the tab never loses
 * the last few hundred ms of reading position. `navigate`/`restorePosition`
 * cancel any pending debounce — they already write `gr:lastRef` immediately
 * and must not be clobbered by a stale debounced write landing afterward.
 */
export const LAST_REF_DEBOUNCE_MS = 500;
let lastRefTimer: ReturnType<typeof setTimeout> | null = null;
let pendingLastRef: z.infer<typeof PositionSchema> | null = null;

function flushLastRefWrite(): void {
  if (lastRefTimer != null) {
    clearTimeout(lastRefTimer);
    lastRefTimer = null;
  }
  if (pendingLastRef) {
    safeSet(POSITION_KEY, JSON.stringify(pendingLastRef));
    pendingLastRef = null;
  }
}

function cancelPendingLastRefWrite(): void {
  if (lastRefTimer != null) {
    clearTimeout(lastRefTimer);
    lastRefTimer = null;
  }
  pendingLastRef = null;
}

function scheduleLastRefWrite(pos: z.infer<typeof PositionSchema>): void {
  pendingLastRef = pos;
  if (lastRefTimer != null) clearTimeout(lastRefTimer);
  lastRefTimer = setTimeout(flushLastRefWrite, LAST_REF_DEBOUNCE_MS);
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushLastRefWrite);
}

/**
 * Reflect the theme choice onto the root element: an explicit `data-theme`
 * override wins over the `prefers-color-scheme` media query; 'system' removes
 * it so the OS setting is followed. See src/styles.css.
 */
export function applyTheme(theme: ThemeChoice): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = theme;
}

/** Reflect the reading scale onto the root as the `--reading-scale` variable. */
export function applyReadingScale(scale: number): void {
  if (typeof document === 'undefined') return;
  document.documentElement.style.setProperty('--reading-scale', String(scale));
}

export type PanelView = 'none' | 'picker' | 'search' | 'strongs' | 'settings' | 'colors' | 'variant';

interface AppState {
  testament: Testament;
  edition: OtEdition;
  bookNum: number;
  chapter: number;
  /** Chapter the reader is actually scrolled to right now — may lag `chapter`
   *  while a range spans multiple chapters. Never feeds back into navigation
   *  or the Reader's load effect (FL-008). Drives the header title, the
   *  picker's current-chapter highlight, and the persisted last-read ref. */
  visibleChapter: number;
  /** Verse to scroll to after a navigation (search click-through). */
  targetVerse: number | string | null;
  displayMode: DisplayMode;
  theme: ThemeChoice;
  /** Reading font-size multiplier (applied via CSS var, not viewport zoom). */
  readingScale: number;
  /** Highlight a tapped word's clause, coloured by grammatical role. */
  syntaxHighlight: boolean;
  /** Which textual variants of the Greek New Testament get a letter. */
  variantNotes: VariantSetting;
  /** The note open in its sheet, with its book's name. */
  variant: { book: string; shown: ShownVariant } | null;
  /** Vocabulary mode: hide the gloss under known words in Both mode. */
  vocabMode: boolean;
  /** When true, a long-press marks the whole lexeme known; else just the parse. */
  vocabMarkLexeme: boolean;
  /** Native text selection; off restores hold-to-mark / reveal-gloss. */
  holdToSelect: boolean;
  /** Render Swete LXX restoration brackets literally (off = render as italics). */
  lxxBrackets: boolean;
  /** Known dictionary headwords (lexeme keys) and known exact forms (parse keys). */
  knownLexemes: Set<string>;
  knownParses: Set<string>;
  /** Whether the first-launch tutorial has ever been dismissed (persisted). */
  tutorialSeen: boolean;
  /** Whether the tutorial overlay is currently showing (first run, or replay). */
  tutorialOpen: boolean;
  selectedToken: ReadingToken | null;
  /** The details sheet was swiped away; its word stays selected and highlighted. */
  detailHidden: boolean;
  panel: PanelView;
  /** Prefill for the Strong's panel (detail-panel click-through). */
  strongsQuery: string;
  /** Whether word lists show families of words (session only). */
  wordFamilies: boolean;
  setWordFamilies: (on: boolean) => void;
  /** One-shot prefill for the search panel ("find occurrences"). */
  searchPrefill: SearchQuery | null;
  /** Where a prefilled search runs at once: `lxx:1`, `gnt:4` or `hbo:1` for a book, or a whole testament. */
  searchTarget: string | null;

  navigate(testament: Testament, bookNum: number, chapter: number, verse?: number | string, edition?: OtEdition): void;
  /**
   * Restore a saved position (backup import) without navigate()'s other UI
   * panel-closing side effect. A restored passage clears transient selection.
   */
  restorePosition(testament: Testament, bookNum: number, chapter: number, edition?: OtEdition): void;
  /** Reader scroll tracking only (FL-008) — never call this to navigate. */
  setVisibleChapter(chapter: number): void;
  clearTargetVerse(): void;
  setDisplayMode(mode: DisplayMode): void;
  setTheme(theme: ThemeChoice): void;
  setReadingScale(scale: number): void;
  setSyntaxHighlight(on: boolean): void;
  setVariantNotes(setting: VariantSetting): void;
  openVariant(book: string, shown: ShownVariant): void;
  setVocabMode(on: boolean): void;
  setVocabMarkLexeme(on: boolean): void;
  setHoldToSelect(on: boolean): void;
  setLxxBrackets(on: boolean): void;
  markKnown(scope: KnownScope, key: string): void;
  unmarkKnown(scope: KnownScope, key: string): void;
  resetKnown(): void;
  /** Bulk-replace both known-word sets wholesale (backup import). */
  restoreKnown(lexemes: string[], parses: string[]): void;
  /** Dismiss the tutorial (Skip tour / Get started) — marks it seen, persisted. */
  closeTutorial(): void;
  /** Reopen the tutorial (Settings → Replay tour). Does not reset "seen". */
  openTutorial(): void;
  /**
   * Persist "seen" the moment the tutorial is first shown, without closing
   * it. Called from TutorialModal's mount effect when it auto-opens on
   * first launch, so a session that ends before the user dismisses it (e.g.
   * the mandatory update modal reloading the app) doesn't leave the flag
   * unset and cause the tour to auto-fire again next launch (fire-once).
   */
  markTutorialSeen(): void;
  selectToken(token: ReadingToken | null): void;
  /** A tap on a word in the text: selects it, or clears it when it is the selected one. */
  tapToken(token: ReadingToken): void;
  hideDetail(): void;
  openPanel(panel: PanelView): void;
  openStrongs(query: string): void;
  openSearch(prefill?: SearchQuery, target?: string): void;
  openSettings(): void;
  consumeSearchPrefill(): void;
}

const initial = loadPosition();
const tutorialSeenInitial = loadTutorialSeen();

export const useAppStore = create<AppState>((set) => ({
  testament: initial.testament,
  edition: initial.edition ?? 'hebrew',
  bookNum: initial.bookNum,
  chapter: initial.chapter,
  visibleChapter: initial.chapter,
  targetVerse: null,
  displayMode: loadMode(),
  theme: loadTheme(),
  readingScale: loadScale(),
  syntaxHighlight: loadSyntax(),
  variantNotes: loadVariantNotes(),
  variant: null,
  vocabMode: loadVocab(),
  vocabMarkLexeme: loadVocabMarkLexeme(),
  holdToSelect: loadHoldToSelect(),
  lxxBrackets: loadLxxBrackets(),
  knownLexemes: loadKnownSet(KNOWN_LEX_KEY),
  knownParses: loadKnownSet(KNOWN_PARSE_KEY),
  tutorialSeen: tutorialSeenInitial,
  tutorialOpen: !tutorialSeenInitial,
  selectedToken: null,
  detailHidden: false,
  panel: 'none',
  strongsQuery: '',
  wordFamilies: false,
  searchPrefill: null,
  searchTarget: null,

  navigate(testament, bookNum, chapter, verse, edition = 'hebrew') {
    chapter = clampChapter(testament, bookNum, chapter, edition);
    cancelPendingLastRefWrite();
    safeSet(POSITION_KEY, JSON.stringify({
      testament, bookNum, chapter, ...(edition === 'lxx' || edition === 'bsb' ? { edition } : {}),
    }));
    set((state) => ({
      testament,
      edition,
      bookNum,
      chapter,
      visibleChapter: chapter,
      targetVerse: verse ?? null,
      panel: 'none',
      // Keep the selection when it lives in the destination chapter (gloss
      // toggles and search click-through must not lose it).
      ...(verse === undefined || state.edition !== edition ? { selectedToken: null } : {}),
    }));
  },
  restorePosition(testament, bookNum, chapter, edition = 'hebrew') {
    chapter = clampChapter(testament, bookNum, chapter, edition);
    cancelPendingLastRefWrite();
    safeSet(POSITION_KEY, JSON.stringify({
      testament, bookNum, chapter, ...(edition === 'lxx' || edition === 'bsb' ? { edition } : {}),
    }));
    set({ testament, edition, bookNum, chapter, visibleChapter: chapter, targetVerse: null, selectedToken: null });
  },
  setVisibleChapter(chapter) {
    set((s) => {
      if (s.visibleChapter === chapter) return {};
      scheduleLastRefWrite({
        testament: s.testament, bookNum: s.bookNum, chapter,
        ...(s.edition === 'lxx' || s.edition === 'bsb' ? { edition: s.edition } : {}),
      });
      return { visibleChapter: chapter };
    });
  },
  clearTargetVerse: () => set({ targetVerse: null }),
  setDisplayMode(mode) {
    safeSet(MODE_KEY, mode);
    set({ displayMode: mode });
  },
  setTheme(theme) {
    safeSet(THEME_KEY, theme);
    applyTheme(theme);
    set({ theme });
  },
  setReadingScale(scale) {
    const s = clampScale(scale);
    safeSet(SCALE_KEY, String(s));
    applyReadingScale(s);
    set({ readingScale: s });
  },
  setSyntaxHighlight(on) {
    safeSet(SYNTAX_KEY, on ? 'on' : 'off');
    set({ syntaxHighlight: on });
  },
  setVariantNotes(setting) {
    safeSet(VARIANTS_KEY, setting);
    set({ variantNotes: setting });
  },
  openVariant: (book, shown) => set({ panel: 'variant', variant: { book, shown } }),
  setVocabMode(on) {
    safeSet(VOCAB_KEY, on ? 'on' : 'off');
    set({ vocabMode: on });
  },
  setLxxBrackets(on) {
    safeSet(LXX_BRACKETS_KEY, on ? 'on' : 'off');
    set({ lxxBrackets: on });
  },
  setHoldToSelect(on) {
    safeSet(HOLD_SELECT_KEY, on ? 'on' : 'off');
    set({ holdToSelect: on });
  },
  setVocabMarkLexeme(on) {
    safeSet(VOCAB_MARK_KEY, on ? 'on' : 'off');
    set({ vocabMarkLexeme: on });
  },
  markKnown(scope, key) {
    if (!key) return;
    set((s) => {
      const cur = scope === 'lexeme' ? s.knownLexemes : s.knownParses;
      if (cur.has(key)) return {};
      const next = new Set(cur).add(key);
      safeSet(scope === 'lexeme' ? KNOWN_LEX_KEY : KNOWN_PARSE_KEY, JSON.stringify([...next]));
      return scope === 'lexeme' ? { knownLexemes: next } : { knownParses: next };
    });
  },
  unmarkKnown(scope, key) {
    set((s) => {
      const cur = scope === 'lexeme' ? s.knownLexemes : s.knownParses;
      if (!cur.has(key)) return {};
      const next = new Set(cur);
      next.delete(key);
      safeSet(scope === 'lexeme' ? KNOWN_LEX_KEY : KNOWN_PARSE_KEY, JSON.stringify([...next]));
      return scope === 'lexeme' ? { knownLexemes: next } : { knownParses: next };
    });
  },
  resetKnown() {
    safeSet(KNOWN_LEX_KEY, '[]');
    safeSet(KNOWN_PARSE_KEY, '[]');
    set({ knownLexemes: new Set(), knownParses: new Set() });
  },
  restoreKnown(lexemes, parses) {
    const knownLexemes = new Set(lexemes);
    const knownParses = new Set(parses);
    safeSet(KNOWN_LEX_KEY, JSON.stringify([...knownLexemes]));
    safeSet(KNOWN_PARSE_KEY, JSON.stringify([...knownParses]));
    set({ knownLexemes, knownParses });
  },
  closeTutorial() {
    safeSet(TUTORIAL_KEY, 'on');
    set({ tutorialOpen: false, tutorialSeen: true });
  },
  openTutorial: () => set({ tutorialOpen: true }),
  markTutorialSeen() {
    safeSet(TUTORIAL_KEY, 'on');
    set({ tutorialSeen: true });
  },
  selectToken: (token) => set({ selectedToken: token, detailHidden: false }),
  tapToken: (token) => set((s) => ({
    selectedToken: s.selectedToken?.id === token.id ? null : token,
    detailHidden: false,
  })),
  hideDetail: () => set({ detailHidden: true }),
  openPanel: (panel) => set({ panel }),
  setWordFamilies: (on) => set({ wordFamilies: on }),
  openStrongs: (query) => set({ panel: 'strongs', strongsQuery: query }),
  openSearch: (prefill, target) => set({ panel: 'search', searchPrefill: prefill ?? null, searchTarget: target ?? null }),
  openSettings: () => set({ panel: 'settings' }),
  consumeSearchPrefill: () => set({ searchPrefill: null, searchTarget: null }),
}));
