# Monalyst

## Purpose

The purpose of Monalyst is payout infrastructure that a platform such as Outlier can take and use in its SDK.

An integrating platform keeps its own contributor UI, task routing, and review pipeline. From `@monalyst/sdk` it can credit approved work in MON on Monad, choose instant or accrued payout, and let a worker withdraw from the vault. Wallet sign-in, unique-person checks, and hourly timesheet math stay in the reference app.

This repository ships three layers: the `TaskPayoutVault` contract, the TypeScript SDK, and a reference web app that runs the full contributor flow on top of that SDK.

## Reference app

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

## SDK

`sdk/` is `@monalyst/sdk`. An external backend imports `MonalystVault` and `taskIdFrom`, then credits its own task ids. See [sdk/README.md](sdk/README.md).

```ts
import { MonalystVault, taskIdFrom } from "@monalyst/sdk";

const vault = new MonalystVault({
  rpcUrl: process.env.RPC_URL!,
  chainId: Number(process.env.CHAIN_ID),
  vaultAddress: process.env.VAULT_ADDRESS as `0x${string}`,
  relayerPrivateKey: process.env.RELAYER_PRIVATE_KEY as `0x${string}`,
});

await vault.credit({
  worker: "0xWorkerAddress",
  amountWei: 1_000_000_000_000_000_000n,
  taskId: taskIdFrom("outlier", "job-123"),
  payNow: true,
});
```

The vault accepts a caller-supplied `taskId`, refuses a second payment for the same id, and lets a worker withdraw without the platform. The reference app hashes its submission ids with `taskIdFrom("monalyst", ...)`.

## Repository

- `sdk/` — TypeScript payout SDK (`@monalyst/sdk`)
- `web/` — Next.js reference app, API, database and payout relayer
- `contracts/` — Foundry project and `TaskPayoutVault`
- `docs/SETUP.md` — environment variables, local chain, Monad testnet and Vercel
- `DEMO.md` — short presentation steps

## Run locally

Install Node.js, Foundry and MetaMask. Then follow [docs/SETUP.md](docs/SETUP.md) for Anvil, vault deploy and `.env.local`.

From `sdk/`:

```bash
npm install
```

From `web/`:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Tests

From `sdk/`:

```bash
npm test
```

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
