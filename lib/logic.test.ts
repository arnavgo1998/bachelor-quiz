import { describe, expect, it } from 'vitest';
import { computeScores, drinksNow, r1BonusPoints, r1FoundBy, r1AutoMatch, r1Order, nextRound, r1Turn, sameAnswer, r2Result, r3FiftyRemoves, r3Status, r4Points } from './logic';
import { DEFAULT_FRIENDS, GameState, GROOM, INITIAL_CONTROL } from './types';
import { everyoneOf, friendsOf, mergeRosterFields, nameHasHistory, removeFromControl, renameInState, rosterLocked, turnHandOff, validateNewName } from './roster';
import { autoNextMs, bonusDue, bonusOver, everyoneIn } from './auto';

const PLAYERS = DEFAULT_FRIENDS;
import { r5NewTurn } from './r5';

const [P0, P1, P2, P3, P4, P5] = PLAYERS;
const G = GROOM;

function state(over: Partial<GameState> = {}): GameState {
  return {
    control: { ...INITIAL_CONTROL, stage: 'question', ...(over.control ?? {}) },
    content: {
      r1: { prompts: [{ prompt: 'Chinese order' }, { prompt: 'Cocktails' }] },
      r2: { questions: [{ question: 'Bribes' }] },
      r3: {
        questions: Array.from({ length: 10 }, (_, i) => ({ question: `Q${i}`, options: ['a', 'b', 'c', 'd'], answer: 'A' as const })),
      },
      r4: { photos: [{ id: 'p1', age: 2019 }] },
      ...(over.content ?? {}),
    },
    players: {},
    contentFull: undefined as never,
    fromRepo: [false, false, false, false],
    data: over.data ?? {},
    version: 1,
  };
}

describe('round 1', () => {
  it('rotates the first guesser each prompt', () => {
    expect(r1Order(INITIAL_CONTROL, 0)[0]).toBe(PLAYERS[0]);
    expect(r1Order(INITIAL_CONTROL, 1)[0]).toBe(PLAYERS[1]);
    expect(r1Order(INITIAL_CONTROL, 6)[0]).toBe(PLAYERS[0]);
  });
  it('waits for the groom, then walks turns and pending judgements', () => {
    expect(r1Turn(state(), 0).turn).toBeNull();
    const s = state({ data: { 'g1:0': ['a', 'b', 'c', 'd', 'e', 'f'] } });
    expect(r1Turn(s, 0).turn).toBe(`${P0}`);
    s.data[`a1:0:${P0}`] = { guess: 'x', at: 1, judged: false, match: 0 };
    expect(r1Turn(s, 0).pending?.name).toBe(`${P0}`);
    s.data[`a1:0:${P0}`] = { guess: 'x', at: 1, judged: true, match: 1 };
    expect(r1Turn(s, 0).turn).toBe(`${P1}`);
  });
  it('scores 6 for #1 down to 1 for #6 and strikes drink', () => {
    const s = state({
      control: { ...INITIAL_CONTROL, stage: 'question', round: 1, q: 0 },
      data: {
        'g1:0': ['a', 'b', 'c', 'd', 'e', 'f'],
        [`a1:0:${P0}`]: { guess: 'a', at: 1, judged: true, match: 1 },
        [`a1:0:${P1}`]: { guess: 'f', at: 1, judged: true, match: 6 },
        [`a1:0:${P2}`]: { guess: 'z', at: 1, judged: true, match: 0, drink: 'sips' },
      },
    });
    const rows = computeScores(s).rows;
    expect(rows.find((r) => r.name === `${P0}`)!.total).toBe(6);
    expect(rows.find((r) => r.name === `${P1}`)!.total).toBe(1);
    expect(drinksNow(s).map((d) => d.name)).toEqual([`${P2}`]);
  });
});

