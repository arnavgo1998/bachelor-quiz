/**
 * ─────────────────────────────────────────────────────────────
 *  Everything specific to ONE bachelor party lives in this file.
 *  To run it for your party: edit this file and content/rounds.json,
 *  set two secrets in Vercel, and deploy. Nothing else needs to change.
 * ─────────────────────────────────────────────────────────────
 */
export const PARTY = {
  /** The groom. He's the answer key in rounds I & II and plays rounds III & IV. */
  groom: 'Dev',
  /** His partner's name, used for the "Call ___" lifeline and the couple trivia round. Leave '' for "Call a Friend". */
  partner: 'Priya',
  /** Everyone else, competing for "Who Knows Dev Best". Exactly as they'll appear on screen. */
  friends: ['Arjun', 'Kabir', 'Rohan', 'Vikram', 'Neil', 'Sameer'],
  /** Runs the show and owns rounds I & II. Must be one of `friends`. */
  host: 'Arjun',
  /**
   * Who writes rounds III (couple trivia) and IV (baby photos). They sit out that round and get the average.
   * null = nobody assigned: the host can edit that round, and everyone plays it.
   */
  setters: { 3: null as string | null, 4: null as string | null },
  /** Rename the KBC-style round (III) to an inside joke if you like. */
  round3Name: 'Kaun Banega Pati',
  /** Keeps this party's data separate if several parties ever share one database. */
  storagePrefix: 'party:',
};

export const TITLE = `${PARTY.groom}'s Last Quiz`;
/** "Call Priya" / "Call a Friend" */
export const CALL_WHO = PARTY.partner || 'a Friend';
export const ROUND3 = PARTY.round3Name;
