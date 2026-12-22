import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { Avatar } from '../Avatar';
import type { DeskPerson } from './tabletopConfig';

/** Loads the same picture the rest of the app shows for this person, ready to draw on a canvas. */
export async function portraitImage(person: DeskPerson): Promise<HTMLImageElement | undefined> {
  // flushSync is ignored inside a React effect, which is where scene updates start.
  await Promise.resolve();
  const host = document.createElement('div');
  const root = createRoot(host);
  flushSync(() =>
    root.render(
      <Avatar
        decorative
        name={person.displayName}
        seed={person.avatarSeed || person.displayName}
        avatarUrl={person.avatarUrl}
        hasAvatar={person.hasAvatar}
      />,
    ),
  );
  const photo = host.querySelector('img');
  const drawing = host.querySelector('svg');
  let src = photo?.src ?? host.querySelector('canvas')?.toDataURL();
  if (drawing) {
    drawing.setAttribute('width', '256');
    drawing.setAttribute('height', '256');
    src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(drawing));
  }
  root.unmount();
  if (!src) return undefined;

  const image = new Image();
  image.src = src;
  try {
    await image.decode();
    return image;
  } catch {
    return undefined;
  }
}