describe('round 2', () => {
  it('closest without going over wins, ties share, all-bust nobody', () => {
    expect(r2Result(100, { A: 90, B: 95, C: 101 })).toMatchObject({ winners: ['B'], exact: false, busts: ['C'], furthest: ['A'] });
    expect(r2Result(100, { A: 100, B: 100 })).toMatchObject({ winners: ['A', 'B'], exact: true });
    expect(r2Result(100, { A: 200 })).toMatchObject({ winners: [], busts: ['A'] });
  });
  it('exact is worth 5, closest 3', () => {
    const s = state({
      control: { ...INITIAL_CONTROL, revealed: { 'r2:0': 'off' } },
      data: { 'g2:0': 9500, [`a2:0:${P0}`]: 9500, [`a2:0:${P3}`]: 9000 },
    });
    expect(computeScores(s).rows.find((r) => r.name === `${P0}`)!.rounds[1]).toBe(5);
    expect(computeScores(s).rows.find((r) => r.name === `${P3}`)!.rounds[1]).toBe(0);
  });
});

describe('round 3', () => {
  const revealed = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`r3:${i}`, 'sips' as const]));
  it('climbs, falls to the safe level, and drinks levels lost', () => {
    const data: Record<string, unknown> = {};
    for (let i = 0; i < 6; i++) data[`a3:${i}:${P3}`] = 'A';
    data[`a3:6:${P3}`] = 'B'; // wrong on Q7 after 6 right → safe at 5 (8 pts), lost 1 level
    const s = state({ control: { ...INITIAL_CONTROL, stage: 'reveal', round: 3, q: 6, revealed: revealed(7) }, data });
    expect(r3Status(s, `${P3}`)).toMatchObject({ status: 'climbing', level: 5, banked: 8, lost: 1, fellAt: 6 });
    expect(drinksNow(s).find((d) => d.name === `${P3}`)?.amount).toBe(1);
  });
  it('no knockouts: after a fall you keep climbing from the safe level', () => {
    const data: Record<string, unknown> = { [`a3:0:${P3}`]: 'B', [`a3:1:${P3}`]: 'A', [`a3:2:${P3}`]: 'B', [`a3:3:${P3}`]: 'A' };
    const s = state({ control: { ...INITIAL_CONTROL, stage: 'reveal', round: 3, q: 3, revealed: revealed(4) }, data });
    expect(r3Status(s, `${P3}`)).toMatchObject({ status: 'climbing', level: 1, banked: 1, fellAt: 2 });
  });
  it('walking banks current points; no answer just stays put', () => {
    const s = state({
      control: { ...INITIAL_CONTROL, round: 3, q: 2, revealed: revealed(2) },
      data: { [`a3:0:${P5}`]: 'A', [`a3:1:${P5}`]: 'A', [`w3:${P5}`]: 2, [`a3:0:${P4}`]: 'A' },
    });
    expect(r3Status(s, `${P5}`)).toMatchObject({ status: 'walked', banked: 2 });
    expect(r3Status(s, `${P4}`)).toMatchObject({ status: 'climbing', banked: 1, level: 1 });
  });
  it('setter gets the round average', () => {
    const s = state({
      control: { ...INITIAL_CONTROL, round: 3, revealed: revealed(1), sitOut: { 3: `${P2}` } },
      data: { [`a3:0:${P0}`]: 'A', [`a3:0:${P1}`]: 'A', [`a3:0:${P3}`]: 'A', [`a3:0:${P4}`]: 'A', [`a3:0:${P5}`]: 'B' },
    });
    const setter = computeScores(s).rows.find((r) => r.name === `${P2}`)!;
    expect(setter.avg[2]).toBe(true);
    expect(setter.rounds[2]).toBe(1); // (1+1+1+1+0)/5 = 0.8 → 1
  });
  it('50:50 always keeps the right answer', () => {
    for (const n of PLAYERS) expect(r3FiftyRemoves('C', n, 3)).not.toContain('C');
    expect(r3FiftyRemoves('C', `${P3}`, 3)).toHaveLength(2);
  });
});

