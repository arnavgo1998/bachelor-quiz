// Examples + copy-paste briefs for setters' Claude. Kept separate from zod so the client bundle stays small.
import { PARTY, ROUND3 } from '@/party.config';

const G = PARTY.groom;
const COUPLE = PARTY.partner ? `${G} and his partner ${PARTY.partner}` : `${G} and his partner`;

export const EXAMPLES: Record<1 | 2 | 3, unknown> = {
  1: { prompts: [{ prompt: `${G} walks into a Chinese restaurant. What are his top 6 orders?` }, { prompt: `Top 6 things ${G} says when he's drunk` }] },
  2: {
    questions: [
      { question: `How many countries has ${G} been to?` },
      { question: `How many minutes late was ${G} to his own engagement?`, unit: 'min' },
      { question: `How much did ${G} spend on his most expensive impulse buy?`, prefix: '₹' },
    ],
  },
  3: {
    questions: [
      { question: `Where did ${COUPLE} go on their first date?`, options: ['A café', 'Bowling', 'A friend’s party', 'A rooftop bar'], answer: 'D' },
    ],
  },
};

export const CLAUDE_BRIEF: Record<1 | 2 | 3, string> = {
  1: `Write prompts for "Top 6 Feud", round 1 of a bachelor-party quiz about the groom, ${G}. ${G} secretly ranks his own top 6 answers for each prompt during the game and his friends try to guess them, so each prompt must have lots of plausible answers (e.g. "Top 6 things ${G} orders at a Chinese restaurant"). Write 5 prompts. Reply with ONLY this JSON shape:\n${JSON.stringify(EXAMPLES[1], null, 2)}`,
  2: `Write questions for "Don't Go Over", round 2 of a bachelor-party quiz about the groom, ${G}. Every answer is a NUMBER that only ${G} knows (he types the real answer during the game; friends guess and the closest without going over wins). Make them funny and specific to his life. Write 8 questions. Optional "prefix" (like "₹") and "unit" (like "km"). Reply with ONLY this JSON shape:\n${JSON.stringify(EXAMPLES[2], null, 2)}`,
  3: `Write questions for "${ROUND3}", a KBC-style round in a bachelor-party quiz about ${COUPLE}. Write exactly 10 multiple-choice questions that get harder as they go (Q1 easy, Q10 brutal). Each has exactly 4 options and one correct answer letter. Keep options under 70 characters. Mix up which letter is correct. Reply with ONLY this JSON shape:\n${JSON.stringify(EXAMPLES[3], null, 2)}`,
};
