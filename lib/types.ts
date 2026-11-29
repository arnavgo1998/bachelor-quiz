import { PARTY } from '@/party.config';

/** The starting friend list. At runtime use friendsOf(control) from lib/roster: the host can edit it in Backstage. */
export const DEFAULT_FRIENDS: string[] = PARTY.friends;
export const GROOM = PARTY.groom;
/** Default quizmasters (they set these rounds, so they sit out). Editable on the host screen. */
export const DEFAULT_SIT_OUT: Partial<Record<RoundNo, string>> = {
  ...(PARTY.setters[3] ? { 3: PARTY.setters[3] } : {}),
  ...(PARTY.setters[4] ? { 4: PARTY.setters[4] } : {}),
};

export const LADDER = [1, 2, 3, 5, 8, 10, 15, 20, 30, 50];
export const SAFE_LEVELS = [5, 8]; // after answering Q5 / Q8 correctly
export const COLOURS = ['#FF5E3A', '#2456B5', '#19A974', '#8E3FB8', '#D9480F', '#B5179E', '#FFB627'];

export type RoundNo = 1 | 2 | 3 | 4 | 5 | 6;
export type DrinkLevel = 'off' | 'sips' | 'shots';
export type Letter = 'A' | 'B' | 'C' | 'D';
export const LETTERS: Letter[] = ['A', 'B', 'C', 'D'];

/** `answers` (optional) pre-fills the groom’s phone; he still confirms live. `spare` prompts are kept in reserve. */
export type R1Content = { prompts: { prompt: string; answers?: string[]; spare?: boolean }[] };
export type R2Content = { questions: { question: string; prefix?: string; unit?: string; answer?: number; spare?: boolean; decimal?: boolean; max?: number }[] };
export type R3Content = { questions: { question: string; options: string[]; answer: Letter }[] };
export type R4Content = { photos: { id: string; /** the year the photo was taken */ age: number; caption?: string; cutout?: boolean }[] };
export type Content = { r1: R1Content; r2: R2Content; r3: R3Content; r4: R4Content };

export type Stage = 'lobby' | 'intro' | 'question' | 'reveal' | 'scores' | 'final';

export type Control = {
  stage: Stage;
  round: RoundNo;
  q: number;
  drink: DrinkLevel;
  sitOut: Partial<Record<RoundNo, string | null>>;
  /** The friends playing, as edited in Backstage. null = the list in party.config.ts. */
  roster?: string[] | null;
  partnerCall: 'unused' | 'calling' | 'used';
  partnerCallQ: number | null;
  /** "r{round}:{q}" keys that have been revealed, with the drink level at reveal time */
  revealed: Record<string, DrinkLevel>;
  /** R4 clue level: 0 = most blurred */
  clue: number;
  overlay: 'scores' | null;
  /** TV sound volume 0..1 (0 = muted) */
  volume: number;
  /** auto reveal + auto next (default on) */
  auto?: boolean;
  /** when the reveal on screen moves on by itself (ms epoch). null = hold */
  autoNextAt?: number | null;
  /** Auto pilot's Feud bonus deadline for prompt q (30 s after it starts). */
  bonusEnds?: { q: number; at: number } | null;
  testMode?: boolean; // TEST-MODE (rehearsal: listed people are played by bots)
  bots?: string[]; // TEST-MODE
};

export const INITIAL_CONTROL: Control = {
  stage: 'lobby',
  round: 1,
  q: 0,
  drink: 'off',
  sitOut: { ...DEFAULT_SIT_OUT },
  partnerCall: 'unused',
  partnerCallQ: null,
  revealed: {},
  clue: 0,
  overlay: null,
  volume: 0.8,
  testMode: false, // TEST-MODE
  bots: [], // TEST-MODE
};

export type R1Guess = { guess: string; at: number; judged: boolean; match: number; skipped?: boolean; drink?: DrinkLevel; funny?: boolean };
/** A fastest-finger guess in the Feud bonus. Stored at `bg1:<q>:<id>`. Anyone can send one at a time. */
export type R1BonusGuess = { name: string; guess: string; at: number; judged: boolean; match: number; funny?: boolean };
export type R3Lifelines = { fifty?: number; poll?: number };

/** Everything mutable in one bag, keyed like "a2:3:<name>". Parsed from the Redis hash. */
export type Data = Record<string, unknown>;

export type Player = {
  name: string;
  colour: string;
  joinedAt: number;
  photo?: string;
  bot?: boolean; // TEST-MODE
};

export type GameState = {
  control: Control;
  /** What's actually played: spares filtered out */
  content: Content;
  /** Everything, spares included, for Backstage */
  contentFull: Content;
  /** Which rounds come from the repo file rather than Backstage edits */
  fromRepo: boolean[];
  players: Record<string, Player>;
  data: Data;
  version: number;
};

export type DrinkEvent = {
  key: string; // unique per moment, used by phones to acknowledge
  name: string;
  amount: number;
  give?: boolean; // hands drinks out instead
  reason: string;
};

export type Role = 'tv' | 'host' | 'player' | 'groom';

/** The people with Backstage access, and what each owns. Built from party.config.ts. */
export type CrewRole = 'host' | 'r3' | 'r4' | 'groom';
export const CREW: Record<string, CrewRole> = {
  [PARTY.host]: 'host',
  ...(PARTY.setters[3] ? { [PARTY.setters[3]]: 'r3' as const } : {}),
  ...(PARTY.setters[4] ? { [PARTY.setters[4]]: 'r4' as const } : {}),
  [PARTY.groom]: 'groom',
};
export type CrewName = string;
