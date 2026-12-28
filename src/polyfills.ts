import { Buffer } from 'buffer';

const g = globalThis as unknown as {
  Buffer?: typeof Buffer;
  process?: { env: Record<string, string>; browser: boolean; versions: Record<string, string>; cwd: () => string };
};

if (!g.Buffer) {
  g.Buffer = Buffer;
}

if (!g.process) {
  g.process = { env: {}, browser: true, versions: {}, cwd: () => '/' };
}
