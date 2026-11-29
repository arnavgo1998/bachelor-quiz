import {
  computeScores, drinksNow, FUNNY_CAP, isRevealed, participants, r1BonusGuesses, r1BonusOn, r1BonusPoints, r1FoundBy, r1FunnyCount, r1GroomList, r1Guess, r1Order, r1Points, r1Turn,
  r2Answer, r2Guesses, r2Result, r3FiftyRemoves, r3Ladder, r3Safe, r3Status, r4Guesses, r4Points, nextRound, roundLength,
  GroomCard, ScoreRow,
} from './logic';
import {
  COLOURS, DrinkEvent, DrinkLevel, GameState, GROOM, Letter, LETTERS, R3Lifelines, Role, RoundNo, Stage,
} from './types';
import { everyoneOf } from './roster';
import { R5_CARDS, r5Guesses, r5Mode, r5Result, r5Turn } from './r5';
import { R6_DOMAINS, r6Result, r6Turn } from './r6';

/**
 * What each screen is allowed to see. Hidden answers are stripped here, on the server,
 * so no phone (and not the host controls either) ever receives them before the reveal.
 */

export type R1View = {
  prompt: string;
  order: string[];
  groomLocked: boolean;
  tiles: { rank: number; text: string | null; pts: number; by: string | null; bonus?: boolean }[];
  turn: string | null;
  pending: { name: string; guess: string; id?: string } | null;
  /** 'funny' = not on his list but he loved it (no strike) */
  log: { name: string; guess: string; result: number | 'strike' | 'skip' | 'funny'; funny?: boolean }[];
  /** fastest-finger bonus after everyone's turn */
  bonus: boolean;
  /** ms left on auto pilot's 30-second bonus, or null when untimed */
  bonusEndsIn: number | null;
  canBonus: boolean;
  /** judged bonus guesses, oldest first. 'late' = right answer, but someone got there first */
  bonusLog: { id: string; name: string; guess: string; result: number | 'miss' | 'late'; pts: number; funny: boolean }[];
  myBonusPending: string | null;
  funnyLeft: number;
  done: boolean;
  revealed: boolean;
  groomList: string[] | null;
  /** pre-filled answers from the repo file, groom only */
  groomDraft: string[] | null;
  myGuess: string | null;
};
export type R2View = {
  question: string;
  prefix: string;
  unit: string;
  /** answers like 8.47 (CGPA, ratings): the keypad gets a decimal point */
  decimal: boolean;
  /** hard ceiling, e.g. 10 for CGPA, 5 for a rating */
  max: number | null;
  groomLocked: boolean;
  groomAnswer: number | null;
  groomDraft: number | null;
  locked: string[];
  revealed: boolean;
  answer: number | null;
  guesses: { name: string; value: number }[] | null;
  result: { winners: string[]; exact: boolean; busts: string[]; furthest: string[] } | null;
  myGuess: number | null;
};
export type R3View = {
  question: string;
  options: string[];
  ladder: number[];
  safe: number[];
  revealed: boolean;
  correct: Letter | null;
  participants: string[];
  statuses: { name: string; status: string; level: number; banked: number; fellAt?: number }[];
  locked: string[];
  picks: { name: string; choice: Letter }[] | null;
  me: null | {
    playing: boolean;
    status: string;
    level: number;
    banked: number;
    answer: Letter | null;
    fifty: 'available' | 'active' | 'used';
    poll: 'available' | 'active' | 'used';
    removed: Letter[];
    pollResult: Record<Letter, number> | null;
    isAudience: boolean;
    vote: Letter | null;
  };
  audience: string[];
  quizmaster: string | null;
};
export type R4View = {
  photoId: string | null;
  cutout: boolean;
  revealed: boolean;
  age: number | null;
  caption: string | null;
  participants: string[];
  locked: string[];
  guesses: { name: string; value: number; pts: number }[] | null;
  myGuess: number | null;
  quizmaster: string | null;
};

export type PlayerView = {
  name: string;
  colour: string;
  joined: boolean;
  photo: string | null;
  away?: boolean;
  bot?: boolean; // TEST-MODE
};

