/** Rules shared by everything that has a name: materials, load cases. */

/** Limit of the engine, which refuses a longer name. */
export const NAME_LENGTH = 60;

/** Two names that only differ by their case or their spaces are the same. */
const identity = (name: string) => name.trim().normalize("NFC").toLowerCase();

export const isSameName = (one: string, other: string) => identity(one) === identity(other);

/** `PLA` gives `PLA (2)`, or the next free number. */
export function firstFreeName(name: string, isTaken: (name: string) => boolean): string {
  const root = name.replace(/ \(\d+\)$/, "");
  for (let number = 2; ; number++) {
    const suffix = ` (${number})`;
    const wanted = root.slice(0, NAME_LENGTH - suffix.length) + suffix;
    if (!isTaken(wanted)) return wanted;
  }
}
