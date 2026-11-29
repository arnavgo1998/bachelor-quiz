import { CALL_WHO } from '@/party.config';
import { PARTY } from '@/party.config';
import { Identity } from './auth';
import { FUNNY_CAP, isRevealed, participants, qKey, r1AutoMatch, r1BonusGuesses, r1BonusOn, r1Found, r1FunnyCount, r1GroomList, r1Guess, r1Turn, r2Answer, r3FiftyRemoves, r3Status, nextRound, roundLength } from './logic';
import { r5NewTurn, r5Turn, r5TurnCount } from './r5';
import { r6NewTurn, r6Turn, r6TurnCount } from './r6';
import { autoNextMs, BONUS_MS } from './auto';
import { applyStateEdit, resetGame, saveControl, setData, undoControl } from './store';
import { everyoneOf, friendsOf, isFixed, nameHasHistory, removeFromControl, renameInState, rosterLocked, turnHandOff, validateNewName } from './roster';
import { runTestAction } from '@/test-mode/actions'; // TEST-MODE
import { Control, DrinkLevel, GameState, GROOM, Letter, LETTERS, R1BonusGuess, R1Guess, R3Lifelines, RoundNo } from './types';

export class ActionError extends Error {}
const fail = (msg: string): never => { throw new ActionError(msg); };

type Body = Record<string, unknown> & { type: string };
const str = (v: unknown, max = 80) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const numIn = (v: unknown, lo: number, hi: number) => {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n) || n < lo || n > hi) fail('That number doesn’t look right');
  return n;
};

