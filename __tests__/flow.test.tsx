/**
 * Flow tests with the Supernote SDK and the native module mocked:
 * insert a date (picture, keyword, lasso only when clean, never twice on a page),
 * open the calendar (dates erased from their page are cleaned up) and jump to a dated page.
 */
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { DeviceEventEmitter, NativeModules } from 'react-native';

const mockFiles: Record<string, string> = {};
const files = mockFiles;
// The note: keywords (mutable) and the pictures on each page.
const mockKeys: { keyword: string; page: number; index: number }[] = [];
const mockPics = new Map<number, { w: number; h: number; path: string }[]>();
const mockResetNote = () => {
  mockKeys.splice(0, mockKeys.length,
    { keyword: '2026-12-10', page: 0, index: 0 }, { keyword: 'Lecture', page: 1, index: 0 },
    { keyword: '2026-12-15', page: 4, index: 0 }, { keyword: '2026-12-15', page: 6, index: 0 });
  mockPics.clear();
  mockPics.set(0, [{ w: 600, h: 80, path: '/x/.inkdate/a.png' }]);
  mockPics.set(4, [{ w: 600, h: 80, path: '/x/.inkdate/b.png' }]);
  mockPics.set(6, [{ w: 600, h: 80, path: '/x/.inkdate/c.png' }]);
};
const mockLog: any = { order: [], deletedKeys: [], reloads: 0, inserted: [], keywords: [], lasso: [], jump: [], renders: [], saves: 0, closed: 0, granted: 0, asked: 0, lassoCounts: null, dropped: 0 };

const elements = new Map<string, any>();
let uuid = 0;
function mockMakeElement(type: number) {
  const id = 'u' + ++uuid;
  const el: any = { uuid: id, type, thickness: 0, recycle: jest.fn() };
  elements.set(id, el);
  return el;
}

jest.mock('sn-plugin-lib', () => ({
  PluginManager: {
    getPluginDirPath: jest.fn(async () => '/data/plugin'),
    registerButtonListener: jest.fn(),
    closePluginView: jest.fn(async () => { mockLog.closed++; mockLog.order.push('close'); return true; }),
    showPluginView: jest.fn(async () => true),
    hasPermission: jest.fn(async () => mockLog.granted),
    requestPermission: jest.fn(async () => { mockLog.asked++; mockLog.granted = 1; return 1; }),
  },
  PluginCommAPI: {
    getCurrentFilePath: jest.fn(async () => ({ success: true, result: '/storage/emulated/0/Note/Diary.note' })),
    getCurrentPageNum: jest.fn(async () => ({ success: true, result: 4 })),
    createElement: jest.fn(async (t: number) => ({ success: true, result: mockMakeElement(t) })),
    insertPageElements: jest.fn(async (els: any[], page: number, layer: number) => { mockLog.inserted.push({ els, page, layer }); mockLog.order.push('insert'); return { success: true, result: true }; }),
    lassoElements: jest.fn(async (r: any) => { mockLog.lasso.push(r); mockLog.order.push('lasso'); return { success: true, result: true }; }),
      getLassoElementTypeCounts: jest.fn(async () => ({ success: true, result: mockLog.lassoCounts })),
    setLassoBoxState: jest.fn(async (st: number) => { if (st === 2) {mockLog.dropped++;} return { success: true, result: true }; }),
    jumpToPage: jest.fn(async (p: number) => { mockLog.jump.push(p); return { success: true, result: true }; }),
    reloadFile: jest.fn(async () => { mockLog.reloads++; return { success: true, result: true }; }),
  },
  PluginFileAPI: {
    getPageSize: jest.fn(async () => ({ success: true, result: { width: 1920, height: 2560 } })),
    getKeyWords: jest.fn(async (_p: string, pages: number[]) => ({
      success: true, result: mockKeys.filter((k) => pages.includes(k.page)).map((k) => ({ ...k })),
    })),
    insertKeyWord: jest.fn(async (path: string, page: number, k: string) => {
      mockLog.keywords.push({ path, page, k });
      mockKeys.push({ keyword: k, page, index: mockKeys.filter((x) => x.page === page).length });
      return { success: true, result: true };
    }),
    deleteKeyWord: jest.fn(async (_path: string, page: number, index: number) => {
      mockLog.deletedKeys.push({ page, index });
      const i = mockKeys.findIndex((k) => k.page === page && k.index === index);
      if (i >= 0) {mockKeys.splice(i, 1);}
      mockKeys.filter((k) => k.page === page && k.index > index).forEach((k) => { k.index--; });
      return { success: true, result: true };
    }),
    getElements: jest.fn(async (page: number) => ({
      success: true,
      result: (mockPics.get(page) ?? []).map((p) => ({ type: 200, picture: { picturePath: p.path, rect: { left: 0, top: 0, right: p.w, bottom: p.h } } })),
    })),
    getNoteTotalPageNum: jest.fn(async () => ({ success: true, result: 9 })),
  },
  PluginNoteAPI: { saveCurrentNote: jest.fn(async () => { mockLog.saves++; return { success: true, result: true }; }) },
  PointUtils: {},
}));

