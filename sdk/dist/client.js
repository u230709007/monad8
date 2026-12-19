import { createPublicClient, createWalletClient, http, } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { vaultAbi } from "./abi.js";
import { monadChain } from "./chain.js";
/**
 * Relayer client for TaskPayoutVault. Amounts are native MON in wei.
 * Writes from one instance are sent one at a time so nonces stay ordered.
 */
export class MonalystVault {
    chainId;
    vaultAddress;
    publicClient;
    rpcUrl;
    relayerPrivateKey;
    queue = Promise.resolve();
    constructor(config) {
        this.rpcUrl = config.rpcUrl;
        this.chainId = config.chainId;
        this.vaultAddress = config.vaultAddress;
        this.relayerPrivateKey = config.relayerPrivateKey;
        const chain = monadChain(config.chainId, config.rpcUrl);
        this.publicClient = createPublicClient({ chain, transport: http(config.rpcUrl) });
    }
    /** Pay a worker for an approved task. The vault refuses a taskId it has already paid. */
    credit(input) {
        return this.send("credit", [input.worker, input.amountWei, input.taskId, input.payNow]);
    }
    /** Credit many approved tasks in one transaction. */
    batchCredit(inputs) {
        if (inputs.length === 0)
            throw new Error("batchCredit needs at least one task");
        return this.send("batchCredit", [
            inputs.map((item) => item.worker),
            inputs.map((item) => item.amountWei),
            inputs.map((item) => item.taskId),
            inputs.map((item) => item.payNow),
        ]);
    }
    /** Relayer withdraws on a worker's behalf. Funds go only to the worker's address. */
    withdrawFor(worker, amountWei) {
        return this.send("withdrawFor", [worker, amountWei]);
    }
    balanceOf(worker) {
        return this.publicClient.readContract({
            address: this.vaultAddress,
            abi: vaultAbi,
            functionName: "balanceOf",
            args: [worker],
        });
    }
    totalEarned(worker) {
        return this.publicClient.readContract({
            address: this.vaultAddress,
            abi: vaultAbi,
            functionName: "totalEarned",
            args: [worker],
        });
    }
    taskPaid(taskId) {
        return this.publicClient.readContract({
            address: this.vaultAddress,
            abi: vaultAbi,
            functionName: "taskPaid",
            args: [taskId],
        });
    }
    async stats() {
        const [available, liabilities, paused] = await Promise.all([
            this.publicClient.readContract({ address: this.vaultAddress, abi: vaultAbi, functionName: "availableFunds" }),
            this.publicClient.readContract({ address: this.vaultAddress, abi: vaultAbi, functionName: "totalLiabilities" }),
            this.publicClient.readContract({ address: this.vaultAddress, abi: vaultAbi, functionName: "paused" }),
        ]);
        return { available, liabilities, paused };
    }
    send(functionName, args) {
        const run = this.queue.then(() => this.write(functionName, args), () => this.write(functionName, args));
        this.queue = run.catch(() => undefined);
        return run;
    }
    async write(functionName, args) {
        const key = this.relayerPrivateKey;
        if (!key)
            throw new Error("RELAYER_PRIVATE_KEY is not set");
        const chain = monadChain(this.chainId, this.rpcUrl);
        const account = privateKeyToAccount(key);
        const wallet = createWalletClient({ account, chain, transport: http(this.rpcUrl) });
        const { request } = await this.publicClient.simulateContract({
            address: this.vaultAddress,
            abi: vaultAbi,
            functionName,
            // viem's ABI union is wider than one write helper needs.
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            args: args,
            account,
        });
        const hash = await wallet.writeContract(request);
        const receipt = await this.publicClient.waitForTransactionReceipt({ hash, timeout: 60_000 });
        if (receipt.status !== "success")
            throw new Error(`Transaction reverted: ${hash}`);
        return hash;
    }
}
//# sourceMappingURL=client.js.map