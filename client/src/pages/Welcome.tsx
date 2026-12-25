import { useState, type CSSProperties, type FormEvent } from "react";
import { ArrowRight, Eye, EyeOff, KeyRound, Mail } from "lucide-react";
import { trpc } from "@/lib/trpc";
import "./welcome.css";

export default function Welcome({ onLogin }: { onLogin: () => void }) {
  const login = trpc.auth.passwordLogin.useMutation({ onSuccess: onLogin });
  const address = trpc.auth.ministryAddress.useQuery();
  const [visible, setVisible] = useState(false);
  type Mode = "login" | "register" | "reset";
  const [mode, setMode] = useState<Mode>("login");
  const [membership,setMembership]=useState<""|"worker"|"member">("");
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const register = trpc.auth.register.useMutation();
  const request = trpc.auth.requestCode.useMutation();
  const busy = login.isPending || register.isPending || request.isPending;
  const titles = {login:"Sign in",register:"Register",reset:"Reset password"};
  const action = mode === "login" ? "Sign in" : sent ? "Save password & sign in" : "Send confirmation code";
  const hint = mode === "login" ? "Enter your details to open your workspace."
    : sent ? "Enter the latest code from GHOP Ministry and choose a new personal password."
    : mode === "register" ? "Confirm your email, then set your personal password."
    : "Enter your registered email to receive a reset code.";
  function change(next: Mode, notice = "") {
    setVisible(false);
    setSent(false);
    setMode(next);
    setError("");
    setMessage(notice);
  }
  async function sendCode() {
    setError("");
    setMessage("");
    try {
      await request.mutateAsync({email,register:mode === "register"});
      setSent(true);
      setMessage(mode === "reset" ? "If registered, check your inbox and spam folder." : "Check your inbox and spam folder.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (mode !== "login" && !sent) return sendCode();
    const values = new FormData(event.currentTarget);
    const password = String(values.get("password") ?? "");
    setError("");
    setMessage("");
    try {
      if (sent) {
        if(mode==="register"&&!membership)throw new Error("Select your church membership.");
        await register.mutateAsync({email,password,membership:mode==="reset"?"reset":membership||"member",code:String(values.get("code") ?? "")});
        change("login", "Password saved. If needed, sign in with your new password.");
      }
      await login.mutateAsync({email,password});
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    }
  }
  return (
    <main className="welcome">
      <section className="ministry-welcome">
        <div className="halo" aria-hidden="true" />
        <div className="gold-dust" aria-hidden="true">
          {Array.from({ length: 38 }, (_, i) => (
            <i
              key={i}
              style={
                {
                  left: ((i * 47) % 99) + "%",
                  top: ((i * 31) % 97) + "%",
                  "--delay": -(i % 11) + "s",
                  "--speed": 8 + (i % 6) + "s",
                } as CSSProperties
              }
            />
          ))}
        </div>
        <div className="ministry-intro">
          <img
            className="ministry-seal"
            src="/ghop-emblem.png?v=navy"
            alt="God’s House of Prayer Ministries emblem"
          />
          <p className="welcome-kicker">Welcome to</p>
          <h1>
            God’s House of
            <br />
            <em>Prayer</em> Ministries
          </h1>
          <p className="pastor-greeting">
            Apostle Daniel Katching and Pastor Phiwe welcome you.
          </p>
        </div>
        <footer>
          <blockquote>
            “For My house shall be called a house of prayer for all nations.”
          </blockquote>
          <cite>Isaiah 56:7</cite>
          {address.data && <address>{address.data}</address>}
        </footer>
      </section>
      <section className="login-panel">
        <form key={mode + String(sent)} onSubmit={submit}>
          <p className="welcome-kicker">Ministry workspace</p>
          <h2>{titles[mode]}</h2>
          <p className="login-intro">{hint}</p>
          {mode==="register" && <>
            <label htmlFor="membership">I am a</label>
            <select id="membership" required disabled={sent||busy} value={membership} onChange={e=>setMembership(e.target.value as typeof membership)}>
              <option value="">Choose one</option>
              <option value="member">Church Member</option>
              <option value="worker">Church Worker</option>
            </select>
            <small>Workers can be assigned duties. Department access requires approval.</small>
          </>}
          <label htmlFor="email">Email address</label>
          <div className="login-input">
            <Mail size={18} />
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              value={email}
              readOnly={sent || busy}
              onChange={e => setEmail(e.target.value)}
              required
              maxLength={254}
            />
          </div>

          {sent && <>
            <label htmlFor="code">Email confirmation code</label>
            <div className="login-input">
              <Mail size={18} />
              <input id="code" name="code" autoComplete="one-time-code" inputMode="numeric"
                pattern="[0-9]{6,10}" maxLength={10} required />
            </div>
          </>}
          {(mode === "login" || sent) && <>
              <label htmlFor="password">
                {sent ? "New password" : "Password"}
              </label>
              <div className="login-input">
                <KeyRound size={18} />
                <input
                  id="password"
                  name="password"
                  type={visible ? "text" : "password"}
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  minLength={mode === "login" ? 1 : 8}
                  required
                  maxLength={1024}
                />
                <button
                  type="button"
                  aria-label={visible ? "Hide password" : "Show password"}
                  aria-pressed={visible}
                  onClick={() => setVisible(!visible)}
                >
                  {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {mode !== "login" && <small>Use at least {8} characters.</small>}
          </>}
          {message && <p role="status">{message}</p>}
          {error && <p role="alert">{error}</p>}
          <button className="login-submit" disabled={busy}>
            {busy ? "Please wait…" : action}
            <ArrowRight size={18} />
          </button>
          <div className="account-links">
            {mode === "login" ? (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => change("register")}
                >
                  Register
                </button>
                <button type="button" disabled={busy} onClick={() => change("reset")}>Forgot password?</button>

              </>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => change("login")}
              >
                Back to sign in
              </button>
            )}
          </div>
          {sent && <div className="account-links">
            <button type="button" disabled={busy} onClick={sendCode}>Resend code</button>
            <button type="button" disabled={busy} onClick={() => change(mode)}>Change email</button>
          </div>}
          {mode === "login" && <small>First visit or previously used a shared key? Select Register once to verify your email and set a personal password.</small>}
        </form>
      </section>
    </main>
  );
}
