/**
 * Whether the desk paints deep space behind it. Kept per device, not per account: it depends
 * on the graphics chip, and the same member may use a laptop and an old phone.
 */
const CHOICE = 'facet_desk_space';
/** Paints that started and never finished: the tab died before it could report back. */
const STRIKES = 'facet_desk_space_strikes';
const MAX_STRIKES = 2;

function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Without storage the background is simply on for every visit.
  }
}

export function setDeskBackdrop(on: boolean) {
  write(CHOICE, on ? '1' : '0');
  write(STRIKES, '0');
}

/** On unless switched off, by hand or because painting it kept crashing this device. */
export function deskBackdropOn() {
  if (Number(read(STRIKES)) >= MAX_STRIKES) setDeskBackdrop(false);
  return read(CHOICE) !== '0';
}

/** Call before painting. The strike stays on record unless the returned function runs. */
export function guardBackdropPaint() {
  write(STRIKES, String(Number(read(STRIKES)) + 1));
  return () => write(STRIKES, '0');
}
