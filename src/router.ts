/** Which panel to show when the plugin view opens. Set by the button listener in index.js. */
import { DeviceEventEmitter } from 'react-native';

export type Route =
  | { name: 'calendar' }
  | { name: 'chooser' }
  | { name: 'placer' }
  | { name: 'settings'; message?: string };

let pending: Route | null = null;

export function open(route: Route): void {
  pending = route;
  DeviceEventEmitter.emit('inkdate:open', route);
}

export function takePending(): Route | null {
  const r = pending;
  pending = null;
  return r;
}

export function onOpen(cb: (r: Route) => void): () => void {
  const sub = DeviceEventEmitter.addListener('inkdate:open', (r: Route) => {
    pending = null;
    cb(r);
  });
  return () => sub.remove();
}
