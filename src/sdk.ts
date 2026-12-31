/**
 * The few SDK calls Ink Date makes, each returning a plain value or null.
 * SDK calls answer {success, result} (APIResponse); older firmware answers the raw value.
 */
import { PluginCommAPI, PluginFileAPI, PluginManager, PluginNoteAPI } from 'sn-plugin-lib';

export function unwrap<V>(res: unknown): V | null {
  if (res && typeof res === 'object' && 'success' in (res as object)) {
    const r = res as { success: boolean; result?: V };
    return r.success ? (r.result as V) : null;
  }
  return (res as V) ?? null;
}

export function errorOf(res: unknown): string {
  const e = (res as { error?: { message?: string } } | null)?.error;
  return e?.message ?? 'unknown error';
}

let pluginDirCache = '';
export async function pluginDir(): Promise<string> {
  if (!pluginDirCache) {
    pluginDirCache = ((await PluginManager.getPluginDirPath()) as string | null) ?? '';
  }
  return pluginDirCache;
}

export async function currentNote(): Promise<{ path: string; page: number } | null> {
  const path = unwrap<string>(await PluginCommAPI.getCurrentFilePath());
  const page = unwrap<number>(await PluginCommAPI.getCurrentPageNum());
  if (!path || page == null || !/\.note$/i.test(path)) {return null;}
  return { path, page };
}

export async function pageSize(path: string, page: number): Promise<{ width: number; height: number }> {
  const ok = (s: unknown): s is { width: number; height: number } =>
    !!s && typeof s === 'object' && (s as { width: number }).width > 0 && (s as { height: number }).height > 0;
  try {
    const a = unwrap<{ width: number; height: number }>(await PluginFileAPI.getPageSize(path, page));
    if (ok(a)) {return a;}
  } catch {}
  try {
    const b = unwrap<{ width: number; height: number }>(await (PluginCommAPI as any).getPageDisplaySize());
    if (ok(b)) {return b;}
  } catch {}
  return { width: 1920, height: 2560 };
}

export async function saveNote(): Promise<boolean> {
  try {
    return unwrap<boolean>(await PluginNoteAPI.saveCurrentNote()) === true;
  } catch {
    return false;
  }
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

let queue: Promise<unknown> = Promise.resolve();

/**
 * Runs `job` after any other job that reads or changes the note has finished: inserting a date
 * and checking the note for the calendar never overlap, so the note is never handled twice at once.
 */
export function exclusive<V>(job: () => Promise<V>): Promise<V> {
  const run = queue.then(job, job);
  queue = run.catch(() => undefined);
  return run;
}
