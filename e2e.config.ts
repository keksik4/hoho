import { web } from '@e2e-dev/web';
import type { E2EConfig } from 'e2e';

// A fresh app process on a free loopback port. Each browser has a separate synthetic wallet.
export function config(without?: 'consent' | 'privacy' | 'ownership'): E2EConfig {
  return {
    tests: 'tests/**/*.e2e.ts',
    // Recording two WebGL scenes concurrently can exhaust the local browser's rendering budget.
    workers: 1,
    timeout: 70_000,
    cleanupTimeout: 75_000,
    assertionTimeout: 25_000,
    retries: 0,
    targets: [{
      engine: web({ viewport: { width: 1440, height: 900 }, screencast: { quality: 92 } }),
      app: {
        url: 'http://127.0.0.1:0',
        command: {
          executable: 'node',
          args: ['--env-file-if-exists=.env.local', 'scripts/serve-tests.ts', '{port}', ...(without ? [without] : [])],
          inheritEnv: ['ANTHROPIC_API_KEY', 'CLAUDE_MODEL', 'CLAUDE_BUDGET_USD'],
          log: '.encore/test-server.log',
        },
      },
    }],
  };
}

export default config();
