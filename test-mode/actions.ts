import type { Identity } from '@/lib/auth';
import { resetGame } from '@/lib/store';
import { Control, GameState } from '@/lib/types';
import { everyoneOf } from '@/lib/roster';

type Helpers = {
  setControl: (patch: Partial<Control>) => Promise<void>;
  needAdmin: () => void;
  fail: (msg: string) => never;
};

/** Host actions for rehearsal mode. Returns true if it handled the action. */
export async function runTestAction(s: GameState, _id: Identity, b: Record<string, unknown> & { type: string }, h: Helpers): Promise<boolean> {
  const c = s.control;
  if (b.type === 'testMode') {
    h.needAdmin();
    if (b.on) {
      // Default: anyone who hasn't joined yet is played by a bot.
      const bots = c.bots?.length ? c.bots : everyoneOf(c).filter((n) => !s.players[n]);
      await h.setControl({ testMode: true, bots });
    } else await h.setControl({ testMode: false });
    return true;
  }
  if (b.type === 'setBot') {
    h.needAdmin();
    if (!c.testMode) h.fail('Turn test mode on first');
    const name = typeof b.name === 'string' ? b.name : '';
    if (!everyoneOf(c).includes(name)) h.fail('Unknown person');
    const bots = new Set(c.bots ?? []);
    if (b.on) bots.add(name); else bots.delete(name);
    await h.setControl({ bots: [...bots] });
    return true;
  }
  if (b.type === 'endTest') {
    h.needAdmin();
    if (!c.testMode) h.fail('Not in test mode');
    await resetGame();
    return true;
  }
  return false;
}
