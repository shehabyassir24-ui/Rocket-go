import { describe, expect, it } from "vitest";
import { capacityScenario, inventoryScenario, profitScenario } from "./planning";
describe("operations research decision models", () => {
  it("calculates contribution and break-even and profit", () => {
    expect(profitScenario(100,60,3,3700,150)).toMatchObject({ contribution:37, breakEven:100, revenue:15000, profit:1850 });
    expect(profitScenario(50,50,1,100,1)?.breakEven).toBeNull();
    expect(profitScenario(50,20,3,100,1.5)).toBeNull();
    expect(profitScenario(0,0,0,0,0)).toBeNull();
  });
  it("calculates EOQ and reorder point, including equality", () => {
    expect(inventoryScenario(10,50,10,3,10,40)).toMatchObject({ eoq:191,reorderPoint:40,shouldOrder:true,coverageDays:4 });
    expect(inventoryScenario(10,50,10,3,10,41)?.shouldOrder).toBe(false);
    expect(inventoryScenario(0,50,10,3,10,40)).toBeNull();
    expect(inventoryScenario(10,50,0,3,10,40)).toBeNull();
  });
  it("calculates staffing and capacity under utilisation limit", () => {
    expect(capacityScenario(9,10,1,80)).toMatchObject({ capacity:6,planned:4.8,required:2,gap:4.2 });
    expect(capacityScenario(0,10,2,80)?.required).toBe(1);
    expect(capacityScenario(9,0,1,80)).toBeNull();
    expect(capacityScenario(9,10,1,100)).toBeNull();
    expect(capacityScenario(NaN,10,1,80)).toBeNull();
  });
});
