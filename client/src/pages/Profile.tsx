import { useState, type FormEvent } from "react";
import { ownerOptions, workOptions, households, profileInput } from "@shared/profile";
import { trpc } from "@/lib/trpc";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../server/routers";

type StoredProfile = inferRouterOutputs<AppRouter>["profiles"]["mine"];

export default function ProfileForm({
  profile,
  email,
  onSaved,
}: {
  profile: StoredProfile;
  email: string;
  onSaved: () => Promise<void>;
}) {
  const membership = trpc.teamAccess.myDepartments.useQuery();
  const utils = trpc.useUtils();
  const save = trpc.profiles.save.useMutation();
  const [household, setHousehold] = useState(
    profile?.household ?? "Prefer not to say"
  );
  const [owner, setOwner] = useState(profile?.businessOwner ?? "");
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const field = (key: string) => String(data.get(key) ?? "");
    const parsed = profileInput.safeParse({
      departments: data.getAll("departments"),
      fullName: field("fullName"),
      phone: field("phone"),
      birthDate: field("birthDate"),
      address: field("address"),
      suburb: field("suburb"),
      city: field("city"),
      province: field("province"),
      postalCode: field("postalCode"),
      country: field("country"),
      anniversary: field("anniversary"),
      employment: field("employment"),
      occupation: field("occupation"),
      businessOwner: field("businessOwner"),
      businessName: field("businessName"),
      household,
      householdSize: field("householdSize")
        ? Number(field("householdSize"))
        : null,
    });
    if (!profile && !field("phone").trim()) {
      setMessage("Enter your cellphone number.");
      return;
    }
    if (!parsed.success) {
      setMessage(parsed.error.issues[0].message);
      return;
    }
    setMessage("");
    try {
      await save.mutateAsync(parsed.data);
      await Promise.all([utils.teamAccess.myDepartments.invalidate(),utils.teamAccess.requests.invalidate()]);
      await onSaved();
      setMessage(parsed.data.departments?.length ? "Profile saved. Your department requests are with the pastors for review." : "Profile saved.");
    } catch {
      /* The server error is displayed below. */
    }
  }
  return (
    <form className="report-card profile-form" onSubmit={submit}>
      <h1>{profile ? "My profile" : "Welcome to the ministry"}</h1>
      <p>
        {profile
          ? "Update your personal details here."
          : "Create your member profile to open your workspace."}{" "}
        {!profile && "Your full name and cellphone number are required. We’ll email your full name, cellphone number and verified email address to GHOP administrators when you register. "}
        Apostle Daniel Katching and Pastor Phiwe can view your profile.
      </p>
      <fieldset disabled={save.isPending}>
        <h2>Contact details</h2>
        <div className="report-grid">
          <label>
            Full name
            <input
              autoComplete="name"
              name="fullName"
              required
              maxLength={160}
              defaultValue={profile?.fullName}
            />
          </label>
          <label>
            Account email
            <input readOnly type="email" value={email} />
          </label>
          <label>
            Cellphone number
            <input
              autoComplete="tel"
              type="tel"
              name="phone"
              required={!profile}
              maxLength={32}
              defaultValue={profile?.phone}
            />
          </label>
        </div>
        <h2 id="departments">My departments</h2>
        <p>Select each department you serve in, then save your profile. The pastors will confirm your membership and assign your role. You can also join later.</p>
        {membership.isLoading && <p>Loading departments…</p>}
        {membership.error && <p role="alert">Departments unavailable. <button type="button" onClick={()=>void membership.refetch()}>Retry</button></p>}
        <div className="join-grid">{membership.data?.map(item=>
          <label key={item.team+item.label}>
            <input type="checkbox" name="departments" value={item.team} defaultChecked={item.locked} disabled={item.locked}/>
            <span>{item.team}{item.label && <small>{item.label}</small>}</span>
          </label>)}</div>
        <h2>Important dates &amp; family</h2>
        <p>Optional. These dates stay in your profile. Use Highlights to request a celebration.</p>
        <div className="report-grid">
          <label>
            Date of birth
            <input
              autoComplete="bday"
              type="date"
              name="birthDate"
              max={new Date().toLocaleDateString("sv-SE", {
                timeZone: "Africa/Johannesburg",
              })}
              defaultValue={profile?.birthDate}
            />
          </label>
          <label>Wedding anniversary
            <input type="date" name="anniversary" defaultValue={profile?.anniversary || ""} max={new Date().toLocaleDateString("sv-SE",{timeZone:"Africa/Johannesburg"})}/>
          </label>
          <label>
            Household
            <select
              value={household}
              onChange={e => setHousehold(e.target.value)}
            >
              {households.map(h => (
                <option key={h}>{h}</option>
              ))}
            </select>
          </label>
          {household === "Part of a family" && (
            <label>
              Number of people in your household
              <input
                name="householdSize"
                type="number"
                min="1"
                max="999"
                defaultValue={profile?.householdSize ?? ""}
              />
            </label>
          )}
        </div>
        <h2>Where you live</h2>
        <p>Optional. Share as much of your address as you’re comfortable with.</p>
        <div className="report-grid">
          <label>Street and unit number<textarea name="address" autoComplete="street-address" maxLength={350} defaultValue={profile?.address}/></label>
          <label>Suburb or neighbourhood<input name="suburb" maxLength={100} defaultValue={profile?.suburb ?? ""} /></label>
          <label>City or town<input name="city" maxLength={100} defaultValue={profile?.city ?? ""} /></label>
          <label>Province or region<input name="province" maxLength={100} defaultValue={profile?.province ?? ""} /></label>
          <label>Postal code<input name="postalCode" maxLength={16} defaultValue={profile?.postalCode ?? ""} /></label>
          <label>Country<input name="country" maxLength={80} defaultValue={profile?.country ?? ""} /></label>
        </div>
        <h2>Work &amp; business</h2>
        <p>Optional. You can update these details at any time.</p>
        <div className="report-grid">
          <label>Employment status<select name="employment" defaultValue={profile?.employment || ""}>
            {workOptions.map(o=><option key={o} value={o}>{o || "Prefer not to say"}</option>)}
          </select></label>
          <label>Occupation or field<input name="occupation" maxLength={120} defaultValue={profile?.occupation ?? ""} /></label>
          <label>Do you run a business?<select name="businessOwner" value={owner} onChange={e=>setOwner(e.target.value)}>
            {ownerOptions.map(o=><option key={o} value={o}>{o || "Prefer not to say"}</option>)}
          </select></label>
          {owner === "Yes" && <label>Business name or trade<input name="businessName" maxLength={140} defaultValue={profile?.businessName ?? ""} /></label>}
        </div>
        <button>
          {save.isPending
            ? "Saving…"
            : profile
              ? "Save changes"
              : "Save and open workspace"}
        </button>
      </fieldset>
      <p role="status">{save.error?.message || message}</p>
    </form>
  );
}

