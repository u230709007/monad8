import { defineChain } from "viem";
/** Monad, Monad testnet, or a local Anvil chain used by the reference app. */
export function monadChain(chainId, rpcUrl) {
    return defineChain({
        id: chainId,
        name: chainId === 10143 ? "Monad Testnet" : chainId === 143 ? "Monad" : "Local",
        nativeCurrency: { name: "MON", symbol: "MON", decimals: 18 },
        rpcUrls: { default: { http: [rpcUrl] } },
    });
}
//# sourceMappingURL=chain.js.map