describe('round 4 + drinks', () => {
  it('scores by distance and makes the groom drink double', () => {
    expect([0, 1, 2, 3].map(r4Points)).toEqual([3, 2, 1, 0]);
    const s = state({
      control: { ...INITIAL_CONTROL, stage: 'reveal', round: 4, q: 0, revealed: { 'r4:0': 'shots' }, sitOut: { 4: `${P1}` } },
      data: { [`a4:0:${G}`]: 2022, [`a4:0:${P3}`]: 2032, [`a4:0:${P5}`]: 2019 },
    });
    const d = drinksNow(s);
    expect(d.find((x) => x.name === `${G}`)).toMatchObject({ amount: 1, level: 'shots' }); // shots capped at 1
    expect(d.find((x) => x.name === `${P3}`)).toBeTruthy();
    expect(d.find((x) => x.name === `${P5}`)).toBeFalsy();
    expect(computeScores(s).groom[1]).toMatchObject({ rank: 2, score: 0 });
  });
  it('drinking off means no drinks', () => {
    const s = state({ control: { ...INITIAL_CONTROL, stage: 'reveal', round: 4, q: 0, revealed: { 'r4:0': 'off' } }, data: { [`a4:0:${P3}`]: 40 } });
    expect(drinksNow(s)).toHaveLength(0);
  });
});

describe('round 1 auto-match', () => {
  it('matches the same answer regardless of case, spaces, punctuation and plurals', () => {
    expect(sameAnswer('Jalebi', ' jalebis ')).toBe(true);
    expect(sameAnswer('Kaju katli', 'KAJU-KATLI')).toBe(true);
    expect(sameAnswer('Gulab jamun', 'gulab jamun!')).toBe(true);
    expect(sameAnswer('Chilli Chicken', 'chilly chicken')).toBe(false); // close but not the same: groom decides
  });
  it('only auto-matches answers still hidden', () => {
    const list = ['Kaju katli', 'Ghewar', 'Gulab jamun', 'Jalebi', 'Rabdi', 'Peda'];
    expect(r1AutoMatch(list, 'jalebi', {})).toBe(4);
    expect(r1AutoMatch(list, 'jalebi', { 4: 'someone' })).toBe(null);
    expect(r1AutoMatch(list, 'rasgulla', {})).toBe(null);
  });
});

describe('skipping a round', () => {
  const played = (rounds: Record<string, 'off'>) => state({ control: { ...INITIAL_CONTROL, revealed: rounds } });
  it('goes to the next round not yet played', () => {
    const s = played({ 'r1:0': 'off', 'r1:1': 'off', 'r2:0': 'off' });
    expect(nextRound(s, 2)).toBe(3);
    expect(nextRound(s, 3)).toBe(4); // skip III → IV
  });
  it('after playing a skipped round late, goes to the final instead of replaying', () => {
    const s = played({ 'r1:0': 'off', 'r1:1': 'off', 'r2:0': 'off', 'r4:0': 'off' });
    expect(nextRound(s, 4)).toBe(3); // IV finished, III still to play
    expect(nextRound(s, 3)).toBeNull(); // III finished late → final, not IV again
  });
});
describe('skipping a round, empty', () => {
  it('an empty skipped round does not come back', () => {
    const s = state({ control: { ...INITIAL_CONTROL, revealed: { 'r1:0': 'off', 'r1:1': 'off', 'r2:0': 'off', 'r4:0': 'off' } }, content: { r3: { questions: [] } } as never });
    expect(nextRound(s, 4)).toBeNull();
  });
});