export function MemberLookup() {
  const [email, setEmail] = useState("");
  const result = trpc.profiles.findByEmail.useQuery(email, {
    enabled: !!email,
    retry: false,
  });
  return (
    <section className="report-card">
      <h1>Member records</h1>
      <form
        onSubmit={e => {
          e.preventDefault();
          const value = String(new FormData(e.currentTarget).get("email"))
            .trim()
            .toLowerCase();
          if (value === email) void result.refetch();
          else setEmail(value);
        }}
      >
        <label>
          Find a member by account email
          <input name="email" type="email" required maxLength={254} />
        </label>
        <button>Find profile</button>
      </form>
      {email &&
        (result.isFetching ? (
          <p role="status">Searching…</p>
        ) : result.error ? (
          <p role="alert">{result.error.message}</p>
        ) : result.data ? (
          <dl>
            {Object.entries({
              "Full name": result.data.profile.fullName,
              "Account email": result.data.email,
              "Mobile number": result.data.profile.phone,
              "Date of birth": result.data.profile.birthDate,
              "Home address": result.data.profile.address,
              "Suburb or neighbourhood": result.data.profile.suburb,
              "City or town": result.data.profile.city,
              "Province or region": result.data.profile.province,
              "Postal code": result.data.profile.postalCode,
              "Country": result.data.profile.country,
              "Wedding anniversary": result.data.profile.anniversary,
              "Employment status": result.data.profile.employment,
              "Occupation or field": result.data.profile.occupation,
              "Do you run a business?": result.data.profile.businessOwner,
              "Business name or trade": result.data.profile.businessName,
              Household: result.data.profile.household,
              "Household size": result.data.profile.householdSize,
            })
              .filter(([, value]) => value)
              .map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
          </dl>
        ) : (
          <p role="status">No completed profile for this email.</p>
        ))}
    </section>
  );
}
