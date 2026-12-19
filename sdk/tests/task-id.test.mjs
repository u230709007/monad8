import assert from "node:assert/strict";
import test from "node:test";
import { keccak256, toHex } from "viem";
import { taskIdFrom } from "../dist/index.js";

test("taskIdFrom matches the reference app hash", () => {
  const expected = keccak256(toHex("monalyst:install-1:submission:42"));
  assert.equal(taskIdFrom("monalyst", "install-1:submission:42"), expected);
});

test("taskIdFrom namespaces keep two platforms from colliding", () => {
  assert.notEqual(taskIdFrom("monalyst", "job-1"), taskIdFrom("outlier", "job-1"));
});

test("taskIdFrom rejects an empty namespace or id", () => {
  assert.throws(() => taskIdFrom(" ", "job-1"), /namespace/);
  assert.throws(() => taskIdFrom("outlier", ""), /Task id/);
});
