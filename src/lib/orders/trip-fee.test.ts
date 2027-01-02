import { expect, it } from "vitest";
import { tripFee } from "./trip-fee";

const shops = [100, 400, 200, 10].map((subtotalCents,i) => ({merchantId:String(i),subtotalCents}));
it.each([[0,0],[1,1000],[2,1200],[3,1400],[4,1600]] as const)("charges the zone only once for %i shops", (n,total)=>{
  const selection = shops.slice(0,n);
  const price = tripFee(selection,1000);
  expect(price.total).toBe(total);
  expect(selection.reduce((sum,s)=>sum+price.forShop(s.merchantId),0)).toBe(total);
});
it("retains free zones and discounts only additional stops elsewhere",()=>{
  expect(tripFee(shops,0).total).toBe(0);
  expect(tripFee(shops,2000).total).toBe(2600);
  expect(tripFee(shops,1000).forShop("1")).toBe(1000);
  expect(tripFee([...shops].reverse(),1000).forShop("1")).toBe(1000);
});
