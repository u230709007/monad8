/** TaskPayoutVault ABI used by the SDK and by wallet withdrawals. */
export declare const vaultAbi: readonly [{
    readonly type: "function";
    readonly name: "credit";
    readonly stateMutability: "nonpayable";
    readonly inputs: readonly [{
        readonly name: "worker";
        readonly type: "address";
    }, {
        readonly name: "amount";
        readonly type: "uint256";
    }, {
        readonly name: "taskId";
        readonly type: "bytes32";
    }, {
        readonly name: "payNow";
        readonly type: "bool";
    }];
    readonly outputs: readonly [];
}, {
    readonly type: "function";
    readonly name: "batchCredit";
    readonly stateMutability: "nonpayable";
    readonly inputs: readonly [{
        readonly name: "workers";
        readonly type: "address[]";
    }, {
        readonly name: "amounts";
        readonly type: "uint256[]";
    }, {
        readonly name: "taskIds";
        readonly type: "bytes32[]";
    }, {
        readonly name: "payNow";
        readonly type: "bool[]";
    }];
    readonly outputs: readonly [];
}, {
    readonly type: "function";
    readonly name: "withdrawFor";
    readonly stateMutability: "nonpayable";
    readonly inputs: readonly [{
        readonly name: "worker";
        readonly type: "address";
    }, {
        readonly name: "amount";
        readonly type: "uint256";
    }];
    readonly outputs: readonly [];
}, {
    readonly type: "function";
    readonly name: "withdraw";
    readonly stateMutability: "nonpayable";
    readonly inputs: readonly [{
        readonly name: "amount";
        readonly type: "uint256";
    }];
    readonly outputs: readonly [];
}, {
    readonly type: "function";
    readonly name: "balanceOf";
    readonly stateMutability: "view";
    readonly inputs: readonly [{
        readonly name: "";
        readonly type: "address";
    }];
    readonly outputs: readonly [{
        readonly name: "";
        readonly type: "uint256";
    }];
}, {
    readonly type: "function";
    readonly name: "totalEarned";
    readonly stateMutability: "view";
    readonly inputs: readonly [{
        readonly name: "";
        readonly type: "address";
    }];
    readonly outputs: readonly [{
        readonly name: "";
        readonly type: "uint256";
    }];
}, {
    readonly type: "function";
    readonly name: "taskPaid";
    readonly stateMutability: "view";
    readonly inputs: readonly [{
        readonly name: "";
        readonly type: "bytes32";
    }];
    readonly outputs: readonly [{
        readonly name: "";
        readonly type: "bool";
    }];
}, {
    readonly type: "function";
    readonly name: "availableFunds";
    readonly stateMutability: "view";
    readonly inputs: readonly [];
    readonly outputs: readonly [{
        readonly name: "";
        readonly type: "uint256";
    }];
}, {
    readonly type: "function";
    readonly name: "totalLiabilities";
    readonly stateMutability: "view";
    readonly inputs: readonly [];
    readonly outputs: readonly [{
        readonly name: "";
        readonly type: "uint256";
    }];
}, {
    readonly type: "function";
    readonly name: "paused";
    readonly stateMutability: "view";
    readonly inputs: readonly [];
    readonly outputs: readonly [{
        readonly name: "";
        readonly type: "bool";
    }];
}, {
    readonly type: "error";
    readonly name: "InsufficientFunding";
    readonly inputs: readonly [{
        readonly name: "available";
        readonly type: "uint256";
    }, {
        readonly name: "needed";
        readonly type: "uint256";
    }];
}, {
    readonly type: "error";
    readonly name: "InsufficientBalance";
    readonly inputs: readonly [{
        readonly name: "balance";
        readonly type: "uint256";
    }, {
        readonly name: "requested";
        readonly type: "uint256";
    }];
}, {
    readonly type: "error";
    readonly name: "TaskAlreadyPaid";
    readonly inputs: readonly [{
        readonly name: "taskId";
        readonly type: "bytes32";
    }];
}, {
    readonly type: "error";
    readonly name: "DailyCapExceeded";
    readonly inputs: readonly [{
        readonly name: "remaining";
        readonly type: "uint256";
    }, {
        readonly name: "requested";
        readonly type: "uint256";
    }];
}, {
    readonly type: "error";
    readonly name: "EnforcedPause";
    readonly inputs: readonly [];
}, {
    readonly type: "error";
    readonly name: "TransferFailed";
    readonly inputs: readonly [];
}, {
    readonly type: "error";
    readonly name: "LengthMismatch";
    readonly inputs: readonly [];
}, {
    readonly type: "error";
    readonly name: "ZeroAddress";
    readonly inputs: readonly [];
}, {
    readonly type: "error";
    readonly name: "ZeroAmount";
    readonly inputs: readonly [];
}];
//# sourceMappingURL=abi.d.ts.map