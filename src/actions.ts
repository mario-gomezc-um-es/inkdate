/** The insert action shared by the toolbar button and the panels, with its feedback. */
import { ToastAndroid } from 'react-native';
import { PluginManager } from 'sn-plugin-lib';
import { t } from './i18n';
import { insertDate, selectOnly, type InsertResult } from './insert';
import { hasAll, requestAll } from './permissions';
import { open } from './router';
import { loadSettings, type Design, type Settings } from './settings';
import { exclusive, sleep } from './sdk';

/** When the last insert started; a call that never came back must not block the button forever. */
let busySince = 0;

/**
 * Inserts today's date.
 *
 * From a panel (`fromPanel`), the date is written while the panel is still open, exactly as
 * InkShapes places its figures, and only then the panel closes and the date gets selected.
 * Closing first and writing afterwards is what kept «Insert today» from working: once the view
 * is gone the note may not take new elements from the plugin.
 */
export async function runInsert(design?: Design, settings?: Settings, fromPanel = false): Promise<void> {
  const now = Date.now();
  if (busySince && now - busySince < 15000) {return;}
  busySince = now;
  try {
    if (fromPanel && !(await hasAll())) {
      // Ask for any missing access now, while the panel is on screen.
      await requestAll();
    }
    const s = settings ?? (await loadSettings());
    const r = await insertDate(design, new Date(), s, !fromPanel);
    if (fromPanel) {
      await close();
      if (r.ok && s.select) {
        await sleep(350); // the panel is gone and the note is drawn again before the lasso
        await exclusive(() => selectOnly(r.rect, r.page));
      }
    }
    if (!r.ok) {report(r);}
  } catch (e) {
    if (fromPanel) {await close();}
    ToastAndroid.show(`${t.failed} (${(e as Error)?.message ?? e})`, ToastAndroid.LONG);
  } finally {
    busySince = 0;
  }
}

async function close(): Promise<void> {
  try { await PluginManager.closePluginView(); } catch {}
}

function report(r: Extract<InsertResult, { ok: false }>): void {
  if (r.reason === 'permission') {
    // Access is asked with a panel on screen: open Settings, which asks at once.
    open({ name: 'settings', message: t.noPermission });
    PluginManager.showPluginView();
    return;
  }
  const msg = r.reason === 'no-note' ? t.noNote : r.reason === 'save' ? t.saveFailed
    : r.reason === 'exists' ? t.alreadyThere : `${t.failed}${r.detail ? ` (${r.detail})` : ''}`;
  ToastAndroid.show(msg, ToastAndroid.LONG);
}
