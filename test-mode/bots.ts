import { isRevealed, participants, r1GroomList, r1Guess, r1Turn, r2Answer, r3FiftyRemoves, r3Status } from '@/lib/logic';
import { GameState, GROOM, Letter, LETTERS, R3Lifelines } from '@/lib/types';
import { friendsOf } from '@/lib/roster';

/**
 * Rehearsal bots. Given the game state, decide what the bots would do right now.
 * Each call returns a few candidate moves; the caller plays at most two per tick,
 * so bots trickle in at a human-ish pace and every TV animation gets exercised.
 */
export type BotMove = { name: string; type: string; payload: Record<string, unknown> } | { name: string; type: 'join' };

const WRONG = ['Pineapple pizza', 'Sushi', 'Taxes', 'Mewtwo', 'The moon', 'Cold coffee', 'Parking tickets', 'Monopoly', 'Dobby', 'Messi', 'Goa', 'Maggi', 'Uno', 'Hermione', 'Jett'];
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
const chance = (p: number) => Math.random() < p;

export function decideBots(s: GameState): BotMove[] {
  const c = s.control;
  if (!c.testMode) return [];
  const bots = new Set(c.bots ?? []);
  const isBot = (n: string) => bots.has(n);
  const moves: BotMove[] = [];

  for (const n of bots) if (!s.players[n]) moves.push({ name: n, type: 'join' });
  if (c.stage !== 'question' || isRevealed(c, c.round, c.q)) return moves;
  const q = c.q;

  if (c.round === 1) {
    const prompt = s.content.r1.prompts[q];
    const list = r1GroomList(s, q);
    if (!list && isBot(GROOM) && chance(0.5)) {
      const answers = prompt?.answers?.length === 6 ? prompt.answers : ['Bot pick one', 'Bot pick two', 'Bot pick three', 'Bot pick four', 'Bot pick five', 'Bot pick six'];
      moves.push({ name: GROOM, type: 'g1Lock', payload: { answers } });
    }
    if (list) {
      const t = r1Turn(s, q);
      if (t.turn && isBot(t.turn) && chance(0.45)) {
        const taken = new Set(friendsOf(c).map((p) => r1Guess(s, q, p)).filter((g) => g?.judged && g.match > 0).map((g) => g!.match));
        const open = list.map((x, i) => ({ x, rank: i + 1 })).filter((o) => !taken.has(o.rank));
        const guess = open.length && chance(0.55) ? pick(open).x.toLowerCase() : pick(WRONG);
        moves.push({ name: t.turn, type: 'r1Guess', payload: { guess } });
      }
      if (t.pending && isBot(GROOM) && chance(0.6)) {
        const g = t.pending.guess.trim().toLowerCase();
        const taken = new Set(friendsOf(c).map((p) => r1Guess(s, q, p)).filter((x) => x?.judged && x.match > 0).map((x) => x!.match));
        const hit = list.findIndex((x, i) => !taken.has(i + 1) && (x.toLowerCase() === g || x.toLowerCase().includes(g) || g.includes(x.toLowerCase())));
        moves.push({ name: GROOM, type: 'g1Judge', payload: { name: t.pending.name, match: hit >= 0 ? hit + 1 : 0 } });
      }
    }
  }

  if (c.round === 2) {
    const qq = s.content.r2.questions[q];
    let answer = r2Answer(s, q);
    if (answer === null && isBot(GROOM) && chance(0.5)) {
      answer = qq?.answer ?? (qq?.decimal ? Math.round((5 + Math.random() * 5) * 100) / 100 : Math.round(5 + Math.random() * 95));
      moves.push({ name: GROOM, type: 'g2Lock', payload: { value: answer } });
    }
    const base = answer ?? 50;
    for (const n of friendsOf(c)) {
      if (!isBot(n) || s.data[`a2:${q}:${n}`] !== undefined || !chance(0.3)) continue;
      const raw = Math.max(0, base * (0.45 + Math.random() * 0.8)); // roughly a third go bust
      const capped = Math.min(raw, qq?.max ?? Infinity);
      const value = qq?.decimal ? Math.round(capped * 100) / 100 : Math.round(capped);
      moves.push({ name: n, type: 'r2Guess', payload: { value } });
    }
  }

  if (c.round === 3) {
    const qq = s.content.r3.questions[q];
    if (qq) {
      for (const n of participants(c, 3)) {
        if (!isBot(n) || !chance(0.3)) continue;
        const st = r3Status(s, n);
        if (st.status === 'climbing') {
          if (s.data[`a3:${q}:${n}`]) continue;
          const life = (s.data[`l3:${n}`] as R3Lifelines | undefined) ?? {};
          if (life.fifty === undefined && st.level >= 2 && chance(0.2)) { moves.push({ name: n, type: 'r3Fifty', payload: {} }); continue; }
          if (st.level >= 4 && chance(0.12)) { moves.push({ name: n, type: 'r3Walk', payload: {} }); continue; }
          const removed = life.fifty === q ? r3FiftyRemoves(qq.answer, n, q) : [];
          const options = LETTERS.filter((l) => !removed.includes(l));
          const right = chance(Math.max(0.35, 0.92 - st.level * 0.07));
          const choice: Letter = right ? qq.answer : pick(options.filter((l) => l !== qq.answer)) ?? qq.answer;
          moves.push({ name: n, type: 'r3Answer', payload: { choice } });
        } else if ((st.status === 'out' || st.status === 'walked') && !s.data[`v3:${q}:${n}`]) {
          moves.push({ name: n, type: 'r3Vote', payload: { choice: chance(0.6) ? qq.answer : pick(LETTERS) } });
        }
      }
    }
  }

  if (c.round === 4) {
    const photo = s.content.r4.photos[q];
    if (photo)
      for (const n of participants(c, 4)) {
        if (!isBot(n) || s.data[`a4:${q}:${n}`] !== undefined || !chance(0.3)) continue;
        moves.push({ name: n, type: 'r4Guess', payload: { value: Math.max(1980, Math.min(2030, photo.age + Math.round(Math.random() * 8 - 4))) } });
      }
  }
  return moves.sort(() => Math.random() - 0.5);
}

/** A little robot face per bot, as an SVG, so the TV makes it obvious this is a test run. */
export function robotFace(name: string, colour: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
<rect width="120" height="120" fill="${colour}"/>
<line x1="60" y1="14" x2="60" y2="30" stroke="#0B1830" stroke-width="5" stroke-linecap="round"/>
<circle cx="60" cy="12" r="7" fill="#FFB627" stroke="#0B1830" stroke-width="4"/>
<rect x="24" y="30" width="72" height="62" rx="16" fill="#FFF3DC" stroke="#0B1830" stroke-width="5"/>
<circle cx="45" cy="56" r="9" fill="#0B1830"/><circle cx="75" cy="56" r="9" fill="#0B1830"/>
<circle cx="48" cy="53" r="3" fill="#fff"/><circle cx="78" cy="53" r="3" fill="#fff"/>
<rect x="42" y="74" width="36" height="8" rx="4" fill="#0B1830"/>
<text x="60" y="113" font-family="monospace" font-size="15" font-weight="700" fill="#0B1830" text-anchor="middle">${name.slice(0, 1)}-BOT</text>
</svg>`;
  return 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
}
