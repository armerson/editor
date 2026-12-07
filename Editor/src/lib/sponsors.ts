/** The sponsors with one moved to the front: logo 1 is the one shown in the corner during clips. */
export function starSponsor(urls: string[], index: number): string[] {
  if (index <= 0 || index >= urls.length) return urls
  return [urls[index], ...urls.slice(0, index), ...urls.slice(index + 1)]
}
