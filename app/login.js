"use client";
import { useState, useEffect } from "react";
import {
  AudioLines,
  ArrowRight,
  UserRound,
  LockKeyhole,
  Eye,
  EyeOff,
  Pause,
  Play,
  LoaderCircle,
} from "lucide-react";
import Studio from "./studio";
import "./login.css";

export async function request(url, method = "GET", body, owner) {
  const response = await fetch(url, {
    method,
    body,
    cache: "no-store",
    headers: {
      "x-callsaar": "1",
      ...(owner ? { "x-owner": owner } : {}),
      ...(typeof body === "string"
        ? { "content-type": "application/json" }
        : {}),
    },
  });
  const result = await response.json();
  if (!response.ok)
    throw Error(result.error || "Request failed. Please retry.");
  return result;
}
export function Gate({ children }) {
  const [profile, setProfile] = useState();
  const [error, setError] = useState("");
  function changeAccount(next) {
    setProfile(next);
    const channel = new BroadcastChannel("callsaar-session");
    channel.postMessage("changed");
    channel.close();
  }
  useEffect(() => {
    const channel = new BroadcastChannel("callsaar-session");
    let active = true;
    function refresh() {
      request("/api/account")
        .then((r) => {
          if (active) setProfile(r.user);
        })
        .catch(() =>
          setError("Could not connect to CallSaar. Refresh to retry."),
        );
    }
    refresh();
    channel.onmessage = refresh;
    return () => {
      active = false;
      channel.close();
    };
  }, []);
  if (profile === undefined)
    return (
      <div className="min-h-screen grid place-items-center">
        {error || <LoaderCircle className="animate-spin" />}
      </div>
    );
  if (profile)
    return children(profile, async () => {
      await request("/api/account", "DELETE");
      changeAccount(null);
    });
  return <Login enter={changeAccount} />;
}
function Login({ enter }) {
  const [register, switchMode] = useState(false),
    [visible, reveal] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [paused, pause] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const { user } = await request(
        "/api/account",
        "POST",
        JSON.stringify({ ...data, register }),
      );
      enter(user);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  return (
    <main className="login">
      <div className={"studio" + (paused ? " paused" : "")}>
        <div className="brand">
          <span>
            <AudioLines />
          </span>
          CallSaar
        </div>
        <button
          className="motion"
          aria-label={paused ? "Play animation" : "Pause animation"}
          onClick={() => pause(!paused)}
        >
          {paused ? <Play /> : <Pause />}
        </button>
        <Studio />
        <div className="slogan">
          <h2>
            Your calls, <em>on replay.</em>
          </h2>
          <p>
            Keep every recording, summary and next step
            <br /> together in your private library.
          </p>
        </div>
      </div>
      <div className="entry">
        <form onSubmit={submit}>
          <h1>
            {register ? "Create account" : "Welcome back"}
            <b>.</b>
          </h1>
          <p>
            {register
              ? "Choose a username for your private library."
              : "Sign in to your CallSaar account."}
          </p>
          <label htmlFor="name">Username</label>
          <div className="field">
            <UserRound />
            <input
              id="name"
              autoComplete="username"
              name="name"
              placeholder="Enter your username"
              minLength={3}
              maxLength={40}
              required
            />
          </div>
          <label htmlFor="password">Password</label>
          <div className="field">
            <LockKeyhole />
            <input
              id="password"
              key={String(register)}
              name="password"
              autoComplete={register ? "new-password" : "current-password"}
              type={visible ? "text" : "password"}
              minLength={12}
              maxLength={256}
              placeholder={
                register ? "At least 12 characters" : "Enter your password"
              }
              required
            />
            <button
              type="button"
              aria-label={visible ? "Hide password" : "Show password"}
              onClick={() => reveal(!visible)}
            >
              {visible ? <EyeOff /> : <Eye />}
            </button>
          </div>
          {register && (
            <small>Keep your password safe. Email recovery isn’t set up.</small>
          )}
          {error && (
            <div role="alert" className="error">
              {error}
            </div>
          )}
          <button className="primary" disabled={busy}>
            {busy ? (
              <LoaderCircle className="animate-spin" />
            ) : (
              <>
                {register ? "Create account" : "Sign in"}
                <ArrowRight />
              </>
            )}
          </button>
          <div className="flip">
            {register ? "Already have an account?" : "New to CallSaar?"}{" "}
            <button
              className="link"
              type="button"
              disabled={busy}
              onClick={() => {
                switchMode(!register);
                reveal(false);
                setError("");
              }}
            >
              {register ? "Sign in" : "Create account"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
