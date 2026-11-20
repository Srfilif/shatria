/**
 * samples.js — Small, real PGN examples used by the analysis panel.
 *
 * These are historic/sample games, not user data. The UI labels them clearly
 * as samples so they can never be mistaken for a learner's own game.
 */

export const SAMPLE_PGN = `[Event "Sample: Scholar's mate"]
[Site "Chess AI Lab"]
[Date "2026.01.01"]
[Round "-"]
[White "Sample"]
[Black "Sample"]
[Result "1-0"]

1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0
`;

export const SAMPLE_TACTICAL_PGN = `[Event "Sample: tactical mistakes"]
[Site "Chess AI Lab"]
[Date "2026.01.01"]
[Round "-"]
[White "Sample"]
[Black "Sample"]
[Result "0-1"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# 0-1
`;
