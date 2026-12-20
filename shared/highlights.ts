import { z } from "zod";
import { reportDay } from "./reports";

export const kinds = ["Testimony","Birthday","Wedding anniversary","Graduation","Other milestone"] as const;
export const route = (kind: typeof kinds[number]) => kind === "Testimony" ? "Moderation" : "Hospitality";
export const todayZA = () => new Date().toLocaleDateString("sv-SE",{timeZone:"Africa/Johannesburg"});
export function nextSunday(day = todayZA()) {
  const date = new Date(day + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate()+7-date.getUTCDay());
  return date.toISOString().slice(0,10);
}
export const requestInput = z.object({
  kind:z.enum(kinds), serviceDay:reportDay.refine(day=>day>=todayZA(),"Choose today or a future date."),
  note:z.string().trim().max(800), shareAllowed:z.boolean(),
});
export const reviewStates = ["Reviewing","Scheduled","Completed","Declined"] as const;
