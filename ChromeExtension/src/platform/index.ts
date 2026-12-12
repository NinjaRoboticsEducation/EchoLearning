import { extensionPlatform } from './extensionPlatform';
import type { EchoPlatform, RuntimeTarget } from './types';

export type * from './types';

export const RUNTIME_TARGET: RuntimeTarget = 'extension';

export function getPlatform(): EchoPlatform {
  return extensionPlatform;
}

export const platform: EchoPlatform = extensionPlatform;
