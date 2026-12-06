// How a player's name appears on the line-ups card: first initial and surname
// ("Alex Gibbons" → "A. Gibbons"), so both teams' sheets look the same and the
// names fit on a phone. Display only: the line-up as typed is never changed.
// Tested in __tests__/lineupNames.test.ts.

/** Lower-case words that belong to the surname: "van der Berg", "de Bruyne". */
const PARTICLES = new Set(['van', 'von', 'der', 'den', 'de', 'del', 'della', 'da', 'di', 'du', 'dos', 'le', 'la', 'ter', 'ten', 'bin', 'al']);

export function sheetName(raw: string): string {
  let name = raw.replace(/\s+/g, ' ').trim();
  // Keep trailing notes such as "(C)" or "(GK)" as they are.
  const note = name.match(/\s*(\([^)]*\))$/);
  if (note) name = name.slice(0, note.index).trim();
  const tail = note ? ` ${note[1]}` : '';

  const words = name.split(' ').filter(Boolean);
  if (words.length < 2) return name + tail;

  // Surname: the last word, plus any particles just before it.
  let start = words.length - 1;
  while (start > 1 && PARTICLES.has(words[start - 1]!.toLowerCase())) start--;
  const surname = words.slice(start).join(' ');
  const initial = words[0]!.replace(/\.$/, '').charAt(0).toUpperCase();
  return `${initial}. ${surname}${tail}`;
}
