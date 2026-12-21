import { attendanceCount } from "./reports";
export function localDay(now=new Date()){
 return now.toLocaleDateString("sv-SE",{timeZone:"Africa/Johannesburg"});
}
export function sunday(day:string,direction=1){
 const d=new Date(day+"T12:00:00Z");
 d.setUTCDate(d.getUTCDate()+(direction<0?-d.getUTCDay():(7-d.getUTCDay())%7));
 return d.toISOString().slice(0,10);
}
type Entry={team:string;details:Record<string,string>;status:string;received:number;spent:number};
export function totals(reports:Entry[],combined:boolean){
 const submitted=reports.filter(r=>r.status==="submitted");
 const money=submitted.filter(r=>!combined||r.team==="Finance");
 const heads=submitted.filter(r=>combined?r.team==="Attendance":["Attendance","Usher","Sunday School"].includes(r.team));
 return {
  count:submitted.length,drafts:reports.length-submitted.length,
  attendance:heads.some(r=>["Men present","Women present","Children present"].some(f=>r.details[f]))?heads.reduce((a,r)=>a+attendanceCount(r.details),0):null,
  received:money.reduce((a,r)=>a+r.received,0),
  spent:money.reduce((a,r)=>a+r.spent,0),
  hasMoney:money.length>0,
 };
}
