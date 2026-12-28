/** Build compact per-book dictionary glosses from the pinned TBESG source and
 * existing, fingerprint-aligned Swete morphology. Never copy full TBESG rows.
 * Run with the same work codes as generate:lxx. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { greekLexicalKey } from '../../src/io/greekLexicalKey.ts';
import { fetchPinned, REPO_ROOT } from './harness.ts';
import { LXX_WORKS, LXX_REVISION } from '../../src/io/lxxBooks.ts';
import { LXX_MORPH_REVISION, LxxMorphologySchema } from '../../src/io/lxxMorphology.ts';

function exactLemma(s) { return s.trim().toLowerCase().normalize('NFC').replace(/ς/gu,'σ'); }

function foldedLemma(s) { return exactLemma(s).normalize('NFD').replace(/\p{M}/gu,''); }

function lexPos(morph) {
  const map={V:'verb',N:'noun',A:'adjective',ADV:'adverb',PREP:'preposition',CONJ:'conjunction',COND:'conjunction',PRT:'particle',INJ:'interjection',T:'article',P:'pronoun',R:'pronoun',D:'pronoun',Q:'pronoun',NUM:'numeral'};
  return morph.split(/\s*[+/]\s*/u).flatMap(part=>{if (/^N:[AN](?:-|$)/u.test(part)) return ['propernoun'];
    if (/^G:A-NUI$/u.test(part)) return ['adjective', 'numeral'];
    const m=/^G:([A-Z]+)(?:-|$)/u.exec(part);return m&&map[m[1]]?[map[m[1]]]:[];});
}


function buildLexicon(text) {
  const index=new Map();
  for(const line of text.split(/\r?\n/u)) {
    const [e,d,u,lemma,,morph,gloss]=line.split('\t');
    if(!/^G\d{4,5}[A-Za-z]?$/u.test(e??'') || !lemma || !/^[\p{Script=Greek}\p{M}]+$/u.test(lemma) || !gloss?.trim() || /[<>]/u.test(gloss)) continue;
    const pos=lexPos(morph??'');
    const key=foldedLemma(lemma);
    const entries=index.get(key)??[];
    const [id, relation] = (d ?? '').split(/\s*=\s*/u);
    entries.push({e,d:id,relation,u,lemma:exactLemma(lemma),pos,gloss:gloss.trim()});
    index.set(key,entries);
  }
  return index;
}

function chooseGloss(index,lemma,pos) {
  const target=pos==='participle'||pos==='infinitive'?'verb':pos;
  if(target==='unknown')return undefined;
  const matches=(index.get(foldedLemma(lemma))??[]).filter(row=>row.lemma===exactLemma(lemma));
  // An unclassified homograph cannot be ruled out by POS.
  if(matches.some(row=>!row.pos.length))return undefined;
  const candidates=matches.filter(row=>row.pos.includes(target));
  if(!candidates.length)return undefined;
  // Only combine explicit sense splits under the same extended and unified ID.
  // Distinct lexical IDs (including same-spelling homographs) are not guessed.
  const first=candidates[0];
  if(candidates.some(row=>row.e!==first.e||row.u!==first.u))return undefined;
  const glosses=[...new Set(candidates.map(row=>row.gloss))];
  if(glosses.length===1)return glosses[0];
  if (!first.u || !candidates.every(row => row.d)) return undefined;
  const shared = [...new Set(glosses.map(gloss => gloss.split(': ')[0].trim()))];
  if (shared.length === 1) return shared[0];
  const primary = candidates.find(row => row.d === row.u && row.relation === '');
  if (primary && candidates.every(row => row === primary || row.relation === 'a Meaning of')) {
    return primary.gloss.split(': ')[0].trim();
  }
  return undefined;
}

function generateBook(index,morph,editorial = {},openLxx = {}) {
  const glossary={};
  const sources={};
  let aligned=0,glossed=0;
  const ids=morph.entries.map(([lemma,,pos,confidence])=>{
    if(confidence==='low' || pos === 'unknown')return false;
    const key=greekLexicalKey(lemma,pos);
    let gloss;
    let source;
    if (editorial[key] !== undefined) {
      gloss = editorial[key];
      source = 'e';
    } else {
      const tbesg = chooseGloss(index,lemma,pos);
      if (tbesg !== undefined) {
        gloss = tbesg;
        source = 't';
      } else if (openLxx[key] !== undefined) {
        gloss = openLxx[key];
        source = 'o';
      }
    }
    if(!gloss)return false;
    glossary[key]=gloss;
    sources[key]=source;
    return true;
  });
  for(const [,words] of Object.values(morph.verses))for(const id of words)if(id>0){aligned++;if(ids[id-1])glossed++;}
  return {glossary:Object.fromEntries(Object.entries(glossary).sort(([a],[b])=>a<b?-1:a>b?1:0)),sources,aligned,glossed};
}

export { buildLexicon, chooseGloss, generateBook };

async function main() {
  const source = await fetchPinned('step-tbesg', "Lexicons/TBESG - Translators Brief lexicon of Extended Strongs for Greek - STEPBible.org CC BY.txt");
  const index = buildLexicon(readFileSync(source, 'utf8'));
  const editorial = JSON.parse(readFileSync(join(REPO_ROOT, 'src/io/lxxEditorialGlosses.json'), 'utf8'));
  const openLxxFile = join(REPO_ROOT, 'src/io/lxxOpenLxxGlosses.json');
  const openLxx = existsSync(openLxxFile) ? JSON.parse(readFileSync(openLxxFile, 'utf8')) : {};
  const requested = new Set(process.argv.slice(2));
  const works = LXX_WORKS.filter(({ annotations, work }) => annotations && (!requested.size || requested.has(work)));
  if (requested.size && requested.size !== works.length) throw new Error('Unknown LXX work code');
  const destination = join(REPO_ROOT, 'src/io/lxx-glosses');
  mkdirSync(destination, { recursive: true });
  const combined = {};
  const combinedSources = {};
  let totalAligned = 0;
  let totalGlossed = 0;
  for (const { work } of works) {
    const morph = LxxMorphologySchema.parse(JSON.parse(readFileSync(join(REPO_ROOT, 'public/lxx-morph', work + '.json'), 'utf8')));
    if (morph.work !== work || morph.textRevision !== LXX_REVISION || morph.annotationRevision !== LXX_MORPH_REVISION) throw new Error('Wrong morphology revision/work');
    const { glossary, sources, aligned, glossed } = generateBook(index, morph, editorial, openLxx);
    for (const [key, value] of Object.entries(glossary)) {
      if (combined[key] && combined[key] !== value) throw new Error('Conflicting dictionary gloss for ' + key);
      combined[key] = value;
      combinedSources[key] = sources[key];
    }
    totalAligned += aligned;
    totalGlossed += glossed;
    console.log(work + ': ' + glossed + '/' + aligned + ' annotated words glossed (' + (100 * glossed / aligned).toFixed(1) + '%)');
  }
  const sortedEntries = Object.entries(combined).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  const sorted = Object.fromEntries(sortedEntries);
  const sourceCodes = sortedEntries.map(([key]) => combinedSources[key]).join('');
  writeFileSync(join(destination, 'corpus.json'), JSON.stringify(sorted) + '\n');
  writeFileSync(join(destination, 'sources.json'), JSON.stringify(sourceCodes) + '\n');
  console.log('corpus: ' + Object.keys(sorted).length + ' distinct lexemes, ' + totalGlossed + '/' + totalAligned + ' annotated words glossed (' + (100 * totalGlossed / totalAligned).toFixed(1) + '%)');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
