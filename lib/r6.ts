import { PARTY } from '@/party.config';
import { GameState, GROOM } from './types';
import { everyoneOf } from './roster';

const W = PARTY.partner;

/** Round VI · The Den. Endless. One person is in the den and sees nothing. Everyone else sees a
 *  shared secret number (1–100) and a domain, and gives a spoken hint in that domain. The den guesses. */

export const R6_DOMAINS: { name: string; low: string; high: string }[] = [
  { name: 'Spiciness', low: 'plain dal', high: 'ghost pepper' },
  { name: 'How famous', low: 'your building watchman', high: 'Shah Rukh Khan' },
  { name: 'Animal size', low: 'ant', high: 'blue whale' },
  { name: 'How expensive', low: 'a samosa', high: 'a yacht' },
  { name: 'How scary', low: 'a puppy', high: 'a horror film at 3am' },
  { name: `How much ${GROOM} would enjoy it`, low: 'he’d walk out', high: 'best day of his life' },
  { name: 'How awkward', low: 'chilling with your best friend', high: 'meeting the in-laws, drunk' },
  { name: 'How healthy', low: 'deep-fried butter', high: 'a kale smoothie' },
  { name: 'How romantic', low: 'splitting the bill at a dhaba', high: 'proposal in Paris' },
  { name: 'How old', low: 'born yesterday', high: 'the pyramids' },
  { name: 'How loud', low: 'a whisper', high: 'a baraat with a dhol' },
  { name: 'How hard to do', low: 'breathing', high: 'climbing Everest' },
  { name: 'How fast', low: 'a snail', high: 'a fighter jet' },
  { name: 'How dangerous', low: 'a pillow', high: 'a volcano' },
  ...(W ? [{ name: `How much ${W} would approve`, low: 'instant breakup', high: 'she’d marry you twice' }] : []),
  { name: 'How embarrassing', low: 'a sneeze', high: 'your mom reading your chats' },
  { name: 'How popular a movie', low: 'nobody saw it', high: 'Sholay' },
  { name: 'How good a wedding gift', low: 'a used toothbrush', high: 'a honeymoon' },
  { name: 'How much you’d pay to skip it', low: 'nothing, I love it', high: 'my whole salary' },
  { name: 'How drunk', low: 'stone sober', high: 'calling your ex' },
  { name: 'How smelly', low: 'fresh flowers', high: 'a gym bag after a month' },
  { name: 'How useful in a zombie apocalypse', low: 'a karaoke machine', high: 'a tank' },
  { name: 'How sweet', low: 'karela', high: 'gulab jamun in sugar syrup' },
  { name: 'How tall', low: 'a cat', high: 'Burj Khalifa' },
  { name: 'How much of a red flag', low: 'drinks water', high: 'still talks to his ex daily' },
  { name: 'How long it lasts', low: 'a blink', high: 'a Bollywood wedding' },
  { name: 'How cool', low: 'socks with sandals', high: 'a leather jacket on a motorbike' },
  { name: 'How hot (temperature)', low: 'Antarctica', high: 'the surface of the sun' },
  { name: `How likely ${GROOM} says yes`, low: 'never', high: 'already said yes' },
  { name: 'How messy', low: 'a hotel room on day one', high: 'a hostel room after exams' },
];

export type R6Turn = { den: string; domain: number; number: number };

export const r6Turn = (s: GameState, q: number) => s.data[`t6:${q}`] as R6Turn | undefined;
export const r6TurnCount = (s: GameState) => Object.keys(s.data).filter((k) => k.startsWith('t6:')).length;

export function r6NewTurn(s: GameState, q: number): R6Turn {
  const everyone = everyoneOf(s.control);
  const pool = everyone.filter((n) => s.players[n] && !s.data[`away:${n}`]);
  const people = pool.length ? pool : everyone;
  const used = new Set(Object.entries(s.data).filter(([k]) => k.startsWith('t6:')).map(([, v]) => (v as R6Turn).domain));
  const fresh = R6_DOMAINS.map((_, i) => i).filter((i) => !used.has(i));
  const deck = fresh.length ? fresh : R6_DOMAINS.map((_, i) => i);
  return { den: people[q % people.length], domain: deck[Math.floor(Math.random() * deck.length)], number: 1 + Math.floor(Math.random() * 100) };
}

/** Den points by how close the guess is. */
export const R6_BANDS = [{ within: 0, pts: 5 }, { within: 3, pts: 4 }, { within: 7, pts: 3 }, { within: 12, pts: 2 }, { within: 20, pts: 1 }];
export const r6Points = (diff: number) => R6_BANDS.find((b) => diff <= b.within)?.pts ?? 0;

export function r6Result(s: GameState, q: number) {
  const t = r6Turn(s, q);
  if (!t) return null;
  const g = s.data[`a6:${q}`];
  const guess = typeof g === 'number' ? g : null;
  const diff = guess === null ? null : Math.abs(guess - t.number);
  return { turn: t, guess, diff, pts: diff === null ? 0 : r6Points(diff) };
}
