# Monalyst demo guide

## Pitch

Monalyst lets AI data contributors earn hourly MON for approved tasks. Eligible
instant payouts settle through a Monad vault. Manual review and threshold payouts
follow their selected policies.

## Before presenting

1. Confirm the event's eligibility rules and disclose any work completed before it.
   Preserve genuine commit history and development records.
2. Run `node web/scripts/check-deployment.mjs` from the repository root. Set
   `MONAD_RPC_URL` to a working Monad testnet RPC if the public endpoint rate-limits
   requests. The script checks the chain ID and deployed bytecode without sending funds.
3. Prepare a funded testnet vault, relayer, and verified demo contributor using the
   site's configured environment. Use testnet funds only.
4. Run `npm test`, `npm run lint`, and `npm run typecheck` from `web`.
5. Record a successful payout and save its transaction hash and explorer link.
   Confirm the transaction and wallet balance before presenting.

## Two-minute demo

1. Explain the contributor's problem and show the task queue.
2. Open a task, start the timesheet, and submit a specific answer.
3. Show the review result. If the submission needs review, approve it through the
   reviewer interface.
4. Open Earnings and show the confirmed transaction on Monad testnet.
5. Explain why settlement and direct vault withdrawals use the chain. Report
   measured confirmation time and gas cost only if recorded for this transaction.

## Quality checks

Comparison and rating explanations are checked for basic task relevance.
Unclear explanations enter manual review. Gold answers and minimum time checks
also apply in automatic projects. These checks are heuristics and do not establish
factual correctness. Classification tasks can auto-approve without an explanation.

The result and review screens show a score out of 100, with points for detail,
specificity, task relevance and a valid decision. Scores below 65 or explanations
without a matching task word go to manual review. Examples are available for the
seeded comparison and translation tasks after submission.

## Local integration test

With Foundry installed and web dependencies present, run `forge build` from
`contracts`, then `npm run test:integration` from `web`. The test starts an
isolated Anvil chain and temporary app/database. It checks automatic approval,
manual reviewer approval, transaction receipts and the worker's balance increase.
It uses public local development accounts and sends no testnet transactions.

## Presentation backup

Keep a recording of the successful flow in case the network or wallet is slow.
Show the actual testnet transaction link in the submission. Invite attendees to
try a task when event rules and available demo funds allow it.
