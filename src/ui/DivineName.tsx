import { Fragment } from 'react';

/** LORD, or GOD in "Lord GOD", but not inside an inscription in capitals ("HOLY TO THE LORD", "KING OF KINGS AND LORD OF LORDS"). */
const DIVINE_NAME = /(?<![A-Z]{2,} )\b(?:LORD|GOD)\b(?! [A-Z]{2,})|(?<=\bLORD )GOD\b|\bLORD(?= GOD\b)/gu;

/** English text with the divine name in small capitals, as in printed Bibles. The characters stay "LORD" for copying. */
export function DivineName({ text }: { text: string }) {
  const names = [...text.matchAll(DIVINE_NAME)];
  if (!names.length) return <>{text}</>;
  return (
    <>
      {names.map((name, i) => (
        <Fragment key={name.index}>
          {text.slice(i ? names[i - 1]!.index + names[i - 1]![0].length : 0, name.index)}
          {name[0][0]}
          <span className="divine-name">{name[0].slice(1)}</span>
        </Fragment>
      ))}
      {text.slice(names[names.length - 1]!.index + names[names.length - 1]![0].length)}
    </>
  );
}