describe('feud bonus + funny', () => {
  const allTurns = (extra: Record<string, unknown> = {}) => {
    const data: Record<string, unknown> = { 'g1:0': ['a', 'b', 'c', 'd', 'e', 'f'], 'b1on:0': 1, ...extra };
    PLAYERS.forEach((n, i) => { data[`a1:0:${n}`] ??= { guess: `miss${i}`, at: i, judged: true, match: 0 }; });
    return state({ control: { ...INITIAL_CONTROL, stage: 'question', round: 1, q: 0 }, data });
  };
  const total = (s: GameState, n: string) => computeScores(s).rows.find((r) => r.name === n)!.total;

  it('bonus finds are worth half, rounded up', () => {
    expect([1, 2, 3, 4, 5, 6].map(r1BonusPoints)).toEqual([3, 3, 2, 2, 1, 1]);
  });
  it('the first right bonus guess wins the tile; a later one gets nothing', () => {
    const s = allTurns({
      'bg1:0:b-x': { name: `${P2}`, guess: 'b!', at: 200, judged: true, match: 2 },
      'bg1:0:a-x': { name: `${P1}`, guess: 'b', at: 100, judged: true, match: 2 },
    });
    expect(r1FoundBy(s, 0)[2]).toEqual({ name: `${P1}`, bonus: 'a-x' });
    expect(total(s, `${P1}`)).toBe(3);
    expect(total(s, `${P2}`)).toBe(0);
  });
  it('the bonus queue is judged oldest first, after every turn', () => {
    const s = allTurns({
      'bg1:0:2': { name: `${P3}`, guess: 'q', at: 300, judged: false, match: 0 },
      'bg1:0:1': { name: `${P4}`, guess: 'r', at: 250, judged: false, match: 0 },
    });
    expect(r1Turn(s, 0)).toMatchObject({ done: true, pending: { name: `${P4}`, id: '1' } });
  });
  it('funny adds a point and cancels the strike drink', () => {
    const s = allTurns({
      [`a1:0:${P0}`]: { guess: 'lol', at: 1, judged: true, match: 0, funny: true, drink: 'sips' },
      [`a1:0:${P1}`]: { guess: 'a', at: 1, judged: true, match: 1, funny: true },
      'bg1:0:z': { name: `${P2}`, guess: 'haha', at: 9, judged: true, match: 0, funny: true },
    });
    expect(total(s, `${P0}`)).toBe(1);
    expect(total(s, `${P1}`)).toBe(7);
    expect(total(s, `${P2}`)).toBe(1);
    expect(drinksNow(s).some((d) => d.name === `${P0}`)).toBe(false);
  });
});

describe('round 5 (Mind Meld)', () => {
  it('scores guesses by distance and gives the clue giver the room average', () => {
    const s = state({
      control: { ...INITIAL_CONTROL, stage: 'reveal', round: 5, q: 0, revealed: { 'r5:0': 'off' } },
      data: { 't5:0': { giver: P0, card: 0, target: 50 }, [`a5:0:${P1}`]: 52, [`a5:0:${P2}`]: 60, [`a5:0:${P3}`]: 90 },
    });
    const rows = computeScores(s).rows;
    const r5 = (n: string) => rows.find((r) => r.name === n)!.rounds[4];
    expect(r5(P1)).toBe(4);
    expect(r5(P2)).toBe(2);
    expect(r5(P3)).toBe(0);
    expect(r5(P0)).toBe(2); // round((4+2+0)/3)
  });
  it('groom mode makes the groom the clue giver', () => {
    const s = state({ data: {} });
    expect(r5NewTurn(s, 3).giver).toBe(GROOM);
    expect(r5NewTurn({ ...s, data: { m5: 'all' } }, 0).giver).not.toBe(undefined);
  });
});

describe('round 6 (The Den)', () => {
  it('only the den scores, by distance', () => {
    const s = state({
      control: { ...INITIAL_CONTROL, stage: 'reveal', round: 6, q: 1, revealed: { 'r6:0': 'off', 'r6:1': 'off' } },
      data: { 't6:0': { den: P0, domain: 0, number: 40 }, 'a6:0': 40, 't6:1': { den: P1, domain: 1, number: 70 }, 'a6:1': 80 },
    });
    const rows = computeScores(s).rows;
    const r6 = (n: string) => rows.find((r) => r.name === n)!.rounds[5];
    expect(r6(P0)).toBe(5);
    expect(r6(P1)).toBe(2);
    expect(r6(P2)).toBe(0);
  });
});

