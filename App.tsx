/**
 * Ink Date panels. The plugin view is full screen; the calendar and the chooser keep it
 * transparent and draw only a small card in the corner.
 */
import React, { useEffect, useState } from 'react';
import { PluginManager } from 'sn-plugin-lib';
import { runInsert } from './src/actions';
import { requestAll } from './src/permissions';
import { onOpen, takePending, type Route } from './src/router';
import Calendar from './src/ui/Calendar';
import Chooser from './src/ui/Chooser';
import Placer from './src/ui/Placer';
import Settings from './src/ui/Settings';

export default function App() {
  const [route, setRoute] = useState<Route>(() => takePending() ?? { name: 'calendar' });
  const [nonce, setNonce] = useState(0);

  useEffect(() => onOpen((r) => { setRoute(r); setNonce((n) => n + 1); }), []);
  // Every time a panel opens, read and write access are asked for together, while it shows.
  useEffect(() => { requestAll().catch(() => {}); }, [nonce]);

  const close = () => { PluginManager.closePluginView(); };
  const go = (r: Route) => { setRoute(r); setNonce((n) => n + 1); };

  switch (route.name) {
    case 'settings':
      return (
        <Settings key={nonce} message={route.message} onClose={close}
          onInsert={() => runInsert(undefined, undefined, true)} onPickPlace={() => go({ name: 'placer' })} />
      );
    case 'placer':
      return <Placer key={nonce} onDone={(message) => go({ name: 'settings', message })} />;
    case 'chooser':
      return <Chooser key={nonce} onClose={close} onPick={(st) => runInsert(st, undefined, true)} />;
    default:
      return (
        <Calendar
          key={nonce}
          onClose={close}
          onSettings={() => go({ name: 'settings' })}
          onInsert={() => runInsert(undefined, undefined, true)}
        />
      );
  }
}
