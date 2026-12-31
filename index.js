/**
 * Ink Date for Supernote — plugin entry.
 *
 * Buttons (NOTE only):
 *  - «Date»      toolbar, no panel: inserts today's date in your style with one tap
 *                 (or opens the style chooser when «Ask each time» is on).
 *  - «Calendar»  toolbar: small calendar of the dates in this note; also opens Settings.
 * Nothing runs in the background: code only runs when one of these is pressed.
 */
import { AppRegistry, Image } from 'react-native';
import App from './App';
import { name as appName } from './app.json';
import { PluginManager } from 'sn-plugin-lib';
import { open } from './src/router';
import { loadSettings } from './src/settings';
import { runInsert } from './src/actions';
import { hasAll } from './src/permissions';
import { t } from './src/i18n';

AppRegistry.registerComponent(appName, () => App);

PluginManager.init();

const BTN_DATE = 301;
const BTN_CALENDAR = 302;

const icon = (src) => Image.resolveAssetSource(src).uri;
const label = (en) => JSON.stringify({ en, zh_CN: en, zh_TW: en, ja: en });

PluginManager.registerButton(1, ['NOTE'], {
  id: BTN_DATE,
  name: label('Date'),
  icon: icon(require('./assets/icon.png')),
  showType: 0,
});
PluginManager.registerButton(1, ['NOTE'], {
  id: BTN_CALENDAR,
  name: label('Calendar'),
  icon: icon(require('./assets/calendar.png')),
  showType: 1,
});

async function onDatePress() {
  // Without access yet, open Settings (it asks at once) instead of failing silently.
  if (!(await hasAll())) {
    open({ name: 'settings', message: t.noPermission });
    PluginManager.showPluginView();
    return;
  }
  const s = await loadSettings();
  if (s.ask) {
    open({ name: 'chooser' });
    PluginManager.showPluginView();
    return;
  }
  await runInsert(undefined, s);
}

PluginManager.registerButtonListener({
  onButtonPress(event) {
    if (event.id === BTN_DATE) {
      onDatePress().catch(() => {});
    } else if (event.id === BTN_CALENDAR) {
      open({ name: 'calendar' });
    }
  },
});
