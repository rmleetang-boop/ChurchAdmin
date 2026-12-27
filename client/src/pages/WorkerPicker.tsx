import { matchingWorkers } from "@shared/workerSearch";
import { useState } from "react";
import { trpc } from "@/lib/trpc";

export default function WorkerPicker({onSelect}:{onSelect?:(email:string)=>void}){
 const workers=trpc.teamAccess.workers.useQuery(undefined,{refetchOnMount:"always"});
 const [search,setSearch]=useState("");
 const list=matchingWorkers(workers.data??[],search);
 const empty=workers.isLoading?"Loading workers…":workers.error?"Unable to load workers":
   !workers.data?.length?"No verified workers yet":list.length?"Select a worker":"No matching workers";
 return <div className="worker-picker">
  <label>Find a worker<input type="search" placeholder="Name or email" value={search} onChange={e=>{setSearch(e.target.value);onSelect?.("")}}/></label>
  <label>Church Worker<select key={search} name="email" required defaultValue="" onChange={e=>onSelect?.(e.target.value)}>
    <option value="">{empty}</option>
    {list.map(w=><option key={w.email} value={w.email}>{w.name} · {w.email}</option>)}
  </select></label>
  {!workers.isLoading&&!workers.error&&<small role="status">
    {!workers.data?.length?"Workers appear after registering as a Church Worker and verifying their email.":
     !list.length?"Try a different name or email.":list.length+" "+(list.length===1?"worker":"workers")+" available"}
  </small>}
  {workers.error&&<p role="alert">Unable to load workers. <button type="button" onClick={()=>void workers.refetch()}>Retry</button></p>}
 </div>
}
