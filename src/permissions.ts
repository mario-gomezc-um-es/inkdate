/**
 * Ink Date writes into the open note (the date and its keyword) and puts its date pictures in
 * MyStyle, so it needs FILE:READ and FILE:WRITE. Both are asked together as soon as one of its
 * panels opens, while it is on screen; inserting only checks them and never asks (asking while
 * the panel closes is what made the first dates fail).
 */
import { PluginManager } from 'sn-plugin-lib';

const READ = 'plugin.permission.FILE:READ';
const WRITE = 'plugin.permission.FILE:WRITE';
const WHY = 'Ink Date writes the date into your note. Choose «Always allow» so it does not ask again.';

const pm = () => PluginManager as any;

/**
 * Granted in this run. «Allow this time only» may stop showing as granted once the panel
 * closes, though the plugin is still running: what the person allowed holds until it restarts.
 */
const session = new Set<string>();

async function granted(perm: string): Promise<boolean> {
  if (typeof pm().hasPermission !== 'function') {return true;} // firmware without permissions
  if (session.has(perm)) {return true;}
  try {
    const ok = (await pm().hasPermission(perm)) === 1;
    if (ok) {session.add(perm);}
    return ok;
  } catch {
    return false;
  }
}

/** True when both are granted. Never shows anything. */
export async function hasAll(): Promise<boolean> {
  return (await granted(READ)) && (await granted(WRITE));
}

let asking: Promise<boolean> | null = null;

/** Asks for whatever is missing, one dialog after the other. Call with a panel on screen. */
export function requestAll(): Promise<boolean> {
  if (asking) {return asking;}
  asking = (async () => {
    if (typeof pm().requestPermission !== 'function') {return true;}
    let ok = true;
    for (const perm of [READ, WRITE]) {
      if (await granted(perm)) {continue;}
      try {
        const r = await pm().requestPermission(perm, WHY);
        if (r === 1 || r === 2) {session.add(perm);} else {ok = false;}
      } catch {
        ok = false;
      }
    }
    return ok;
  })().finally(() => { asking = null; });
  return asking;
}

/** Tests only: forget what was granted in this run. */
export function _resetSession(): void { session.clear(); }
