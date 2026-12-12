// Types shared by the action log, the shopping API and the local dialogue.
import type { Recipient } from './recipients.ts';

export type Person = Recipient | 'leo';
export type Decision = 'allow' | 'review' | 'deny';
export type Check = {
  label: string;
  value: string;
  status: 'pass' | 'warn' | 'block';
  source: 'registry' | 'model' | 'policy';
};
export type Evidence = {
  id: string; time: string; action: string; decision: Decision;
  reason: string; writes: number; checks?: Check[];
};
export type DialogueLine = {
  id: string; speaker: 'fan' | 'guide'; de: string; pl: string; audio: string;
  durationMs?: number;
  cues?: { atMs: number; de: string; pl: string }[];
};
export type Dialogue = { lines: DialogueLine[] };
