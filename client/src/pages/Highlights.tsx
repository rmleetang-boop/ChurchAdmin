import { useState, type FormEvent } from "react";
import { trpc } from "@/lib/trpc";
import { kinds, nextSunday, todayZA, route, reviewStates } from "@shared/highlights";

const dateLabel = (day:string) => new Date(day+"T12:00:00Z").toLocaleDateString("en-ZA",
  {weekday:"short",day:"numeric",month:"short",year:"numeric",timeZone:"Africa/Johannesburg"});
const polling = {refetchInterval:60000, retry:false};

export function HighlightLink() {
  const count = trpc.highlights.count.useQuery(undefined,polling);
  return <a href="/highlights">Highlights{count.data ? " · "+count.data+" new" : ""}</a>;
}

export default function Highlights() {
  const [kind,setKind] = useState<typeof kinds[number]>("Testimony");
  const [day,setDay] = useState(()=>nextSunday());
  const [feedback,setFeedback] = useState("");
  const count = trpc.highlights.count.useQuery(undefined,polling);
  const canReview = typeof count.data === "number";
  const mine = trpc.highlights.mine.useQuery(undefined,polling);
  const inbox = trpc.highlights.inbox.useQuery(undefined,{...polling,enabled:canReview});
  const utils = trpc.useUtils();
  async function refresh(){
    await Promise.all([utils.highlights.invalidate(),utils.member.notifications.invalidate()]);
  }
  const submit = trpc.highlights.submit.useMutation();
  const withdraw = trpc.highlights.withdraw.useMutation({onSuccess:refresh});
  const review = trpc.highlights.review.useMutation({onSuccess:refresh});
  async function send(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const form=e.currentTarget, data=new FormData(form);
    setFeedback("");
    try {
      const team=await submit.mutateAsync({kind,serviceDay:day,note:String(data.get("note")||""),shareAllowed:data.has("permission")});
      form.reset();
      setFeedback("Sent to "+team+" for "+dateLabel(day)+". Your requested date is waiting for confirmation.");
      await refresh();
    } catch { /* The mutation error appears beside the form. */ }
  }
  return <div className="highlights">
    <h1>Member highlights</h1>
    {count.error && <p role="alert">Could not check your team inbox. Refresh to try again.</p>}
    {canReview && <section className="report-card">
      <h2>Team inbox · {count.data} new</h2>
      <p>Upcoming requests are listed by service date. Contact the member before confirming a slot.</p>
      {inbox.isPending ? <p>Checking requests…</p> : inbox.error ? <p role="alert">Could not load requests.</p> :
        !inbox.data.length ? <p>No open requests.</p> : inbox.data.map(item=>
        <article key={item.id}>
          <small>{item.team} · {item.status}</small>
          <h3>{item.kind} · {dateLabel(item.serviceDay)}</h3>
          <p>{item.name} {item.phone && <a href={"tel:"+item.phone.replace(/[^+0-9]/g,"")}>{item.phone}</a>}</p>
          <strong>{item.shareAllowed ? "Name and occasion may be announced" : "Private follow-up only"}</strong>
          {item.note && <p>Private note — {item.note}</p>}
          <div className="highlight-actions">
            {reviewStates.filter(state=>state==="Declined" || reviewStates.indexOf(state)>reviewStates.findIndex(s=>s===item.status))
              .map(state=><button key={state} disabled={review.isPending} onClick={()=>{
                if(state==="Declined" && !window.confirm("Decline this request and notify the member?")) return;
                review.mutate({id:item.id,status:state});
              }}>{({Reviewing:"Start review",Scheduled:"Confirm date",Completed:"Mark complete",Declined:"Decline"})[state]}</button>)}
          </div>
        </article>)}
      {review.error && <p role="alert">{review.error.message}</p>}
    </section>}
    <section className="report-card">
      <h2>What would you like to share?</h2>
      <form onSubmit={send}>
        <fieldset disabled={submit.isPending}>
          <div className="highlight-actions">{kinds.map(k=><button key={k} type="button" aria-pressed={kind===k}
            onClick={()=>{setKind(k);setFeedback("");}}>{k}</button>)}</div>
          <p className="highlight-route">{kind==="Testimony" ? "I’d like to give a testimony. I don’t need to write out the story." : "I’d like the church to know about this occasion."}
          <br/>Your request, name and cellphone number go to the <b>{route(kind)} leader</b> and the pastors.</p>
          <label>Preferred service date
            <input type="date" required min={todayZA()} value={day} onChange={e=>setDay(e.target.value)}/>
          </label>
          <button type="button" className="sunday" onClick={()=>setDay(nextSunday())}>Next Sunday · {dateLabel(nextSunday())}</button>
          <div key={kind}>
            <label>Private note (optional)
              <textarea rows={3} name="note" maxLength={800} placeholder={kind==="Testimony" ? "Preferred service or best time to call" : "Occasion date or anything the team should know"} />
            </label>
            <label className="highlight-check"><input type="checkbox" name="permission"/>I agree to have my name and this occasion announced at church.</label>
          </div>
          <p>Leave unchecked for private follow-up. Nothing is announced automatically.</p>
          <button>{submit.isPending ? "Sending…" : "Send to "+route(kind)}</button>
        </fieldset>
        {feedback && <p role="status">{feedback}</p>}
        {submit.error && <p role="alert">{submit.error.message}</p>}
      </form>
    </section>
    <section className="report-card"><h2>My requests</h2>
      {mine.isPending ? <p>Loading…</p> : mine.error ? <p role="alert">Could not load your requests.</p> :
        !mine.data.length ? <p>Your requests and their status will appear here.</p> : mine.data.map(item=>
        <article key={item.id}>
          <small>{item.team} · {item.status}</small>
          <h3>{item.kind} · {dateLabel(item.serviceDay)}</h3>
          {item.note && <p>{item.note}</p>}
          {["New","Reviewing","Scheduled"].includes(item.status) && <>
            <p>{item.shareAllowed ? "Announcement allowed" : "Private follow-up only"}</p>
            <button disabled={withdraw.isPending} onClick={()=>{if(window.confirm("Withdraw this request and remove the note?")) withdraw.mutate(item.id)}}>Withdraw request</button>
          </>}
        </article>)}
      {withdraw.error && <p role="alert">{withdraw.error.message}</p>}
    </section>
  </div>;
}