export type R5View = {
  giver: string;
  left: string;
  right: string;
  clue: string | null;
  /** only for the clue giver, or once revealed */
  target: number | null;
  locked: string[];
  revealed: boolean;
  guesses: { name: string; value: number; pts: number }[] | null;
  giverPts: number | null;
  myGuess: number | null;
};

export type R6View = {
  den: string;
  domain: string;
  low: string;
  high: string;
  /** hidden from the den and the TV until the reveal */
  number: number | null;
  locked: boolean;
  guess: number | null;
  revealed: boolean;
  pts: number | null;
};

export type View = {
  v: number;
  role: Role;
  me: string | null;
  isAdmin: boolean;
  crew: string | null;
  stage: Stage;
  round: RoundNo;
  q: number;
  total: number;
  drink: DrinkLevel;
  sitOut: { 3: string | null; 4: string | null };
  partnerCall: 'unused' | 'calling' | 'used';
  clue: number;
  overlay: 'scores' | null;
  volume: number;
  testMode?: boolean; // TEST-MODE
  bots?: string[]; // TEST-MODE
  roundSizes: number[];
  /** The round the host goes to next (skips rounds already played). null = the final. */
  nextRound: number | null;
  players: PlayerView[];
  scores: { rows: ScoreRow[]; groom: GroomCard[]; played?: boolean[] };
  drinks: (DrinkEvent & { level: DrinkLevel })[];
  r1: R1View | null;
  r2: R2View | null;
  r3: R3View | null;
  r4: R4View | null;
  r5?: R5View | null;
  r6?: R6View | null;
  r5Mode?: 'groom' | 'all';
  auto?: boolean;
  /** ms until the reveal moves on by itself, at the moment this view was built */
  autoNextIn?: number | null;
};