NativeModules.InkDate = {
  storage: '/storage/emulated/0',
  getConstants: () => ({ storage: '/storage/emulated/0' }),
  prepareFonts: jest.fn(async () => true),
  renderDesign: jest.fn(async (spec: string, out: string) => { mockLog.renders.push({ spec: JSON.parse(spec), out }); return { width: 600, height: 80 }; }),
  readText: jest.fn(async (p: string) => files[p] ?? null),
  writeText: jest.fn(async (p: string, t: string) => { files[p] = t; return true; }),
  fileExists: jest.fn(async (p: string) => p in files),
  fileStamp: jest.fn(async () => JSON.stringify([mockKeys, [...mockPics.entries()]])), // changes whenever the note does
  clearFiles: jest.fn(async () => true),
  // the day each page was created on; none unless a test sets them
  pageDays: jest.fn(async () => (globalThis as any).mockPageDays ?? null),
  // each note's FILE_ID (from its header)
  fileId: jest.fn(async (p: string) => ({ '/storage/emulated/0/Note/Diary.note': 'F2026A', '/storage/emulated/0/Note/Lab.note': 'F2026B' } as any)[p] ?? null),
};

const { insertDate } = require('../src/insert');
const { requestAll, _resetSession } = require('../src/permissions');
const App = require('../App').default;
const router = require('../src/router');

const flush = async () => { for (let i = 0; i < 30; i++) {await Promise.resolve();} };
const settle = async (ms = 0) => { await act(async () => { await flush(); await new Promise((r) => setTimeout(r, ms)); await flush(); }); };

const trees: any[] = [];
afterEach(() => { act(() => { trees.splice(0).forEach((t) => t.unmount()); }); });

beforeEach(() => {
  mockResetNote();
  mockLog.deletedKeys = []; mockLog.reloads = 0;
  mockLog.inserted = []; mockLog.keywords = []; mockLog.lasso = []; mockLog.jump = []; mockLog.renders = [];
});

