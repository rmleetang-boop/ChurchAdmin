import { useState } from "react";
import { trpc } from "@/lib/trpc";

export default function WorkerPicker({onSelect}:{onSelect?:(email:string)=>void}){
 const workers=trpc.teamAccess.workers.useQuery(undefined,{refetchOnMount:"always"});
 const [search,setSearch]=useState("");
 const list=(workers.data??[]).filter(w=>(w.name+" "+w.email).toLowerCase().includes(search.trim().toLowerCase()));
 return <div className="worker-picker">
  <label>Find a worker<input type="search" placeholder="Name or email" value={search} onChange={e=>{setSearch(e.target.value);onSelect?.("")}}/></label>
  <label>Church Worker<select key={search} name="email" required defaultValue="" onChange={e=>onSelect?.(e.target.value)}>
    <option value="">{workers.isLoading?"Loading workers…":list.length?"Select a worker":"No matching workers"}</option>
    {list.map(w=><option key={w.email} value={w.email}>{w.name} · {w.email}</option>)}
  </select></label>
  {workers.error&&<p role="alert">Unable to load workers. <button type="button" onClick={()=>void workers.refetch()}>Retry</button></p>}
 </div>
}
