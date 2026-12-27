import { fields, type Team, numberFields,moneyFields,dateFields,reportDay } from "./reports";
const aliases:Record<string,string>={
 "report date":"day",date:"day","service date":"day","service or gathering":"activity",
 "service, meeting or activity":"activity",service:"activity",activity:"activity",
 "money received":"received",received:"received",receipts:"received","total received":"received",
 "money spent":"spent",spent:"spent",expenses:"spent","total spent":"spent",
 "needs or concerns":"needs",needs:"needs","next action":"next","report notepad":"Comments",
 men:"Men present",women:"Women present",children:"Children present",leader:"Department leader"
};
export function parseReport(team:Team,text:string){
 const out:Record<string,string>={};
 const names=new Map(Object.entries(aliases));
 for(const label of fields[team])if(label!=="Service or gathering")names.set(label.toLowerCase(),label);
 const valid=new Set([...fields[team],"day","activity","received","spent","needs","next"]);
 const ordered=Array.from(names.keys()).sort((a,b)=>b.length-a.length);
 for(const raw of text.split(/\r?\n/)){
  const line=raw.trim().replace(/\s*\(R\)/ig,"").replace(/\s+/g," ");
  const label=ordered.find(k=>line.toLowerCase().startsWith(k)&&/^[\s:=–|\-]/.test(line.slice(k.length)));
  if(!label)continue;
  const key=names.get(label)!;
  let v=line.slice(label.length).trim().replace(/^[:=|]\s*/,"");
  // A dash before a number can be a minus sign. Never turn a loss into a receipt.
  if(!moneyFields.has(key)&&key!=="received"&&key!=="spent"&&!numberFields.has(key))
   v=v.replace(/^[-–]\s*/,"");
  if(!valid.has(key)||!v||v.length>1500||out[key])continue;
  if(key==="day"||dateFields.has(key)){
   v=v.replace(/^(\d\d)[\/-](\d\d)[\/-](\d{4})$/,"$3-$2-$1");
   if(!reportDay.safeParse(v).success)continue;
  }else if(key==="received"||key==="spent"||moneyFields.has(key)){
   v=v.replace(/^(?:R|ZAR)\s*/i,"").replace(/[ ,](?=\d{3}(?:[ ,.]|$))/g,"").replace(",",".");
   if(!/^\d{1,7}(?:\.\d{1,2})?$/.test(v))continue;
  }else if(numberFields.has(key)&&!/^\d{1,7}$/.test(v))continue;
  if(key==="Service time"&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(v))continue;
  if(key==="activity"&&v.length>200)continue;
  out[key]=v;
 }
 return out;
}
