import { useState, type CSSProperties, type FormEvent } from "react";
import { ArrowRight, Eye, EyeOff, KeyRound, Mail } from "lucide-react";
import { trpc } from "@/lib/trpc";
import "./welcome.css";

export default function Welcome({ onLogin }: { onLogin: () => void }) {
  const login = trpc.auth.passwordLogin.useMutation({ onSuccess: onLogin });
  const address = trpc.auth.ministryAddress.useQuery();
  const [visible, setVisible] = useState(false);
  type Mode = "login" | "register" | "setup";
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const register = trpc.auth.register.useMutation();
  const activate = trpc.auth.activateAdmin.useMutation();
  const busy = login.isPending || register.isPending || activate.isPending;
  const tech = email.trim().toLowerCase() === "rmleetang@gmail.com";
  const titles = {login:"Sign in",register:"Register",setup:"Administrator setup"};
  const actions = {login:"Sign in",register:"Create account",setup:"Activate account"};
  const hints = {
    login:"Enter your details to open your workspace.",
    register:"Choose a password to start your member profile. No email code is needed.",
    setup: tech ? "Use your private setup key and replace your current password." : "Enter your private setup code and choose your password. You only need the code once."
  };
  function change(next: Mode, notice = "") {
    setVisible(false);
    setMode(next);
    setError("");
    setMessage(notice);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const password = String(values.get("password") ?? ""),
      code = String(values.get("code") ?? "");
    setError("");
    setMessage("");
    try {
      if (mode === "setup") {
        await activate.mutateAsync({email,password,code,current:String(values.get("current") ?? "")});
      } else if (mode === "register") {
        await register.mutateAsync({email,password});
      }
      if (mode !== "login") change("login", "Account created. If you are not redirected, sign in with your new password.");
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
            src="/ghop-emblem.png"
            alt="God’s House of Prayer Ministries emblem"
          />
          <p className="welcome-kicker">Welcome to</p>
          <h1>
            God’s House of
            <br />
            <em>Prayer</em> Ministry
          </h1>
          <p className="pastor-greeting">
            Pastor Daniel and Pastor Phiwe welcome you.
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
        <form key={mode} onSubmit={submit}>
          <p className="welcome-kicker">Ministry workspace</p>
          <h2>{titles[mode]}</h2>
          <p className="login-intro">{hints[mode]}</p>
          <label htmlFor="email">Email address</label>
          <div className="login-input">
            <Mail size={18} />
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              maxLength={254}
            />
          </div>
          {mode === "setup" && <>
            <label htmlFor="code">Private setup code</label>
            <div className="login-input"><input type="password" id="code" name="code" autoComplete="off" required /></div>
            {tech && <>
              <label htmlFor="current">Current password</label>
              <div className="login-input"><input type="password" id="current" name="current" autoComplete="current-password" required /></div>
            </>}
          </>}
          {(
            <>
              <label htmlFor="password">
                {mode === "setup" ? "New password" : "Password"}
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
                  minLength={mode === "login" ? 1 : mode === "setup" ? 12 : 8}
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
              {mode !== "login" && <small>Use at least {mode === "setup" ? 12 : 8} characters.</small>}
            </>
          )}
          {message && <p role="status">{message}</p>}
          {error && <p role="alert">{error}</p>}
          <button className="login-submit" disabled={busy}>
            {busy ? "Please wait…" : actions[mode]}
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
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => change("setup")}
                >
                  Administrator setup
                </button>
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
          {mode === "login" && <small>Forgot your password? Contact your ministry administrator. Email resets are paused.</small>}
        </form>
      </section>
    </main>
  );
}
