import { runAction } from './actions';
import { AUTO_ID, bonusDue, bonusOver, everyoneIn } from './auto';
import { claimRequest, loadState } from './store';

/**
 * Auto pilot, run after anything that can record an answer (a phone's action or a rehearsal bot's move):
 * starts the Feud bonus once every turn is judged, and reveals once everyone awake has answered. Each happens once.
 */
export async function autoRevealIfReady() {
  const s = await loadState();
  if (bonusDue(s) && (await claimRequest(`abonus:${s.control.q}:${Object.keys(s.control.revealed).length}`))) {
    await runAction(s, AUTO_ID, { type: 'r1Bonus' }).catch(() => {});
    return;
  }
  // 30-second bonus is over: reveal the board (auto next follows as usual).
  const be = s.control.bonusEnds;
  if (be && bonusOver(s) && (await claimRequest(`abonusend:${be.q}:${be.at}`))) {
    await runAction(s, AUTO_ID, { type: 'advance' }).catch(() => {});
    return;
  }
  if (s.control.auto !== false && everyoneIn(s) && (await claimRequest(`areveal:${s.control.round}:${s.control.q}:${Object.keys(s.control.revealed).length}`)))
    await runAction(s, AUTO_ID, { type: 'advance' }).catch(() => {});
}
