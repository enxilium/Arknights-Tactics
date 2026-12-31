/** The set file's text: one line for each unit and trait, so changes are easy to compare. */
export function setText({ units, traits }: { units: readonly unknown[]; traits: readonly unknown[] }): string {
  const list = (items: readonly unknown[]) => `[\n${items.map((item) => `    ${JSON.stringify(item)}`).join(",\n")}\n  ]`;
  return `{\n  "traits": ${list(traits)},\n  "units": ${list(units)}\n}\n`;
}
