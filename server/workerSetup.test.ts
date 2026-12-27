import {describe,it,expect} from "vitest";
import {parseReport} from "../shared/reportImport";
import {canDelegate} from "../shared/access";
import {teams} from "../shared/reports";
import {privateCode} from "./teamAccess";
describe("GHOP worker permissions",()=>{
 it("keeps leadership changes with pastors",()=>{
  const rights={pastor:false,roles:{Media:"Leader"}} as const;
  expect(canDelegate(rights,"Media","Leader")).toBe(false);
  expect(canDelegate(rights,"Media","Data capturer","Leader")).toBe(false);
  expect(canDelegate(rights,"Media","Data capturer")).toBe(true);
  expect(canDelegate(rights,"Finance","Data capturer")).toBe(false);
 });
 it("lets an admin retrieve the same code until the assignment changes",()=>{
  const original=process.env.JWT_SECRET;
  try{
   process.env.JWT_SECRET="x".repeat(40);
   const code=(id:string)=>privateCode(id,"example@example.org","Media","Leader");
   expect(code("one")).toMatch(/^[0-9a-f]{12}$/);
   expect(code("one")).toEqual(code("one"));
   expect(code("one")).not.toEqual(code("two"));
  }finally{
   if(original===undefined)delete process.env.JWT_SECRET;
   else process.env.JWT_SECRET=original;
  }
 });
});
describe("Document review",()=>{
 it("recognises departmental fields and validates values",()=>{
  const text="Date: 25/12/2026\nMen present: 25\nWomen present: 8X\nMoney received (R): 1 200,50\nSpent: -3\nActivity: Prayer meeting";
  expect(parseReport("Attendance",text)).toEqual({day:"2026-12-25","Men present":"25",received:"1200.50",activity:"Prayer meeting"});
  expect(parseReport("Finance",text)).not.toHaveProperty("Men present");
 });
 it("offers common fields across every department",()=>{
  for(const team of teams)expect(parseReport(team,"Leader: Sam\nService time: 09:30")).toEqual({"Department leader":"Sam","Service time":"09:30"});
 });
});

import { matchingWorkers } from "../shared/workerSearch";
it("matches worker names in any order, including unaccented input and partial emails",()=>{
 const rows=[{name:"Renée Dube",email:"one@example.org"},{name:"Sam Lee",email:"two@example.org"}];
 expect(matchingWorkers(rows," dube   renee ")).toEqual([rows[0]]);
 expect(matchingWorkers(rows,"two@ sam")).toEqual([rows[1]]);
 expect(matchingWorkers(rows,"missing")).toEqual([]);
 expect(matchingWorkers(rows," ")).toEqual(rows);
});
it("does not convert a negative amount or count into a positive one",()=>{
 expect(parseReport("Attendance","Received –250\nSpent: -30\nMen present –4\nLeader - Sam")).toEqual({"Department leader":"Sam"});
});
