export type Consensus = {
  votes: number;
  state: "waiting" | "A" | "B" | "tie";
  counts: { A: number; B: number } | null;
  agreement: number | null;
};

export const MIN_CONSENSUS_VOTES = 3;

/** Each approved contributor submission counts once. Hide results until enough votes exist. */
export function summarizeConsensus(choices: unknown[]): Consensus {
  const A = choices.filter((choice) => choice === "A").length;
  const B = choices.filter((choice) => choice === "B").length;
  const votes = A + B;
  if (votes < MIN_CONSENSUS_VOTES) return { votes, state: "waiting", counts: null, agreement: null };
  return {
    votes,
    state: A === B ? "tie" : A > B ? "A" : "B",
    counts: { A, B },
    agreement: Math.round((Math.max(A, B) / votes) * 100),
  };
}
