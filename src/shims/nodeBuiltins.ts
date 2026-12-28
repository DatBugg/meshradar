// Minimal browser shims for tslog Node imports bundled inside @meshtastic/core
export function hostname(): string {
  return typeof location !== 'undefined' ? location.hostname : 'browser';
}

export function normalize(p: string): string {
  return p;
}

export function formatWithOptions(_opts: unknown, ...args: unknown[]): string {
  return args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ');
}

export const types = {
  isNativeError(value: unknown): value is Error {
    return value instanceof Error;
  },
};

export default {
  hostname,
  normalize,
  formatWithOptions,
  types,
};