export async function runAction(s: GameState, id: Identity, b: Body): Promise<void> {
  const c = s.control;
  const { round, q } = c;
  const live = c.stage === 'question';
  const revealed = isRevealed(c, round, q);
  // A signed cookie for someone the host has since removed or renamed no longer plays.
  const me = id.name && everyoneOf(c).includes(id.name) ? id.name : null;
  const inGame = id.name !== null && me === null;

  const needAdmin = () => { if (!id.isAdmin) fail('Host login needed'); };
  const needGroom = () => { if (!id.isGroom) fail('Only the groom can do that'); };
  const needPlayer = () => { if (!me) fail(inGame ? 'You’re not in the game any more. Ask the host to add you back.' : 'Join the game first'); return me!; };
  const needRosterEditor = () => { if (!id.isSuper && id.crew !== PARTY.host) fail(`Only ${PARTY.host} can change the players`); };
  const guard = <T,>(f: () => T): T => { try { return f(); } catch (e) { return fail((e as Error).message); } };
  const needLive = (r: RoundNo) => { if (round !== r || !live || revealed) fail('Too late, that question is closed'); };
  const setControl = (patch: Partial<Control>) => saveControl(c, { ...c, ...patch });
  const nextAt = () => (c.auto === false ? null : Date.now() + autoNextMs(s));
  if (await runTestAction(s, id, b, { setControl, needAdmin, fail })) return; // TEST-MODE

  switch (b.type) {
    /* ───── host ───── */
    case 'advance': {
      needAdmin();
      const len = roundLength(s, round);
      const onward = () => { const n = nextRound(s, round); return setControl(n ? { stage: 'intro', round: n, q: 0, overlay: null } : { stage: 'final', overlay: null }); };
      if (c.stage === 'lobby') return setControl({ stage: 'intro', round: 1, q: 0, overlay: null });
      if (round === 5 || round === 6) {
        // Rounds V and VI never end: every reveal rolls into a fresh turn until the host ends it.
        const has = (n: number) => (round === 5 ? r5Turn(s, n) : r6Turn(s, n));
        const make = (n: number) => (round === 5 ? setData(`t5:${n}`, r5NewTurn(s, n)) : setData(`t6:${n}`, r6NewTurn(s, n)));
        const fresh = async (n: number) => { if (!has(n)) await make(n); return setControl({ stage: 'question', q: n, overlay: null }); };
        if (c.stage === 'intro') {
          const n = round === 5 ? r5TurnCount(s) : r6TurnCount(s);
          return fresh(n > 0 && !isRevealed(c, round, n - 1) ? n - 1 : n);
        }
        if (c.stage === 'question') {
          if (round === 6 && typeof s.data[`a6:${q}`] !== 'number') fail(`Waiting for ${r6Turn(s, q)?.den ?? 'the den'} to guess`);
          return setControl({ stage: 'reveal', revealed: { ...c.revealed, [qKey(round, q)]: c.drink }, overlay: null, autoNextAt: nextAt() });
        }
        if (c.stage === 'reveal') return fresh(q + 1);
        return setControl({ stage: 'final', overlay: null });
      }
      if (c.stage === 'intro') {
        if (len === 0) return onward();
        return setControl({ stage: 'question', q: 0, clue: 0, overlay: null });
      }
      if (c.stage === 'question') {
        if (round === 2 && r2Answer(s, q) === null) fail(`Waiting for ${GROOM}’s real number`);
        if (round === 1 && !r1GroomList(s, q)) fail(`Waiting for ${GROOM}’s top 6`);
        return setControl({ stage: 'reveal', revealed: { ...c.revealed, [qKey(round, q)]: c.drink }, overlay: null, autoNextAt: nextAt() });
      }
      if (c.stage === 'reveal') {
        if (q + 1 < len) return setControl({ stage: 'question', q: q + 1, clue: 0, overlay: null });
        return setControl({ stage: 'scores', overlay: null });
      }
      if (c.stage === 'scores') return onward();
      return;
    }
    case 'skipRound': {
      // Skip the round on its intro screen. Play it later with Jump to… once the questions arrive.
      needAdmin();
      if (c.stage !== 'intro') fail('You can only skip a round from its intro screen');
      const n = nextRound(s, round);
      return setControl(n ? { stage: 'intro', round: n, q: 0, overlay: null } : { stage: 'final', overlay: null });
    }
    case 'undo': {
      needAdmin();
      if (!(await undoControl())) fail('Nothing to undo');
      return;
    }
    case 'goto': {
      needAdmin();
      const r = numIn(b.round, 1, 6) as RoundNo;
      return setControl({ stage: 'intro', round: r, q: 0, overlay: null });
    }
    case 'r5Mode': {
      needAdmin();
      if (b.mode !== 'groom' && b.mode !== 'all') fail('Pick a mode');
      return setData('m5', b.mode);
    }
    case 'auto': { needAdmin(); return setControl({ auto: c.auto === false, autoNextAt: null }); }
    case 'autoHold': { needAdmin(); return setControl({ autoNextAt: null }); }
    case 'away': {
      needAdmin();
      const name = str(b.name);
      if (!everyoneOf(c).includes(name)) fail('Unknown player');
      return setData(`away:${name}`, b.on ? 1 : null);
    }
    case 'skipPerson': {
      // Skip whoever is in the den (VI) or giving the clue (V) this turn: the next awake person takes over.
      needAdmin();
      if ((round !== 5 && round !== 6) || c.stage !== 'question') fail('Only during a Mind Meld or Den turn');
      const t = round === 5 ? r5Turn(s, q) : r6Turn(s, q);
      if (!t) fail('No turn running');
      const cur = round === 5 ? (t as { giver: string }).giver : (t as { den: string }).den;
      const writes = turnHandOff(s, cur);
      if (!writes.length) fail('Nobody else to hand it to');
      for (const [k, v] of writes) await setData(k, v);
      return;
    }
    case 'r5End': { needAdmin(); return setControl({ stage: 'final', overlay: null }); }
    case 'r6Guess': {
      const name = needPlayer(); needLive(6);
      if (r6Turn(s, q)?.den !== name) fail('Only the person in the den guesses');
      return setData(`a6:${q}`, Math.round(numIn(b.value, 1, 100)));
    }
    case 'lobby': { needAdmin(); return setControl({ stage: 'lobby', overlay: null }); }
    case 'drink': {
      needAdmin();
      const lvl = b.level as DrinkLevel;
      if (!['off', 'sips', 'shots'].includes(lvl)) fail('Bad drink level');
      return setControl({ drink: lvl });
    }
    case 'sitOut': {
      needAdmin();
      const r = numIn(b.round, 3, 4) as 3 | 4;
      const name = b.name === null ? null : str(b.name);
      if (name !== null && !friendsOf(c).includes(name)) fail('Pick one of the boys');
      return setControl({ sitOut: { ...c.sitOut, [r]: name } });
    }
    case 'partnerCall': {
      needAdmin();
      if (b.on) {
        if (round !== 3 || c.stage !== 'question') fail(`Call ${CALL_WHO} works during a KBC question`);
        if (c.partnerCall !== 'unused') fail(`${CALL_WHO} has already been called`);
        return setControl({ partnerCall: 'calling', partnerCallQ: q, revealed: { ...c.revealed, 'r3:call': c.drink } });
      }
      return setControl({ partnerCall: c.partnerCall === 'calling' ? 'used' : c.partnerCall });
    }
    case 'resetCallLifeline': { needAdmin(); return setControl({ partnerCall: 'unused', partnerCallQ: null }); }
    case 'overlay': { needAdmin(); return setControl({ overlay: c.overlay === 'scores' ? null : 'scores' }); }
    case 'clue': { needAdmin(); return setControl({ clue: Math.min(3, c.clue + 1) }); }
    case 'adjust': {
      needAdmin();
      const name = str(b.name);
      if (!friendsOf(c).includes(name)) fail('Unknown player');
      const cur = (s.data[`adj:${name}`] as number | undefined) ?? 0;
      return setData(`adj:${name}`, cur + numIn(b.delta, -50, 50));
    }
    case 'skip': {
      needAdmin();
      if (round !== 1 || !live) fail('Skip only works in the Feud');
      const t = r1Turn(s, q);
      const who = t.turn ?? t.pending?.name;
      if (!who) fail('Nobody to skip');
      return setData(`a1:${q}:${who}`, { guess: '(skipped)', at: Date.now(), judged: true, match: 0, skipped: true } satisfies R1Guess);
    }
    case 'r1Bonus': {
      needAdmin(); needLive(1);
      if (!r1Turn(s, q).done) fail('Let everyone have their turn first');
      if (Object.keys(r1Found(s, q)).length >= 6) fail('The whole board is already found');
      if (c.auto !== false) await setControl({ bonusEnds: { q, at: Date.now() + BONUS_MS } });
      return setData(`b1on:${q}`, 1);
    }
    case 'volume': {
      needAdmin();
      return setControl({ volume: Math.round(numIn(b.volume, 0, 1) * 100) / 100 });
    }
    /* ───── roster (Backstage → Players) ───── */
    case 'rosterAdd': {
      needRosterEditor();
      const locked = rosterLocked(c); if (locked) fail(locked);
      const name = guard(() => validateNewName(c, str(b.name, 40)));
      return setControl({ roster: [...friendsOf(c), name] });
    }
    case 'rosterRename': {
      needRosterEditor();
      const from = str(b.from, 40);
      if (!friendsOf(c).includes(from)) fail('Unknown player');
      if (isFixed(from)) fail(`${from} is fixed in party.config.ts`);
      const to = guard(() => validateNewName(c, str(b.to, 40), from));
      if (to === from) return;
      if (to.toLowerCase() !== from.toLowerCase() && nameHasHistory(s, to)) fail(`${to} played earlier and still has points. Add them back instead, or pick another name.`);
      return applyStateEdit(s, renameInState(s, from, to));
    }
    case 'rosterRemove': {
      needRosterEditor();
      const name = str(b.name, 40);
      if (!friendsOf(c).includes(name)) fail('Unknown player');
      if (isFixed(name)) fail(`${name} is fixed in party.config.ts`);
      if (friendsOf(c).length <= 2) fail('Keep at least 2 players');
      const locked = rosterLocked(c); if (locked) fail(locked);
      // If they hold the live clue or are in the Den, hand the turn on so the round doesn't stall.
      for (const [k, v] of turnHandOff(s, name)) await setData(k, v);
      return saveControl(c, removeFromControl(c, name));
    }
    case 'reset': {
      needAdmin();
      if (!id.isSuper && id.crew !== PARTY.host) fail(`Only ${PARTY.host} can reset the game`);
      if (b.confirm !== 'RESET') fail('Type RESET to confirm');
      return resetGame();
    }

    /* ───── groom ───── */
    case 'g1Lock': {
      needGroom(); needLive(1);
      const list = Array.isArray(b.answers) ? b.answers.map((x) => str(x, 40)) : [];
      if (list.length !== 6 || list.some((x) => !x)) fail('Fill in all 6');
      if (friendsOf(c).some((p) => r1Guess(s, q, p))) fail('Guessing has started, your list is locked');
      return setData(`g1:${q}`, list);
    }
    case 'g1Edit': {
      // the groom fixing a typo in his locked list. Wording only, so the board stays consistent.
      needGroom(); needLive(1);
      const cur = r1GroomList(s, q);
      if (!cur) fail('Lock your list first');
      const list = Array.isArray(b.answers) ? b.answers.map((x) => str(x, 40)) : [];
      if (list.length !== 6 || list.some((x) => !x)) fail('Fill in all 6');
      return setData(`g1:${q}`, list);
    }
    case 'g1Judge': {
      needGroom(); needLive(1);
      const name = str(b.name);
      const match = numIn(b.match, 0, 6);
      const funny = b.funny === true;
      const by = match > 0 ? r1Found(s, q)[match] : undefined;
      // A bonus guess comes with its id. Groom phones still on the old screen send only the name, so match that to the bonus queue too.
      const pend = r1Turn(s, q).pending;
      const bid = typeof b.id === 'string' ? b.id : pend?.id && pend.name === name ? pend.id : null;
      if (bid) {
        const bg = r1BonusGuesses(s, q).find((x) => x.id === bid);
        if (!bg) fail('No guess to judge');
        if (by) fail('That one is already on the board');
        if (funny && !bg!.funny && r1FunnyCount(s, q) >= FUNNY_CAP) fail(`Only ${FUNNY_CAP} funny points per prompt`);
        const { id: _id, ...rest } = bg!;
        return setData(`bg1:${q}:${bid}`, { ...rest, judged: true, match, funny } satisfies R1BonusGuess);
      }
      const g = r1Guess(s, q, name);
      if (!g) fail('No guess to judge');
      if (by && by !== name) fail('That one is already on the board');
      if (funny && !g!.funny && r1FunnyCount(s, q) >= FUNNY_CAP) fail(`Only ${FUNNY_CAP} funny points per prompt`);
      return setData(`a1:${q}:${name}`, { ...g!, judged: true, match, funny, drink: match === 0 && !funny ? c.drink : undefined });
    }
    case 'g1Unjudge': {
      needGroom(); needLive(1);
      if (typeof b.id === 'string') {
        const bg = r1BonusGuesses(s, q).find((x) => x.id === b.id);
        if (!bg || !bg.judged) fail('Nothing to undo');
        const { id: _id, ...rest } = bg!;
        return setData(`bg1:${q}:${b.id}`, { ...rest, judged: false, match: 0, funny: false } satisfies R1BonusGuess);
      }
      const name = str(b.name);
      const g = r1Guess(s, q, name);
      if (!g || g.skipped) fail('Nothing to undo');
      return setData(`a1:${q}:${name}`, { ...g!, judged: false, match: 0, funny: false });
    }
    case 'g2Lock': {
      needGroom(); needLive(2);
      return setData(`g2:${q}`, numIn(b.value, 0, s.content.r2.questions[q]?.max ?? 1e12));
    }

    /* ───── players ───── */
    case 'r1Guess': {
      const name = needPlayer(); needLive(1);
      if (r1Turn(s, q).turn !== name) fail('Not your turn yet');
      const guess = str(b.guess, 60);
      if (!guess) fail('Type a guess');
      // Spelled the same as one of the groom's answers? No need to make him tap it.
      const auto = r1AutoMatch(r1GroomList(s, q) ?? [], guess, r1Found(s, q));
      return setData(`a1:${q}:${name}`, { guess, at: Date.now(), judged: auto !== null, match: auto ?? 0 } satisfies R1Guess);
    }
    case 'r1BonusGuess': {
      const name = needPlayer(); needLive(1);
      if (name === GROOM) fail('You’re the answer key this round');
      if (!r1BonusOn(s, q)) fail('The bonus hasn’t started');
      if (c.auto !== false && c.bonusEnds?.q === q && Date.now() > c.bonusEnds.at + 500) fail('Time’s up!');
      const found = r1Found(s, q);
      if (Object.keys(found).length >= 6) fail('The whole board is found!');
      const all = r1BonusGuesses(s, q);
      if (all.some((g) => g.name === name && !g.judged)) fail(`Wait for ${GROOM} to judge your last one`);
      const guess = str(b.guess, 60);
      if (!guess) fail('Type a guess');
      // Exact spelling auto-matches, even a tile someone already found: the first sender wins it, a later one shows as "too late".
      const auto = r1AutoMatch(r1GroomList(s, q) ?? [], guess, {});
      const at = Date.now();
      return setData(`bg1:${q}:${at.toString(36)}-${name}`, { name, guess, at, judged: auto !== null, match: auto ?? 0 } satisfies R1BonusGuess);
    }
    case 'r2Guess': {
      const name = needPlayer(); needLive(2);
      if (name === GROOM) fail('You’re the answer key this round');
      return setData(`a2:${q}:${name}`, numIn(b.value, 0, s.content.r2.questions[q]?.max ?? 1e12));
    }
    case 'r3Answer':
    case 'r3Walk':
    case 'r3Fifty':
    case 'r3Poll': {
      const name = needPlayer(); needLive(3);
      if (!participants(c, 3).includes(name)) fail('You’re the quizmaster this round');
      if (r3Status(s, name).status !== 'climbing') fail('You’re off the ladder');
      const life = (s.data[`l3:${name}`] as R3Lifelines | undefined) ?? {};
      const qq = s.content.r3.questions[q];
      if (b.type === 'r3Answer') {
        const choice = b.choice as Letter;
        if (!LETTERS.includes(choice)) fail('Pick A, B, C or D');
        if (life.fifty === q && r3FiftyRemoves(qq.answer, name, q).includes(choice)) fail('50:50 removed that one');
        return setData(`a3:${q}:${name}`, choice);
      }
      if (b.type === 'r3Walk') {
        await setData(`a3:${q}:${name}`, null);
        return setData(`w3:${name}`, q);
      }
      const k = b.type === 'r3Fifty' ? 'fifty' : 'poll';
      if (life[k] !== undefined) fail('Already used');
      return setData(`l3:${name}`, { ...life, [k]: q });
    }
    case 'r3Vote': {
      const name = needPlayer(); needLive(3);
      const st = participants(c, 3).includes(name) ? r3Status(s, name).status : 'quizmaster';
      if (st !== 'out' && st !== 'walked') fail('Only players off the ladder vote');
      const choice = b.choice as Letter;
      if (!LETTERS.includes(choice)) fail('Pick A, B, C or D');
      return setData(`v3:${q}:${name}`, choice);
    }
    case 'r5Clue': {
      const name = needPlayer(); needLive(5);
      if (r5Turn(s, q)?.giver !== name) fail('Only the clue giver can do that');
      return setData(`c5:${q}`, str(b.clue, 60) || null);
    }
    case 'r5Guess': {
      const name = needPlayer(); needLive(5);
      if (r5Turn(s, q)?.giver === name) fail('You’re giving the clue this turn');
      return setData(`a5:${q}:${name}`, Math.round(numIn(b.value, 0, 100)));
    }
    case 'r4Guess': {
      const name = needPlayer(); needLive(4);
      if (!participants(c, 4).includes(name)) fail('You’re the quizmaster this round');
      return setData(`a4:${q}:${name}`, Math.round(numIn(b.value, 1980, 2030)));
    }
    default:
      fail('Unknown action');
  }
}
