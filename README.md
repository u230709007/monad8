# Monalyst

AI-training task platform where contributors are paid **by the hour** and every approved task
settles **instantly in MON on Monad**: no weekly payout cycle, no third-party payout service.

- `contracts/`: Foundry project. `TaskPayoutVault` holds the budget, credits approved work
  (idempotent per task), pays straight to the wallet or accrues a balance the contributor can
  withdraw at any time, even without the platform.
- `web/`: Next.js app (UI, API, SQLite, relayer that writes payouts on-chain).

## Accounts: wallet sign-in, one person per account

- Sign-in is **Sign-In With Ethereum (EIP-4361)**: the wallet signs a one-time message (server nonce,
  this domain, 10-minute expiry). No gas, no funds moved. The signed-in wallet is also the payout
  wallet, so pay only ever goes to an address the user proved they control.
- A wallet alone doesn't prove a unique human, so paid work requires an **identity check** once.
  The provider's person id is stored as an HMAC (`IDENTITY_SECRET`) under a UNIQUE constraint: the
  same person signing in with another wallet gets an account that can never be verified.
- Provider: **Didit** (`web/src/lib/didit.ts`): hosted ID document + selfie check. The result is
  fetched server-side (the redirect's status is ignored), and only sessions the account started
  count. Set `DIDIT_API_KEY` and `DIDIT_WORKFLOW_ID`; without them a demo verifier is used locally.

## How pay works

1. A contributor opens a task; the server starts a clock (`task_sessions`).
2. On submit, billable time = `min(time spent, project cap)`, pay = `hourly rate × billable time`.
3. Auto-review projects (gold questions + checks) approve at once; manual projects wait for a reviewer.
4. On approval the relayer calls `credit(worker, amount, taskId, payNow)` on the vault:
   - **Instantly, every task**: `payNow = true`, MON goes to the wallet in the same transaction.
   - **At a threshold**: credited to the vault, whole balance sent once it reaches the threshold.
   - **Manual**: credited to the vault; withdraw any amount from Earnings (relayer pays gas) or sign
     `withdraw` yourself against the contract.

## Run locally

```bash
# 1. local chain
anvil

# 2. deploy the MON vault (anvil's public test keys: local use only)
cd contracts
PRIVATE_KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80 \
RELAYER=0x70997970C51812dc3A010C7d01b50e0d17dc79C8 \
forge script script/Deploy.s.sol --rpc-url local --broadcast
cat deployments/31337.json

# 3. web app
cd ../web
cp .env.example .env.local   # fill VAULT_ADDRESS, RELAYER_PRIVATE_KEY (anvil account #1)
npm install
npm run dev                  # http://localhost:3000
```

Tests: `cd contracts && forge test`.

## Monad testnet

Deploy with `--rpc-url monad_testnet` and a funded deployer key. The vault holds native MON.
Set `CHAIN_ID=10143`, `RPC_URL=https://testnet-rpc.monad.xyz` and
`NEXT_PUBLIC_EXPLORER_URL=https://testnet.monadexplorer.com` in `web/.env.local`.

## Deploy on Vercel

1. In the Vercel project, set **Root Directory** to `web`.
2. Create a [Turso](https://turso.tech) database (SQLite-compatible, works with serverless).
   The free plan is enough for this app: $0, no credit card, 5 GB storage. Keep production data
   on Turso: Vercel `/tmp` SQLite is per-instance and wiped on cold start, which breaks login
   nonces and sessions.
3. Add environment variables (Production + Preview):

   | Variable | Purpose |
   | --- | --- |
   | `TURSO_DATABASE_URL` | Turso DB URL (`libsql://…`) |
   | `TURSO_AUTH_TOKEN` | Turso auth token |
   | `IDENTITY_SECRET` | Random secret for person hashing (required in production) |
   | `CHAIN_ID`, `RPC_URL`, `VAULT_ADDRESS`, `RELAYER_PRIVATE_KEY` | Monad payout relayer |
   | `DIDIT_API_KEY`, `DIDIT_WORKFLOW_ID` | Identity verification (optional at first) |
   | `REVIEWER_ADDRESSES` | Comma-separated reviewer wallets |
   | `NEXT_PUBLIC_EXPLORER_URL` | Block explorer links (optional) |

4. Redeploy. The first request seeds demo projects into the empty Turso database.

Local development still uses the file at `web/data/monalyst.db` when Turso vars are unset.

## Not production-ready yet

- Didit runs on a sandbox key; switch to a live key and add the webhook for decisions made after the user leaves (e.g. manual review). Reviewer checkbox works outside production only.
- Relayer key lives in `.env.local`; use a KMS/secret manager and a multisig vault admin.
- Turso replaces local SQLite on Vercel; a dedicated job queue is still needed for heavy relayer load across many instances.
- KYC/AML, tax reporting and contract audit are required before real money.
