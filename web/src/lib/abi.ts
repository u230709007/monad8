// Subset of TaskPayoutVault ABI used by the app (see contracts/src/TaskPayoutVault.sol).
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
] as const;
