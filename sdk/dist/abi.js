/** TaskPayoutVault ABI used by the SDK and by wallet withdrawals. */
export const vaultAbi = [
    {
        type: "function",
        name: "credit",
        stateMutability: "nonpayable",
        inputs: [
            { name: "worker", type: "address" },
            { name: "amount", type: "uint256" },
            { name: "taskId", type: "bytes32" },
            { name: "payNow", type: "bool" },
        ],
        outputs: [],
    },
    {
        type: "function",
        name: "batchCredit",
        stateMutability: "nonpayable",
        inputs: [
            { name: "workers", type: "address[]" },
            { name: "amounts", type: "uint256[]" },
            { name: "taskIds", type: "bytes32[]" },
            { name: "payNow", type: "bool[]" },
        ],
        outputs: [],
    },
    {
        type: "function",
        name: "withdrawFor",
        stateMutability: "nonpayable",
        inputs: [
            { name: "worker", type: "address" },
            { name: "amount", type: "uint256" },
        ],
        outputs: [],
    },
    {
        type: "function",
        name: "withdraw",
        stateMutability: "nonpayable",
        inputs: [{ name: "amount", type: "uint256" }],
        outputs: [],
    },
    {
        type: "function",
        name: "balanceOf",
        stateMutability: "view",
        inputs: [{ name: "", type: "address" }],
        outputs: [{ name: "", type: "uint256" }],
    },
    {
        type: "function",
        name: "totalEarned",
        stateMutability: "view",
        inputs: [{ name: "", type: "address" }],
        outputs: [{ name: "", type: "uint256" }],
    },
    {
        type: "function",
        name: "taskPaid",
        stateMutability: "view",
        inputs: [{ name: "", type: "bytes32" }],
        outputs: [{ name: "", type: "bool" }],
    },
    { type: "function", name: "availableFunds", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "uint256" }] },
    { type: "function", name: "totalLiabilities", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "uint256" }] },
    { type: "function", name: "paused", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "bool" }] },
    {
        type: "error",
        name: "InsufficientFunding",
        inputs: [
            { name: "available", type: "uint256" },
            { name: "needed", type: "uint256" },
        ],
    },
    {
        type: "error",
        name: "InsufficientBalance",
        inputs: [
            { name: "balance", type: "uint256" },
            { name: "requested", type: "uint256" },
        ],
    },
    { type: "error", name: "TaskAlreadyPaid", inputs: [{ name: "taskId", type: "bytes32" }] },
    {
        type: "error",
        name: "DailyCapExceeded",
        inputs: [
            { name: "remaining", type: "uint256" },
            { name: "requested", type: "uint256" },
        ],
    },
    { type: "error", name: "EnforcedPause", inputs: [] },
    { type: "error", name: "TransferFailed", inputs: [] },
    { type: "error", name: "LengthMismatch", inputs: [] },
    { type: "error", name: "ZeroAddress", inputs: [] },
    { type: "error", name: "ZeroAmount", inputs: [] },
];
//# sourceMappingURL=abi.js.map