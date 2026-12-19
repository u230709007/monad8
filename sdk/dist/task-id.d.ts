import { type Hash } from "viem";
/**
 * Stable vault id for an integrating platform's own task key.
 * `taskIdFrom("monalyst", "install:submission:1")` matches the reference app.
 * `taskIdFrom("outlier", "job-123")` is the form an external SDK caller should use.
 */
export declare function taskIdFrom(namespace: string, externalId: string): Hash;
//# sourceMappingURL=task-id.d.ts.map