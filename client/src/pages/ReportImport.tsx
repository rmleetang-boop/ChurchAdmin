import { useState } from "react";
import { trpc } from "@/lib/trpc";
import type { Team } from "@shared/reports";
import { parseReport } from "@shared/reportImport";
export default function ReportImport({team,apply}:{team:Team;apply:(values:Record<string,string>)=>void}){
 const [text,setText]=useState(""),[status,setStatus]=useState(""),[busy,setBusy]=useState(false);
 const extract=trpc.reports.extract.useMutation({gcTime:0});
 const values=parseReport(team,text);
 async function read(file:File){
  setStatus("");setText("");
  if(file.size>6291456){setStatus("Choose a document up to 6 MB.");return;}
  setBusy(true);
  try{
   const encoded=await new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result).split(",")[1]);
    reader.onerror=()=>reject(Error("Unable to open the file."));
    reader.readAsDataURL(file);
   });
   setText(await extract.mutateAsync({team,file:encoded}));
  }catch(e){setStatus(e instanceof Error?e.message:"Unable to read file.");}
  finally{setBusy(false);extract.reset();}
 }
 return <section className="report-import">
  <label>Import from a document<input type="file" disabled={busy} accept="application/pdf,image/png,image/jpeg" onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)void read(f)}}/></label>
  <small>PDF up to 5 pages, JPEG or PNG · 6 MB maximum. GHOP processes the file temporarily. Check all figures before saving.</small>
  <p role="status">{busy?"Reading document…":status}</p>
  {text&&<>
   <label>Review extracted text<textarea rows={6} value={text} onChange={e=>setText(e.target.value)}/></label>
   <p>Use one labelled field per line, for example “Money received: R500”. Existing entries are kept. A recognised report date will replace the selected date.</p>
   {Object.entries(values).map(([k,v])=><p key={k}><b>{k}</b> · {v}</p>)}
   {!Object.keys(values).length?<p>No matching labels. Edit the text or copy details into the form.</p>:
    <button type="button" onClick={()=>{apply(values);setText("");setStatus("Review the form below before saving.")}}>Fill empty fields</button>}
   <button type="button" onClick={()=>{setText("");setStatus("")}}>Discard import</button>
  </>}
 </section>
}