describe('roster', () => {
  const ctl = (roster: string[] | null = null) => ({ ...INITIAL_CONTROL, roster });
  it('falls back to the config friends until the host edits the list', () => {
    expect(friendsOf(ctl())).toEqual(DEFAULT_FRIENDS);
    expect(everyoneOf(ctl(['A', 'B']))).toEqual(['A', 'B', G]);
  });
  it('rejects blank, too long, the groom, case-duplicates and a 17th friend', () => {
    const c = ctl(['Arjun', 'Kabir']);
    expect(validateNewName(c, '  Zoya ')).toBe('Zoya');
    expect(() => validateNewName(c, '   ')).toThrow();
    expect(() => validateNewName(c, 'x'.repeat(17))).toThrow();
    expect(() => validateNewName(c, G)).toThrow();
    expect(() => validateNewName(c, 'arjun')).toThrow();
    expect(validateNewName(c, 'arjun', 'Arjun')).toBe('arjun');
    expect(() => validateNewName(ctl(Array.from({ length: 16 }, (_, i) => `P${i}`)), 'Late')).toThrow();
  });
  it('rename moves keys, name fields, the player record and sit-outs, and nothing else', () => {
    const s = state({
      control: { ...INITIAL_CONTROL, roster: ['Arjun', 'Kabir'], sitOut: { 3: 'Kabir' } },
      data: {
        'a2:0:Kabir': 5, 'a2:0:Kabira': 9, 'adj:Kabir': 2, 'away:Kabir': 1,
        'bg1:0:x-Kabir': { name: 'Kabir', guess: 'Kabir', at: 1, judged: false, match: 0 },
        't5:0': { giver: 'Kabir', card: 1, target: 50 }, 't6:0': { den: 'Kabir', domain: 1, number: 4 },
      },
    });
    s.players = { Kabir: { name: 'Kabir', colour: 'red', joinedAt: 1, photo: 'p' } };
    const r = renameInState(s, 'Kabir', 'Kabbu');
    expect(r.data['a2:0:Kabbu']).toBe(5);
    expect(r.data['a2:0:Kabir']).toBeUndefined();
    expect(r.data['a2:0:Kabira']).toBe(9);
    expect(r.data['adj:Kabbu']).toBe(2);
    expect(r.data['away:Kabbu']).toBe(1);
    expect((r.data['bg1:0:x-Kabir'] as { name: string; guess: string })).toMatchObject({ name: 'Kabbu', guess: 'Kabir' });
    expect((r.data['t5:0'] as { giver: string }).giver).toBe('Kabbu');
    expect((r.data['t6:0'] as { den: string }).den).toBe('Kabbu');
    expect(r.players.Kabbu).toMatchObject({ name: 'Kabbu', photo: 'p' });
    expect(r.players.Kabir).toBeUndefined();
    expect(r.control.roster).toEqual(['Arjun', 'Kabbu']);
    expect(r.control.sitOut[3]).toBe('Kabbu');
  });
  it('remove drops the name and clears their sit-out', () => {
    const c = removeFromControl({ ...INITIAL_CONTROL, roster: ['Arjun', 'Kabir'], sitOut: { 3: 'Kabir', 4: 'Arjun' } }, 'Kabir');
    expect(c.roster).toEqual(['Arjun']);
    expect(c.sitOut[3]).toBeNull();
    expect(c.sitOut[4]).toBe('Arjun');
  });
  it('auto reveal in Mind Meld ignores someone removed from the roster', () => {
    const s = state({
      control: { ...INITIAL_CONTROL, stage: 'question', round: 5, q: 0, roster: ['Arjun', 'Kabir'] },
      data: { 't5:0': { giver: G, card: 0, target: 50 }, 'a5:0:Arjun': 40, 'a5:0:Kabir': 60 },
    });
    s.players = { Arjun: { name: 'Arjun', colour: 'a', joinedAt: 1 }, Kabir: { name: 'Kabir', colour: 'a', joinedAt: 1 }, Neil: { name: 'Neil', colour: 'a', joinedAt: 1 } };
    expect(everyoneIn(s)).toBe(true);
  });
});

