import { type Address, type Hash, type PublicClient } from "viem";
export type CreditInput = {
    worker: Address;
    amountWei: bigint;
    taskId: Hash;
    payNow: boolean;
};
export type VaultStats = {
    available: bigint;
    liabilities: bigint;
    paused: boolean;
};
export type MonalystVaultConfig = {
    rpcUrl: string;
    chainId: number;
    vaultAddress: Address;
    /** Required for credit, batchCredit and withdrawFor. Reads work without it. */
    relayerPrivateKey?: `0x${string}`;
};
/**
 * Relayer client for TaskPayoutVault. Amounts are native MON in wei.
 * Writes from one instance are sent one at a time so nonces stay ordered.
 */
export declare class MonalystVault {
    readonly chainId: number;
    readonly vaultAddress: Address;
    readonly publicClient: PublicClient;
    private readonly rpcUrl;
    private readonly relayerPrivateKey?;
    private queue;
    constructor(config: MonalystVaultConfig);
    /** Pay a worker for an approved task. The vault refuses a taskId it has already paid. */
    credit(input: CreditInput): Promise<Hash>;
    /** Credit many approved tasks in one transaction. */
    batchCredit(inputs: CreditInput[]): Promise<Hash>;
    /** Relayer withdraws on a worker's behalf. Funds go only to the worker's address. */
    withdrawFor(worker: Address, amountWei: bigint): Promise<Hash>;
    balanceOf(worker: Address): Promise<bigint>;
    totalEarned(worker: Address): Promise<bigint>;
    taskPaid(taskId: Hash): Promise<boolean>;
    stats(): Promise<VaultStats>;
    private send;
    private write;
}
//# sourceMappingURL=client.d.ts.map