test('typeset date: never asks while inserting; picture in MyStyle at the top right, lasso, and the note file untouched', async () => {
  mockLog.lassoCounts = { trailNum: 0, bitmapNum: 1 };
  // This page holds nothing yet.
  mockKeys.splice(mockKeys.findIndex((k) => k.page === 4), 1);
  mockPics.delete(4);
  // No access yet: the insert only checks, and fails cleanly without a dialog.
  expect(await insertDate('leaf', new Date(2026, 11, 15))).toEqual({ ok: false, reason: 'permission' });
  expect(mockLog.asked).toBe(0);
  // Access is asked by a panel (see the settings test); then inserting works.
  await requestAll();
  expect(mockLog.asked).toBe(1);
  mockLog.saves = 0; mockLog.order = [];
  const r = await insertDate('leaf', new Date(2026, 11, 15));
  expect(r).toMatchObject({ ok: true });
  expect(mockLog.renders[0].out.startsWith('/storage/emulated/0/MyStyle/.inkdate/date-leaf-2026-12-15')).toBe(true);
  // Nothing is written into the open note's file and nothing reloads it: no full-screen refresh.
  expect(mockLog.keywords).toHaveLength(0);
  expect(mockLog.reloads).toBe(0);
  expect(mockLog.deletedKeys).toHaveLength(0);
  // The 15th is already on page 6, so the note is saved once to look at this page.
  expect(mockLog.saves).toBe(1);
  expect(mockLog.order).toEqual(['insert', 'lasso']);
  const [{ els, page, layer }] = mockLog.inserted;
  expect(page).toBe(4);
  expect(layer).toBe(0);
  expect(els[0].picture.rect).toEqual({ left: 1920 - 86 - 600, top: 90, right: 1920 - 86, bottom: 170 });
  expect(mockLog.renders[0].spec).toMatchObject({ design: 'leaf', day: '15', weekday: 'Tuesday', scale: 1 });
  expect(mockLog.lasso.length).toBe(1);
  expect(mockLog.dropped).toBe(0);

  // The note now shows it (still pending, no keyword yet); asking again writes nothing.
  mockPics.set(4, [{ w: 600, h: 80, path: mockLog.renders[0].out }]);
  expect(await insertDate('leaf', new Date(2026, 11, 15))).toEqual({ ok: false, reason: 'exists' });
  expect(mockLog.inserted).toHaveLength(1);
  expect(mockLog.saves).toBe(2);
  expect(mockLog.asked).toBe(1);
  // Erased by hand: it is written again.
  mockPics.delete(4);
  expect((await insertDate('leaf', new Date(2026, 11, 15))).ok).toBe(true);
  expect(mockLog.inserted).toHaveLength(2);
  mockPics.set(4, [{ w: 600, h: 80, path: mockLog.renders[1].out }]);

  // Older ink in that corner: the lasso would take it too, so the selection is dropped.
  mockLog.lassoCounts = { trailNum: 7, bitmapNum: 1 };
  const saves = mockLog.saves;
  expect((await insertDate('leaf', new Date(2026, 11, 16))).ok).toBe(true);
  expect(mockLog.dropped).toBe(1);
  // A date new to this note needs no save at all: the note is only handed the picture.
  expect(mockLog.saves).toBe(saves);
  // The 16th is erased again before the calendar ever sees it.
  mockPics.set(4, [{ w: 600, h: 80, path: mockLog.renders[1].out }]);
  expect(mockLog.keywords).toHaveLength(0);
  expect(mockLog.reloads).toBe(0);

  // Opening the calendar writes the keyword of the 15th (once), drops the erased 16th, and
  // reloads the note once, while the calendar is up.
  act(() => { router.open({ name: 'calendar' }); });
  let tree: any;
  await act(async () => { tree = ReactTestRenderer.create(<App />); trees.push(tree); });
  await settle(400);
  expect(mockLog.keywords).toEqual([{ path: '/storage/emulated/0/Note/Diary.note', page: 4, k: '2026-12-15' }]);
  expect(mockLog.reloads).toBe(1);
  expect(tree.root.findByProps({ testID: 'day-2026-12-15' }).props.disabled).toBe(false);
  expect(tree.root.findByProps({ testID: 'day-2026-12-16' }).props.disabled).toBe(true);
  expect(JSON.parse(files['/data/plugin/inkdate-log.json']).filter((e: any) => e.pending)).toEqual([]);
  // Opened again: nothing new, so nothing is written or reloaded.
  act(() => { router.open({ name: 'calendar' }); });
  await act(async () => { trees.push(ReactTestRenderer.create(<App />)); });
  await settle(400);
  expect(mockLog.keywords).toHaveLength(1);
  expect(mockLog.reloads).toBe(1);
});

test('calendar: a tap outside while the note is still being read closes it only once that is done', async () => {
  const { PluginNoteAPI } = require('sn-plugin-lib');
  PluginNoteAPI.saveCurrentNote.mockImplementationOnce(async () => { await new Promise((r) => setTimeout(r, 150)); return { success: true, result: true }; });
  act(() => { router.open({ name: 'calendar' }); });
  let tree: any;
  await act(async () => { tree = ReactTestRenderer.create(<App />); trees.push(tree); });
  const before = mockLog.closed;
  await act(async () => { tree.root.findByProps({ testID: 'calendar-backdrop' }).props.onResponderGrant(); });
  expect(mockLog.closed).toBe(before);
  await settle(300);
  expect(mockLog.closed).toBe(before + 1);
});

test('a lasso that could not be made is left alone', async () => {
  const { PluginCommAPI } = require('sn-plugin-lib');
  const { selectOnly } = require('../src/insert');
  PluginCommAPI.lassoElements.mockImplementationOnce(async () => ({ success: false, error: { code: 1, message: 'busy' } }));
  const before = mockLog.dropped;
  expect(await selectOnly({ left: 0, top: 0, right: 10, bottom: 10 }, { width: 1920, height: 2560 })).toBe(false);
  expect(mockLog.dropped).toBe(before);
});