describe('auto pilot timing', () => {
  it('waits for the whole Don\'t Go Over reveal plus 7 seconds, however many guessed', () => {
    const names = Array.from({ length: 11 }, (_, i) => `P${i}`);
    const data: Record<string, unknown> = {};
    names.forEach((n, i) => { data[`a2:0:${n}`] = i; });
    const s = state({ control: { ...INITIAL_CONTROL, stage: 'question', round: 2, q: 0, roster: names }, data });
    expect(autoNextMs(s)).toBeGreaterThanOrEqual(1700 + 11 * 650 + 300 + 2500 + 7000);
    expect(autoNextMs(state({ control: { ...INITIAL_CONTROL, round: 6 } }))).toBe(10500);
  });
});

describe('roster review fixes', () => {
  const p = (name: string) => ({ name, colour: 'a', joinedAt: 1 });
  it('removing the live den hands the turn to the next awake person and clears their guess', () => {
    const s = state({ control: { ...INITIAL_CONTROL, stage: 'question', round: 6, q: 0, roster: ['Arjun', 'Kabir', 'Rohan'] }, data: { 't6:0': { den: 'Kabir', domain: 1, number: 40 }, 'a6:0': 30 } });
    s.players = { Arjun: p('Arjun'), Kabir: p('Kabir'), Rohan: p('Rohan') };
    expect(turnHandOff(s, 'Kabir')).toEqual([['a6:0', null], ['t6:0', { den: 'Rohan', domain: 1, number: 40 }]]);
  });
  it('removing the live Mind Meld clue giver hands the clue on and clears the clue', () => {
    const s = state({ control: { ...INITIAL_CONTROL, stage: 'question', round: 5, q: 2, roster: ['Arjun', 'Kabir'] }, data: { 't5:2': { giver: 'Kabir', card: 3, target: 50 }, 'c5:2': 'hi', 'a5:2:Arjun': 40 } });
    s.players = { Arjun: p('Arjun'), Kabir: p('Kabir') };
    const out = turnHandOff(s, 'Kabir');
    expect(out).toContainEqual(['c5:2', null]);
    expect(out).toContainEqual(['a5:2:Arjun', null]);
    expect(out.find(([k]) => k === 't5:2')?.[1]).toMatchObject({ giver: 'Arjun' });
    expect(turnHandOff(s, 'Arjun')).toEqual([]);
  });
  it('a name that still has stored answers or a player record counts as taken', () => {
    const s = state({ data: { 'a2:0:Neil': 5 } });
    expect(nameHasHistory(s, 'neil')).toBe(true);
    expect(nameHasHistory(s, 'Zoya')).toBe(false);
    s.players = { Zoya: p('Zoya') };
    expect(nameHasHistory(s, 'Zoya')).toBe(true);
  });
  it('the roster is locked while a Feud prompt is live', () => {
    expect(rosterLocked({ ...INITIAL_CONTROL, round: 1, stage: 'question' })).toBeTruthy();
    expect(rosterLocked({ ...INITIAL_CONTROL, round: 1, stage: 'reveal' })).toBeNull();
    expect(rosterLocked({ ...INITIAL_CONTROL, round: 2, stage: 'question' })).toBeNull();
  });
  it('names cannot contain a colon or be only digits', () => {
    const c = { ...INITIAL_CONTROL, roster: ['Arjun'] };
    expect(() => validateNewName(c, 'A:B')).toThrow();
    expect(() => validateNewName(c, '42')).toThrow();
    expect(validateNewName(c, 'Agent 47')).toBe('Agent 47');
  });
});

