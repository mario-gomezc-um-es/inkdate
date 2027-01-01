/** Typed wrapper over the "InkDate" native module (android/app/src/main/java/com/inkdateplugin). */
import { NativeModules } from 'react-native';

export type Size = { width: number; height: number };

interface InkDateNative {
  prepareFonts(dir: string, fonts: Record<string, string>, version: number): Promise<boolean>;
  renderDesign(specJson: string, outPath: string): Promise<Size>;
  readText(path: string): Promise<string | null>;
  writeText(path: string, text: string): Promise<boolean>;
  fileExists(path: string): Promise<boolean>;
  fileStamp(path: string): Promise<string>;
  clearFiles(dir: string, prefix: string): Promise<boolean>;
  pageDays(path: string): Promise<string | null>;
  fileId(path: string): Promise<string | null>;
}

const mod: InkDateNative | undefined = NativeModules.InkDate;
const missing = () => Promise.reject(new Error('Native module missing: rebuild the plugin with buildPlugin.sh'));

export const nativeAvailable = !!mod;

export const Native: InkDateNative = mod ?? {
  prepareFonts: missing,
  renderDesign: missing,
  readText: () => Promise.resolve(null),
  writeText: () => Promise.resolve(false),
  fileExists: () => Promise.resolve(false),
  fileStamp: () => Promise.resolve(''),
  clearFiles: () => Promise.resolve(false),
  pageDays: () => Promise.resolve(null),
  fileId: () => Promise.resolve(null),
};