test('a date placed while the note could not be read stays pending until it can be', async () => {
  const { PluginFileAPI } = require('sn-plugin-lib');
  const { _flushForTest } = require('../src/calendar');
  files['/data/plugin/inkdate-log.json'] = JSON.stringify([
    { path: '/n/Other.note', page: 2, iso: '2026-12-20', w: 600, h: 80, png: '/s/MyStyle/.inkdate/date-leaf-2026-12-20-z.png', pending: true },
  ]);
  PluginFileAPI.getNoteTotalPageNum.mockImplementationOnce(async () => ({ success: false, error: { code: 5, message: 'no access' } }));
  expect(await _flushForTest('/storage/emulated/0/Note/Diary.note')).toBe(false);
  expect(JSON.parse(files['/data/plugin/inkdate-log.json'])[0].pending).toBe(true);
  // Readable now, with pages added in front: found two pages further on; another note, so no reload.
  mockPics.set(4, [{ w: 600, h: 80, path: '/s/MyStyle/.inkdate/date-leaf-2026-12-20-z.png' }]);
  expect(await _flushForTest('/storage/emulated/0/Note/Diary.note')).toBe(false);
  expect(mockLog.keywords).toEqual([{ path: '/n/Other.note', page: 4, k: '2026-12-20' }]);
  expect(JSON.parse(files['/data/plugin/inkdate-log.json'])[0]).toMatchObject({ page: 4, pending: false });
});

test('calendar opens on the date of the current page and jumps to a day', async () => {
  act(() => { router.open({ name: 'calendar' }); });
  let tree: any;
  await act(async () => { tree = ReactTestRenderer.create(<App />); trees.push(tree); });
  await settle();
  const texts = tree.root.findAllByType(require('react-native').Text).map((t: any) => t.props.children);
  expect(texts).toContain('December 2026');
  const day10 = tree.root.findByProps({ testID: 'day-2026-12-10' });
  expect(day10.props.disabled).toBe(false);
  expect(tree.root.findByProps({ testID: 'day-2026-12-11' }).props.disabled).toBe(true);
  // Only one month has dates: no arrows.
  expect(tree.root.findByProps({ testID: 'cal-prev' }).props.disabled).toBe(true);
  await act(async () => { tree.root.findByProps({ testID: 'day-2026-12-15' }).props.onPress(); });
  await settle();
  expect(mockLog.jump).toEqual([4]);
  // A touch outside the card closes it.
  const closedBefore = mockLog.closed;
  await act(async () => { tree.root.findByProps({ testID: 'calendar-backdrop' }).props.onResponderGrant(); });
  expect(mockLog.closed).toBe(closedBefore + 1);
});

test('calendar: a date erased from its page is removed with its keyword and not offered', async () => {
  // The date on page 0 was erased; the picture of page 4 is someone else's (no Ink Date record).
  mockPics.delete(0);
  act(() => { router.open({ name: 'calendar' }); });
  let tree: any;
  await act(async () => { tree = ReactTestRenderer.create(<App />); trees.push(tree); });
  await settle(400); // the note is reloaded once, then given a moment before the calendar shows
  expect(mockLog.deletedKeys).toEqual([{ page: 0, index: 0 }]);
  expect(mockLog.reloads).toBe(1);
  expect(tree.root.findByProps({ testID: 'day-2026-12-10' }).props.disabled).toBe(true);
  expect(tree.root.findByProps({ testID: 'day-2026-12-15' }).props.disabled).toBe(false);
  // Pages moved: the keyword moved with its page, and the calendar follows it.
  mockKeys.find((k) => k.keyword === '2026-12-15' && k.page === 4)!.page = 7;
  mockPics.set(7, mockPics.get(4)!); mockPics.delete(4);
  mockKeys.find((k) => k.keyword === '2026-12-15' && k.page === 6)!.page = 8;
  mockPics.set(8, mockPics.get(6)!); mockPics.delete(6);
  act(() => { router.open({ name: 'calendar' }); });
  let tree2: any;
  await act(async () => { tree2 = ReactTestRenderer.create(<App />); trees.push(tree2); });
  await settle();
  await act(async () => { tree2.root.findByProps({ testID: 'day-2026-12-15' }).props.onPress(); });
  await settle();
  expect(mockLog.jump.slice(-1)).toEqual([7]);
});

