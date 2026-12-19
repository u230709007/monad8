import { keccak256, toHex } from "viem";
/**
 * Stable vault id for an integrating platform's own task key.
 * `taskIdFrom("monalyst", "install:submission:1")` matches the reference app.
 * `taskIdFrom("outlier", "job-123")` is the form an external SDK caller should use.
 */
export function taskIdFrom(namespace, externalId) {
    const ns = namespace.trim();
    const id = externalId.trim();
    if (!ns)
        throw new Error("Task id namespace is required");
    if (!id)
        throw new Error("Task id is required");
    return keccak256(toHex(`${ns}:${id}`));
}
//# sourceMappingURL=task-id.js.map