import { config } from './e2e.config.ts';

const rule = process.env.ENCORE_RED_CONTROL;
if (rule !== 'consent' && rule !== 'privacy' && rule !== 'ownership') {
  throw new Error('Wybierz pojedynczą kontrolę przez npm run red.');
}
export default { ...config(rule), tests: 'tests/security/' + rule + '.e2e.ts' };
