# Monalyst

Monalyst is a task platform for reviewing AI outputs. Contributors sign in with a wallet, complete evaluation work, and earn **MON on Monad** for approved tasks.

Pay is hourly. The server measures time on each task, caps billable minutes per project, and settles approved work on-chain. There is no weekly payout cycle.

## How it works

1. **Sign in with MetaMask.** The wallet signs a one-time message. No gas is spent, and no funds move. The same wallet is the payout address.
2. **Connect ORCID** when identity checks are on. One ORCID iD maps to one account. GitHub is optional and does not replace ORCID.
3. **Open a project and start the timesheet timer.** Only one project timer can run at a time.
4. **Complete the task and submit.** The server records time spent and the answer.
5. **Review.** Auto-review projects approve work that passes checks. Other work waits for a reviewer.
6. **Get paid in MON.** Approved work is credited on the payout vault. Instant mode sends MON to the wallet in the same transaction.

## Tasks

Seeded projects use stored prompts and answers. The app does not generate live model responses.

| Project | What the contributor does | Review |
| --- | --- | --- |
| Response Comparison | Compare two answers on accuracy, completeness and clarity. Pick A or B and explain why. | Automatic |
| Sentiment Labeling | Label a short review as positive, negative or neutral. | Automatic |
| Translation Quality Rating | Rate an English-to-Turkish translation from 1 to 5 and explain the errors. | Expert review |

After a comparison or rating, the result screen shows a quality score out of 100. The score covers detail, specificity, task relevance and a valid decision. It is a text check, not a factual grade. Weak or unclear explanations go to a reviewer.

On **Evaluations**, a contributor can see their comparisons. After at least three approved answers on the same task, the page also shows the group preference, including ties.

## Pay and payouts

Billable time is `min(time spent, project cap)`. Pay is `hourly rate × billable time`.

Each contributor chooses a payout mode on **Earnings**:

- **Instant** — each approved task pays straight to the wallet.
- **Threshold** — pay accrues in the vault, then the full balance is sent once it reaches the chosen amount.
- **Manual** — pay accrues in the vault. The contributor can withdraw from Earnings, or call `withdraw` on the contract.

Reviewers use the **Review** screen to approve or reject pending work. Approval pays the contributor at the same time.

## Repository

- `web/` — Next.js app, API, database and payout relayer
- `contracts/` — Foundry project and `TaskPayoutVault`
- `docs/SETUP.md` — environment variables, local chain, Monad testnet and Vercel
- `DEMO.md` — short presentation steps

## Run locally

Install Node.js, Foundry and MetaMask. Then follow [docs/SETUP.md](docs/SETUP.md) for Anvil, vault deploy and `.env.local`.

From `web/`:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Tests

From `web/`:

```bash
npm test
npm run lint
npm run typecheck
```

From `contracts/`:

```bash
forge test
```

For the local payout flow, run `forge build` in `contracts/`, then `npm run test:integration` in `web/`. That test starts Anvil and a temporary database. It does not send testnet transactions.
