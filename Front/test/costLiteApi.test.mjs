import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { transformWithEsbuild } from "vite";

const source = await readFile(new URL("../src/costLiteApi.ts", import.meta.url), "utf8");
const compiled = await transformWithEsbuild(source, "costLiteApi.ts", { loader: "ts" });
const { createCostLiteApi } = await import(`data:text/javascript;base64,${Buffer.from(compiled.code).toString("base64")}`);

test("batch read and save carry the same concurrency fingerprint through the host transport", async () => {
  const requests = [];
  const api = createCostLiteApi(async (request) => {
    requests.push(request);
    return { code: 200, data: { sceneId: 1, feeId: 2, rules: [], fingerprint: "revision-1" } };
  }, { basePath: "/business/cost" });
  const loaded = await api.getRulesBatch(1, 2);
  await api.saveRulesBatch({ sceneId: 1, feeId: 2, rules: [], deleteRuleIds: [4], expectedFingerprint: loaded.fingerprint });
  assert.equal(requests[0].url, "/business/cost/rule/batch");
  assert.deepEqual(requests[0].params, { sceneId: 1, feeId: 2 });
  assert.equal(requests[1].url, "/business/cost/rule/batch-save");
  assert.equal(requests[1].method, "POST");
  assert.equal(requests[1].data.expectedFingerprint, "revision-1");
  assert.deepEqual(requests[1].data.deleteRuleIds, [4]);
});

test("a rejected stale batch is exposed to the caller instead of appearing saved", async () => {
  const api = createCostLiteApi(async () => ({ code: 409, msg: "费率已被其他人修改，请刷新" }));
  await assert.rejects(api.saveRulesBatch({ sceneId: 1, feeId: 2, rules: [], expectedFingerprint: "old" }), /费率已被其他人修改/);
});

test("formal task and result queries use the stable runtime routes", async () => {
  const requests = [];
  const api = createCostLiteApi(async (request) => {
    requests.push(request);
    return { code: 200, rows: [], total: 0, data: { resultCount: 0, amountTotal: 0 } };
  }, { basePath: "/host/cost" });
  await api.listTasks({ billMonth: "2026-11", pageNum: 1, pageSize: 10 });
  await api.getTask(17, { pageNum: 2, pageSize: 20 });
  await api.listResults({ billMonth: "2026-11", objectDimension: "ORDER" });
  await api.getResultStats({ billMonth: "2026-11", objectDimension: "ORDER" });
  assert.deepEqual(requests.map((request) => request.url), [
    "/host/cost/run/task/list",
    "/host/cost/run/task/17",
    "/host/cost/run/result/list",
    "/host/cost/run/result/stats",
  ]);
  assert.equal(requests[3].params.objectDimension, "ORDER");
});