test('settings: opening asks for access; choosing a style and numeric months saves them', async () => {
  mockLog.granted = 0;
  _resetSession(); // a fresh start of the plugin
  const askedBefore = mockLog.asked;
  act(() => { router.open({ name: 'settings' }); });
  let tree: any;
  await act(async () => { tree = ReactTestRenderer.create(<App />); trees.push(tree); });
  await settle();
  await act(async () => { tree.root.findByProps({ testID: 'style-journal' }).props.onPress(); });
  await settle();
  expect(mockLog.asked).toBeGreaterThan(askedBefore);
  await act(async () => { tree.root.findByProps({ testID: 'month-number' }).props.onPress(); });
  await settle();
  const saved = JSON.parse(files['/data/plugin/inkdate-settings.json']);
  expect(saved.presets[0].style).toBe('journal'); // the note uses style 1
  expect(saved.presets[0].monthNumber).toBe(true);

  // «Choose on the page»: the panel gives way to a dashed box the size of the date; it is moved
  // natively and «Done» keeps the spot as shares of the page.
  await act(async () => { tree.root.findByProps({ testID: 'place-pick' }).props.onPress(); });
  await settle();
  const layer = tree.root.find((n: any) => typeof n.type === 'string' && Array.isArray(n.props.box));
  expect(layer.props.box[2]).toBeGreaterThan(0);
  await act(async () => { DeviceEventEmitter.emit('InkDateBox', { x: 960, y: 1280 }); });
  await act(async () => { tree.root.findByProps({ testID: 'placer-done' }).props.onPress(); });
  await settle();
  const after = JSON.parse(files['/data/plugin/inkdate-settings.json']);
  expect(after.presets[0].spot).toEqual({ x: 0.5, y: 0.5 });
  expect(tree.root.findAllByProps({ testID: 'place-pick' }).length).toBeGreaterThan(0); // back in Settings
});

test('«Insert today» in the panel writes the date while the panel is open, then closes and selects it', async () => {
  mockResetNote();
  mockLog.order = [];
  const before = mockLog.inserted.length;
  act(() => { router.open({ name: 'settings' }); });
  let tree: any;
  await act(async () => { tree = ReactTestRenderer.create(<App />); trees.push(tree); });
  await settle();
  await act(async () => { tree.root.findByProps({ testID: 'settings-insert' }).props.onPress(); });
  await settle();
  await act(async () => { await new Promise((r) => setTimeout(r, 1200)); });
  expect(mockLog.inserted.length).toBe(before + 1);
  const ins = mockLog.order.indexOf('insert');
  expect(ins).toBeGreaterThanOrEqual(0);
  expect(mockLog.order.indexOf('close')).toBeGreaterThan(ins);
  expect(mockLog.order.lastIndexOf('lasso')).toBeGreaterThan(mockLog.order.indexOf('close'));
});

test('calendar: opened again on an unchanged note, no page is read', async () => {
  mockResetNote();
  const { reconcileNote } = require('../src/calendar');
  const calls = () => (require('sn-plugin-lib').PluginFileAPI.getElements as jest.Mock).mock.calls.length;
  await reconcileNote('/n/Calculus.note', false);
  const after1 = calls();
  await reconcileNote('/n/Calculus.note', false);
  expect(calls()).toBe(after1);
  // an erase changes the note: the pages are read again
  mockPics.set(0, []);
  await reconcileNote('/n/Calculus.note', false);
  expect(calls()).toBeGreaterThan(after1);
});

test('calendar: pages count on the day they were created and open the first page of that day', async () => {
  // 9 pages: the first three made on 3 Nov, then 4 Nov, then 10 Dec (whose pages also carry Ink Date dates)
  (globalThis as any).mockPageDays = '20261103,20261103,20261103,20261104,20261104,20261210,20261210,,20261210';
  act(() => { router.open({ name: 'calendar' }); });
  let tree: any;
  await act(async () => { tree = ReactTestRenderer.create(<App />); trees.push(tree); });
  await settle();
  // two months now: back to November
  expect(tree.root.findByProps({ testID: 'cal-prev' }).props.disabled).toBe(false);
  await act(async () => { tree.root.findByProps({ testID: 'cal-prev' }).props.onPress(); });
  await settle();
  const texts = tree.root.findAllByType(require('react-native').Text).map((t: any) => t.props.children);
  expect(texts).toContain('November 2026');
  expect(tree.root.findByProps({ testID: 'day-2026-11-05' }).props.disabled).toBe(true);
  mockLog.jump.length = 0;
  await act(async () => { tree.root.findByProps({ testID: 'day-2026-11-04' }).props.onPress(); });
  await settle();
  expect(mockLog.jump).toEqual([3]); // the first page created that day
  (globalThis as any).mockPageDays = undefined;
});