describe('rename write', () => {
  it('merges only roster, sit-outs and bots into the latest control, so a move made meanwhile survives', () => {
    const latest = { ...INITIAL_CONTROL, stage: 'question' as const, round: 2 as const, q: 3, roster: ['Arjun', 'Kabir'] };
    const renamed = { ...INITIAL_CONTROL, stage: 'reveal' as const, round: 2 as const, q: 2, roster: ['Arjun', 'Kabbu'], sitOut: { 3: 'Kabbu' } };
    const m = mergeRosterFields(latest, renamed);
    expect(m).toMatchObject({ stage: 'question', q: 3, roster: ['Arjun', 'Kabbu'], sitOut: { 3: 'Kabbu' } });
  });
});

describe('auto pilot: Feud bonus', () => {
  const list = ['a', 'b', 'c', 'd', 'e', 'f'];
  const allTurns = (match: (i: number) => number) =>
    Object.fromEntries(PLAYERS.map((p, i) => [`a1:0:${p}`, { guess: 'x', at: i, judged: true, match: match(i) }]));
  const live = { ...INITIAL_CONTROL, stage: 'question' as const, round: 1 as const, q: 0 };
  it('is due once every turn is judged and tiles are still hidden', () => {
    expect(bonusDue(state({ control: live, data: { 'g1:0': list, ...allTurns((i) => (i === 0 ? 1 : 0)) } }))).toBe(true);
  });
  it('is not due while turns remain, once it has started, or with auto pilot off', () => {
    const base: Record<string, unknown> = { 'g1:0': list, ...allTurns(() => 0) };
    const missingOne = { ...base }; delete missingOne[`a1:0:${PLAYERS[5]}`];
    expect(bonusDue(state({ control: live, data: missingOne }))).toBe(false);
    expect(bonusDue(state({ control: live, data: { ...base, 'b1on:0': 1 } }))).toBe(false);
    expect(bonusDue(state({ control: { ...live, auto: false }, data: base }))).toBe(false);
  });
  it('is not due when the whole board was found in the turns', () => {
    expect(bonusDue(state({ control: live, data: { 'g1:0': list, ...allTurns((i) => i + 1) } }))).toBe(false);
  });
});

describe('auto pilot: 30-second bonus', () => {
  const list = ['a', 'b', 'c', 'd', 'e', 'f'];
  const turns = Object.fromEntries(PLAYERS.map((p, i) => [`a1:0:${p}`, { guess: 'x', at: i, judged: true, match: i === 0 ? 1 : 0 }]));
  const ctl = (over = {}) => ({ ...INITIAL_CONTROL, stage: 'question' as const, round: 1 as const, q: 0, bonusEnds: { q: 0, at: 1000 }, ...over });
  const base = { 'g1:0': list, ...turns, 'b1on:0': 1 };
  it('ends when the 30 seconds are up and nothing is waiting for the groom', () => {
    expect(bonusOver(state({ control: ctl(), data: base }), 999)).toBe(false);
    expect(bonusOver(state({ control: ctl(), data: base }), 1000)).toBe(true);
  });
  it('waits for the groom to judge a guess sent before the buzzer', () => {
    const pending = { 'bg1:0:x-P': { name: PLAYERS[1], guess: 'kaju', at: 900, judged: false, match: 0 } };
    expect(bonusOver(state({ control: ctl(), data: { ...base, ...pending } }), 5000)).toBe(false);
  });
  it('ends early when the whole board is found', () => {
    const all = Object.fromEntries(PLAYERS.map((p, i) => [`a1:0:${p}`, { guess: 'x', at: i, judged: true, match: i + 1 }]));
    expect(bonusOver(state({ control: ctl(), data: { 'g1:0': list, ...all, 'b1on:0': 1 } }), 10)).toBe(true);
  });
  it('never ends by itself with auto pilot off or for a different prompt', () => {
    expect(bonusOver(state({ control: ctl({ auto: false }), data: base }), 5000)).toBe(false);
    expect(bonusOver(state({ control: ctl({ bonusEnds: { q: 3, at: 1000 } }), data: base }), 5000)).toBe(false);
  });
});
