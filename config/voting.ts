/**
 * The one switch for voting. Off: nobody sees or can use it, /vote goes to the
 * front page, and the server refuses votes, winners and new rounds. The code
 * and the stored rounds stay, so `true` brings everything back.
 *
 * Before turning it on: /api/vote checks the closing time first and stores the
 * vote after asking GitHub, so a vote sent just before the deadline can still
 * arrive after the winner is announced.
 */
export const VOTING_ENABLED: boolean = false;

export const VOTING_OFF_MESSAGE = "Voting is switched off.";