test('styles: four shared styles, one of its own per note, and copying between them', async () => {
  const PC = require('sn-plugin-lib').PluginCommAPI;
  const S = require('../src/settings');
  const F = '/data/plugin/inkdate-settings.json';
  // an earlier version's single set of settings becomes style 1
  files[F] = JSON.stringify({ style: 'roman', size: 'L', ask: false, select: true });
  const open = (path: string) => PC.getCurrentFilePath.mockImplementation(async () => ({ success: true, result: path }));
  open('/storage/emulated/0/Note/Diary.note');
  let st = await S.loadState();
  expect(st.slot).toBe(1);
  expect(st.settings.style).toBe('roman');
  expect(st.inNote).toBe(true);

  // the diary gets a style of its own: it starts as a copy of what it used, then changes
  st = await S.chooseSlot(0);
  expect(st.slot).toBe(0);
  expect(st.settings.style).toBe('roman');
  await S.saveSettings({ ...st.settings, style: 'journal', spot: { x: 0.1, y: 0.9 } });
  expect((await S.loadSettings()).style).toBe('journal');

  // another note: style 1, untouched
  open('/storage/emulated/0/Note/Lab.note');
  st = await S.loadState();
  expect(st.slot).toBe(1);
  expect(st.settings.style).toBe('roman');
  // it picks style 3, and keeps it
  st = await S.chooseSlot(3);
  expect(st.settings.style).toBe('margin');
  await S.saveSettings({ ...st.settings, size: 'XS' });
  expect((await S.loadState()).slot).toBe(3);

  // back to the diary: its own style is still there
  open('/storage/emulated/0/Note/Diary.note');
  st = await S.loadState();
  expect(st.slot).toBe(0);
  expect(st.settings).toMatchObject({ style: 'journal', spot: { x: 0.1, y: 0.9 } });

  // copy the diary's style to style 4, for every note
  await S.copySlot(0, 4);
  open('/storage/emulated/0/Note/Lab.note');
  st = await S.chooseSlot(4);
  expect(st.settings).toMatchObject({ style: 'journal', spot: { x: 0.1, y: 0.9 } });
  // paste style 3 into this note: the note now uses it as its own
  await S.copySlot(3, 0);
  st = await S.loadState();
  expect(st.slot).toBe(0);
  expect(st.settings).toMatchObject({ style: 'margin', size: 'XS' });

  // "ask" and "select" are for every style
  await S.saveSettings({ ...st.settings, select: false });
  open('/storage/emulated/0/Note/Diary.note');
  expect((await S.loadSettings()).select).toBe(false);

  // only the two notes and the styles are stored: no pages, no paths for notes with an ID
  const saved = JSON.parse(files[F]);
  expect(Object.keys(saved.notes).sort()).toEqual(['id:F2026A', 'id:F2026B']);
  expect(saved.presets.length).toBe(4);

  // in the panel: the row shows 1–4 and This note, and copying asks where to
  act(() => { router.open({ name: 'settings' }); });
  let tree: any;
  await act(async () => { tree = ReactTestRenderer.create(<App />); trees.push(tree); });
  await settle();
  expect(tree.root.findByProps({ testID: 'slot-0' })).toBeTruthy();
  await act(async () => { tree.root.findByProps({ testID: 'slot-2' }).props.onPress(); });
  await settle();
  expect((await S.loadState()).slot).toBe(2);
  await act(async () => { tree.root.findByProps({ testID: 'copy-start' }).props.onPress(); });
  await act(async () => { tree.root.findByProps({ testID: 'copy-1' }).props.onPress(); });
  await settle();
  expect(tree.root.findByProps({ testID: 'copy-done' }).props.children).toBe('Copied to 1');
  const after = JSON.parse(files[F]);
  expect(after.presets[0].style).toBe(after.presets[1].style);
  PC.getCurrentFilePath.mockImplementation(async () => ({ success: true, result: '/storage/emulated/0/Note/Diary.note' }));
});
