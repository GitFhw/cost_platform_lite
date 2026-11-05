import assert from "node:assert/strict";
import test from "node:test";
import { calculateSgmtgsEquipment, SGMTGS_EQUIPMENT_SCENE_CODE } from "./sgmtgs-equipment-adapter.mjs";

const feeCodes = [
  "SBLG_WORK_PROJECT_HOUR", "SBLG_WORK_PROJECT_TIME", "DCQC_EQUIPMENT", "XCQC_EQUIPMENT",
  "ZCQC_EQUIPMENT", "ZCZG_EQUIPMENT", "SG_EQUIPMENT", "JZXSG_EQUIPMENT",
  "FD_TRANSFER_EQUIPMENT", "TROUGH_TRANSFER_EQUIPMENT", "SG_XCDY_EQUIPMENT",
  "FD_TRANSFER_STORING", "FD_TRANSFER_LOAD", "FD_TRANSFER_OIL", "LOAD_TRANSFER_OIL",
];
const fees = feeCodes.map((feeCode, index) => ({
  feeId: index + 1,
  feeCode,
  feeName: feeCode,
  unitCode: "吨",
}));

test("SGMTGS设备适配器的费目编码唯一", () => {
  assert.equal(SGMTGS_EQUIPMENT_SCENE_CODE, "SGMTGS_EQUIPMENT_2026");
  assert.equal(fees.length, 15);
  assert.equal(new Set(fees.map((fee) => fee.feeCode)).size, fees.length);
});

test("五个劳务设备页面都从统一场景试算各自费目", async () => {
  const sceneQueries = [];
  const calculate = async (pageKey, record) => calculateSgmtgsEquipment(pageKey, record, {
    billMonth: "2026-10",
    client: async (method, route, body) => {
      if (method === "GET" && route.startsWith("/cost/scene/list?")) {
        sceneQueries.push(new URL(`http://localhost${route}`).searchParams.get("sceneCode"));
        return { rows: [{ sceneId: 81, sceneCode: SGMTGS_EQUIPMENT_SCENE_CODE }] };
      }
      if (method === "GET" && route.startsWith("/cost/fee/list?")) return { rows: fees };
      if (method === "POST" && route === "/cost/run/simulation/execute") {
        assert.equal(body.billMonth, "2026-10");
        const selected = body.feeIds.map(id => fees.find(entry => entry.feeId === id));
        assert.ok(selected.every(Boolean), "adapter requested a fee outside the unified scene");
        return { result: { amountTotal: selected.length * 6, feeResults: selected.map(fee => ({ feeCode: fee.feeCode, feeName: fee.feeName, unitCode: fee.unitCode, quantityValue: 2, unitPrice: 3, amountValue: 6 })) } };
      }
      throw new Error(`unexpected request: ${method} ${route}`);
    },
  });

  const cases = [
    ["equipmentOdd", { workUnit: "HOUR", workProject: "P1", isksFlag: "Y", workWeight: 2 }],
    ["equipmentCabin", { markType: "DCC", cargoTypeCode: "JM", hatchNumberCount: 2 }],
    ["equipmentGrabHigh", { cargoTypeCode: "JM", workWeight: 2 }],
    ["equipmentShovelTransfer", { markType: "N", cargoTypeCode: "JM", workWeight: 2 }],
    ["equipmentTransfer", { certType: "INMOVE", cargoTypeCode: "JM", workWeight: 2, beginArea: "A", destArea: "B", contentType: "攒垛,装车" }],
  ];

  for (const [pageKey, record] of cases) {
    const result = await calculate(pageKey, record);
    assert.equal(result.sceneCode, SGMTGS_EQUIPMENT_SCENE_CODE);
    assert.equal(result.billMonth, "2026-10");
    assert.ok(result.feeDetails.length > 0);
  }
  assert.deepEqual(sceneQueries, Array(cases.length).fill(SGMTGS_EQUIPMENT_SCENE_CODE));
});

function recordingClient(requests) {
  return async (method, route, body) => {
    if (method === "GET" && route.startsWith("/cost/scene/list?")) {
      return { rows: [{ sceneId: 81, sceneCode: SGMTGS_EQUIPMENT_SCENE_CODE }] };
    }
    if (method === "GET" && route.startsWith("/cost/fee/list?")) return { rows: fees };
    if (method === "POST" && route === "/cost/run/simulation/execute") {
      requests.push(body);
      const selected = body.feeIds.map(id => fees.find(entry => entry.feeId === id));
      return { result: { amountTotal: selected.length, feeResults: selected.map(fee => ({ feeCode: fee.feeCode, quantityValue: 1, unitPrice: 1, amountValue: 1 })) } };
    }
    throw new Error(`unexpected request: ${method} ${route}`);
  };
}

test("选定账单月份优先，跨月作业不改变账单归属", async () => {
  const requests = [];
  const result = await calculateSgmtgsEquipment("equipmentTransfer", {
    certType: "INMOVE", cargoTypeCode: "JM", workWeight: 1,
    beginArea: "A", destArea: "B", contentType: "装车，攒垛，抓车",
    workDate: "2026-09-28", billMonth: "2026-11", settlementMonth: "2026-09",
  }, { billMonth: "2026-10", client: recordingClient(requests) });
  assert.equal(result.billMonth, "2026-10");
  assert.equal(requests.length, 1, "基础倒运和附加费在平台一次联算");
  const input = JSON.parse(requests[0].inputJson);
  assert.equal(input.contentType, "装车，攒垛，抓车");
  assert.equal(input.certType, "INMOVE");
  for (const code of ["hasBaseFee", "hasStoring", "hasLoading"]) assert.equal(Object.hasOwn(input, code), false);
  for (const request of requests) {
    assert.equal(request.billMonth, "2026-10");
    assert.equal(JSON.parse(request.inputJson).workDate, "2026-09-28");
  }
});

test("兼容业务记录明确传入的账单月份", async () => {
  for (const monthField of ["billMonth", "settlementMonth"]) {
    const requests = [];
    const result = await calculateSgmtgsEquipment("equipmentGrabHigh", {
      cargoTypeCode: "JM", workWeight: 1, workDate: "2026-09-28", [monthField]: "2026-10",
    }, { client: recordingClient(requests) });
    assert.equal(result.billMonth, "2026-10");
    assert.equal(requests[0].billMonth, "2026-10");
  }
});

test("未选账单月份或月份无效时停止，不推断作业月份也不调用计费接口", async () => {
  let calls = 0;
  for (const month of [undefined, "", "2026-00", "2026-13", "2026-1"]) {
    await assert.rejects(calculateSgmtgsEquipment("equipmentGrabHigh", {
      cargoTypeCode: "JM", workWeight: 1, workDate: "2026-09-28",
    }, { billMonth: month, client: async () => { calls++; } }), /账单月份|账期格式/);
  }
  assert.equal(calls, 0);
});
