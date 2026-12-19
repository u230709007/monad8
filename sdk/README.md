# @monalyst/sdk

Payout SDK for `TaskPayoutVault` on Monad. A platform such as Outlier can keep its own UI and review flow, then credit approved work through this package.

The Monalyst web app is a reference client of the same SDK.

## Install

From this repository:

```bash
cd sdk
npm install
```

`npm install` builds `dist/`. In another Node backend:

```bash
npm install /path/to/monad8/sdk
```

## Credit approved work

Amounts are native MON in wei. The integrating platform owns the task id.

```ts
import { MonalystVault, taskIdFrom } from "@monalyst/sdk";

const vault = new MonalystVault({
  rpcUrl: process.env.RPC_URL!,
  chainId: Number(process.env.CHAIN_ID),
  vaultAddress: process.env.VAULT_ADDRESS as `0x${string}`,
  relayerPrivateKey: process.env.RELAYER_PRIVATE_KEY as `0x${string}`,
});

const taskId = taskIdFrom("outlier", "job-123");

await vault.credit({
  worker: "0xWorkerAddress",
  amountWei: 1_000_000_000_000_000_000n, // 1 MON
  taskId,
  payNow: true, // false accrues a vault balance the worker can withdraw
});
```

`batchCredit` pays many approved tasks in one transaction. `withdrawFor` sends a worker's vault balance to that same worker. `balanceOf`, `taskPaid` and `stats` are read-only and do not need the relayer key.

The vault rejects a second payment for the same `taskId`. A worker can also call `withdraw` on the contract without the platform. The ABI for that wallet flow is exported from `@monalyst/sdk/abi`.

## Deploy the vault

Use `contracts/` in this repository. The SDK talks to an already deployed vault; it does not replace the Foundry project.