export function buildView(s: GameState, role: Role, me: string | null, isAdmin: boolean, crew: string | null = null): View {
  const c = s.control;
  const { round, q } = c;
  const live = c.stage === 'question' || c.stage === 'reveal';
  const revealed = isRevealed(c, round, q);
  const isGroom = role === 'groom';

  const view: View = {
    v: s.version,
    role,
    me,
    isAdmin,
    crew,
    stage: c.stage,
    round,
    q,
    total: roundLength(s, round),
    drink: c.drink,
    sitOut: { 3: c.sitOut[3] ?? null, 4: c.sitOut[4] ?? null },
    partnerCall: c.partnerCall,
    clue: c.clue,
    overlay: c.overlay,
    volume: c.volume ?? 0.8,
    testMode: !!c.testMode, // TEST-MODE
    bots: c.testMode ? (c.bots ?? []) : [], // TEST-MODE
    roundSizes: ([1, 2, 3, 4, 5, 6] as RoundNo[]).map((r) => roundLength(s, r)),
    nextRound: nextRound(s, round),
    players: everyoneOf(c).map((name, i) => ({
      name,
      colour: s.players[name]?.colour ?? COLOURS[i % COLOURS.length],
      joined: !!s.players[name],
      photo: s.players[name]?.photo ?? null,
      away: !!s.data[`away:${name}`],
      bot: !!s.players[name]?.bot, // TEST-MODE
    })),
    scores: computeScores(s),
    drinks: drinksNow(s),
    r1: null,
    r2: null,
    r3: null,
    r4: null,
    r5: null,
    r6: null,
    r5Mode: r5Mode(s),
    auto: c.auto !== false,
    autoNextIn: c.stage === 'reveal' && c.auto !== false && c.autoNextAt ? Math.max(0, c.autoNextAt - Date.now()) : null,
  };
  if (!live) return view;

  if (round === 1 && s.content.r1.prompts[q]) {
    const list = r1GroomList(s, q);
    const foundBy = r1FoundBy(s, q);
    const found = Object.fromEntries(Object.entries(foundBy).map(([k, v]) => [k, v.name])) as Record<number, string>;
    const t = r1Turn(s, q);
    const log: R1View['log'] = [];
    for (const name of r1Order(c, q)) {
      const g = r1Guess(s, q, name);
      if (g?.judged) log.push({ name, guess: g.guess, result: g.skipped ? 'skip' : g.match > 0 ? g.match : g.funny ? 'funny' : 'strike', ...(g.funny ? { funny: true } : {}) });
    }
    const bonusAll = r1BonusGuesses(s, q);
    const bonusLog: R1View['bonusLog'] = bonusAll
      .filter((g) => g.judged)
      .map((g) => {
        const won = g.match > 0 && foundBy[g.match]?.bonus === g.id;
        return { id: g.id, name: g.name, guess: g.guess, result: won ? g.match : g.match > 0 ? 'late' : 'miss', pts: (won ? r1BonusPoints(g.match) : 0) + (g.funny ? 1 : 0), funny: !!g.funny };
      });
    const bonus = r1BonusOn(s, q);
    view.r1 = {
      prompt: s.content.r1.prompts[q].prompt,
      order: r1Order(c, q),
      groomLocked: !!list,
      tiles: [1, 2, 3, 4, 5, 6].map((rank) => ({
        rank,
        pts: r1Points(rank),
        by: found[rank] ?? null,
        ...(foundBy[rank]?.bonus ? { bonus: true } : {}),
        text: list && (found[rank] || revealed || isGroom) ? list[rank - 1] : null,
      })),
      turn: t.turn,
      pending: t.pending,
      log,
      bonus,
      bonusEndsIn: bonus && c.auto !== false && c.bonusEnds?.q === q ? Math.max(0, c.bonusEnds.at - Date.now()) : null,
      canBonus: t.done && !revealed && !bonus && Object.keys(found).length < 6,
      bonusLog,
      myBonusPending: me ? (bonusAll.find((g) => g.name === me && !g.judged)?.guess ?? null) : null,
      funnyLeft: Math.max(0, FUNNY_CAP - r1FunnyCount(s, q)),
      done: t.done,
      revealed,
      groomList: isGroom ? list : null,
      groomDraft: isGroom ? (s.content.r1.prompts[q].answers ?? null) : null,
      myGuess: me ? (r1Guess(s, q, me)?.guess ?? null) : null,
    };
  }

  if (round === 2 && s.content.r2.questions[q]) {
    const qq = s.content.r2.questions[q];
    const a = r2Answer(s, q);
    const gs = r2Guesses(s, q);
    view.r2 = {
      question: qq.question,
      prefix: qq.prefix ?? '',
      unit: qq.unit ?? '',
      decimal: !!qq.decimal,
      max: qq.max ?? null,
      groomLocked: a !== null,
      groomAnswer: isGroom ? a : null,
      groomDraft: isGroom ? (qq.answer ?? null) : null,
      locked: Object.keys(gs),
      revealed,
      answer: revealed ? a : null,
      guesses: revealed ? Object.entries(gs).map(([name, value]) => ({ name, value })).sort((x, y) => x.value - y.value) : null,
      result: revealed && a !== null ? r2Result(a, gs) : null,
      myGuess: me ? (gs[me] ?? null) : null,
    };
  }

  if (round === 3 && s.content.r3.questions[q]) {
    const qq = s.content.r3.questions[q];
    const field = participants(c, 3);
    const statuses = field.map((name) => ({ name, ...r3Status(s, name) }));
    const audience = statuses.filter((x) => x.status === 'out' || x.status === 'walked').map((x) => x.name);
    const locked = field.filter((n) => s.data[`a3:${q}:${n}`]);
    let mine: R3View['me'] = null;
    if (me) {
      const st = statuses.find((x) => x.name === me);
      const life = (s.data[`l3:${me}`] as R3Lifelines | undefined) ?? {};
      const state = (used?: number) => (used === undefined ? 'available' : used === q ? 'active' : 'used') as 'available' | 'active' | 'used';
      const removed = life.fifty === q ? r3FiftyRemoves(qq.answer, me, q) : [];
      let pollResult: Record<Letter, number> | null = null;
      if (life.poll === q) {
        pollResult = { A: 0, B: 0, C: 0, D: 0 };
        for (const n of audience) {
          const v = s.data[`v3:${q}:${n}`] as Letter | undefined;
          if (v) pollResult[v]++;
        }
        // No knockouts means little or no audience: the poll also shows what the other players have locked in.
        for (const n of field) {
          if (n === me || audience.includes(n)) continue;
          const v = s.data[`a3:${q}:${n}`] as Letter | undefined;
          if (v) pollResult[v]++;
        }
      }
      mine = {
        playing: !!st,
        status: st?.status ?? 'quizmaster',
        level: st?.level ?? 0,
        banked: st?.banked ?? 0,
        answer: (s.data[`a3:${q}:${me}`] as Letter | undefined) ?? null,
        fifty: state(life.fifty),
        poll: state(life.poll),
        removed,
        pollResult,
        isAudience: audience.includes(me),
        vote: (s.data[`v3:${q}:${me}`] as Letter | undefined) ?? null,
      };
    }
    view.r3 = {
      question: qq.question,
      options: qq.options.map((o, i) => (mine?.removed.includes(LETTERS[i]) ? '' : o)),
      ladder: r3Ladder(s.content.r3.questions.length),
      safe: r3Safe(s.content.r3.questions.length),
      revealed,
      correct: revealed ? qq.answer : null,
      participants: field,
      statuses: statuses.map(({ name, status, level, banked, fellAt }) => ({ name, status, level, banked, fellAt })),
      locked,
      picks: revealed ? locked.map((name) => ({ name, choice: s.data[`a3:${q}:${name}`] as Letter })) : null,
      me: mine,
      audience,
      quizmaster: c.sitOut[3] ?? null,
    };
  }

  const t5 = round === 5 ? r5Turn(s, q) : undefined;
  if (t5) {
    const gs = r5Guesses(s, q);
    const res = revealed ? r5Result(s, q) : null;
    const [left, right] = R5_CARDS[t5.card] ?? ['?', '?'];
    view.r5 = {
      giver: t5.giver,
      left,
      right,
      clue: (s.data[`c5:${q}`] as string | undefined) ?? null,
      target: revealed || me === t5.giver ? t5.target : null,
      locked: Object.keys(gs).filter((n) => n !== t5.giver),
      revealed,
      guesses: res ? res.guesses : null,
      giverPts: res ? res.giverPts : null,
      myGuess: me ? (gs[me] ?? null) : null,
    };
  }

  const t6 = round === 6 ? r6Turn(s, q) : undefined;
  if (t6) {
    const d = R6_DOMAINS[t6.domain] ?? { name: '?', low: '?', high: '?' };
    const res = r6Result(s, q);
    const seesNumber = revealed || (role !== 'tv' && !!me && me !== t6.den);
    view.r6 = {
      den: t6.den,
      domain: d.name,
      low: d.low,
      high: d.high,
      number: seesNumber ? t6.number : null,
      locked: res?.guess !== null && res?.guess !== undefined,
      guess: revealed || me === t6.den ? (res?.guess ?? null) : null,
      revealed,
      pts: revealed ? (res?.pts ?? 0) : null,
    };
  }

  if (round === 4 && s.content.r4.photos[q]) {
    const p = s.content.r4.photos[q];
    const gs = r4Guesses(s, q);
    view.r4 = {
      photoId: role === 'tv' || revealed ? p.id : null,
      cutout: !!p.cutout,
      revealed,
      age: revealed ? p.age : null,
      caption: revealed ? (p.caption ?? null) : null,
      participants: participants(c, 4),
      locked: Object.keys(gs),
      guesses: revealed
        ? Object.entries(gs)
            .map(([name, value]) => ({ name, value, pts: r4Points(Math.abs(value - p.age)) }))
            .sort((a, b) => Math.abs(a.value - p.age) - Math.abs(b.value - p.age))
        : null,
      myGuess: me ? (gs[me] ?? null) : null,
      quizmaster: c.sitOut[4] ?? null,
    };
  }
  return view;
}

export const roleFor = (asked: string | null, id: { name: string | null; isAdmin: boolean }): Role => {
  if (asked === 'tv') return 'tv';
  if (asked === 'host' && id.isAdmin) return 'host';
  if (id.name === GROOM) return 'groom';
  return 'player';
};
