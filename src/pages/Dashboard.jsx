import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import BodyPins from "../components/BodyPins.jsx";
import Layout from "../components/Layout.jsx";
import ScanCard from "../components/ScanCard.jsx";
import TriageBadge from "../components/TriageBadge.jsx";
import { backupText, canLock, isLocked, lock, readBackup, unlock } from "../lib/backup.js";
import download from "../lib/download.js";
import { NOT_DELETED, NO_ROOM, addRows, deleteEverything, setKeep, useStore } from "../lib/store.js";
import { placesOf } from "../lib/places.js";
import { isoDay } from "../lib/reminder.js";
import { spotCare } from "../lib/triage.js";

const day = (iso) => new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" });

function SpotCard({ spot, scans }) {
  const latest = scans[0];
  const care = spotCare(scans);
  return (
    <Link to={`/spot/${spot.id}`} className="card-hover block overflow-hidden rounded-2xl border border-line bg-surface">
      {latest ? <img src={latest.photoUrl ?? latest.cropUrl} alt="" className="aspect-[4/3] w-full object-cover" /> : <span className="block aspect-[4/3] bg-ground" />}
      <span className="block p-4">
        <span className="block font-semibold">{spot.name}</span>
        <span className="block text-xs text-muted">
          {scans.length === 1 ? "1 photo" : `${scans.length} photos`}
          {latest && `, last ${day(latest.createdAt)}`}
        </span>
        {care && <span className="mt-2 block"><TriageBadge triage={care.level} size="sm" /></span>}
      </span>
    </Link>
  );
}

const field = "min-h-11 w-full rounded-lg border border-line bg-ground px-3 text-sm";
const plain = "min-h-11 rounded-lg border border-line px-4 text-sm font-medium hover:bg-surface";
const main = "min-h-11 rounded-lg bg-accent px-5 text-sm font-semibold text-on-accent hover:bg-accent-dark disabled:opacity-60";

/** Saving a copy: with a password, or without after being told what that means. */
function SaveCopy({ onSave, onClose }) {
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const problem = password.length < 8 ? "Use at least 8 characters." : password !== again ? "The two passwords aren't the same yet." : null;
  return (
    <form
      className="mt-3 flex max-w-md flex-col gap-3 rounded-xl border border-line bg-surface p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (problem) return;
        setBusy(true);
        await onSave(password);
        setBusy(false);
      }}
    >
      <label className="text-sm font-medium">
        Password for this file
        <input type="password" autoComplete="new-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} className={`mt-1 ${field}`} />
      </label>
      <label className="text-sm font-medium">
        The same password again
        <input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} className={`mt-1 ${field}`} />
      </label>
      <p className="text-sm text-muted" aria-live="polite">
        {(password && problem) || "Without the password nobody can open the file, and we can't recover it for you."}
      </p>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={busy || Boolean(problem)} className={main}>{busy ? "Saving…" : "Save protected copy"}</button>
        <button type="button" onClick={() => onSave(null)} className={plain}>Save without a password</button>
        <button type="button" onClick={onClose} className="min-h-11 px-3 text-sm text-muted hover:text-ink">Cancel</button>
      </div>
    </form>
  );
}

function OpenCopy({ onOpen, onClose }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="mt-3 flex max-w-md flex-col gap-3 rounded-xl border border-line bg-surface p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await onOpen(password);
        setBusy(false);
      }}
    >
      <label className="text-sm font-medium">
        This file is protected. Its password
        <input type="password" autoComplete="off" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} className={`mt-1 ${field}`} />
      </label>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={busy || !password} className={main}>{busy ? "Opening…" : "Open"}</button>
        <button type="button" onClick={onClose} className="min-h-11 px-3 text-sm text-muted hover:text-ink">Cancel</button>
      </div>
    </form>
  );
}

export default function Dashboard() {
  const { scans, spots, keep, ready, saveFailed } = useStore();
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState(null);
  const [restored, setRestored] = useState(null);
  const [saving, setSaving] = useState(false);
  const [locked, setLocked] = useState(null); // the text of a protected file waiting for its password
  const fileRef = useRef(null);
  if (!ready) return <Layout wide />;

  async function toggleKeep(next) {
    setProblem(null);
    try {
      await setKeep(next);
    } catch {
      setProblem("This browser wouldn't allow it. Private windows usually block saving.");
    }
  }

  async function removeAll() {
    setProblem(null);
    try {
      await deleteEverything();
      setConfirming(false);
    } catch {
      setProblem(NOT_DELETED);
    }
  }

  async function save(password) {
    setProblem(null);
    try {
      const text = backupText({ scans, spots });
      download(`spotscope-${isoDay(new Date())}.json`, "application/json", password ? await lock(text, password) : text);
      setSaving(false);
    } catch {
      setProblem("The copy couldn't be saved. Try again, or use another browser.");
    }
  }

  async function pick(file) {
    if (!file) return;
    setProblem(null);
    setRestored(null);
    setLocked(null);
    const text = await file.text();
    if (isLocked(text)) setLocked(text);
    else await restore(text);
  }

  async function open(password) {
    setProblem(null);
    try {
      const text = await unlock(locked, password);
      setLocked(null);
      await restore(text);
    } catch (e) {
      setProblem(e.message);
    }
  }

  async function restore(text) {
    try {
      const found = readBackup(text, { scans, spots });
      if (found.scans.length || found.spots.length) {
        await addRows(found).catch(() => {
          throw new Error("There isn't enough room for this copy, so nothing was added. Turning on Keep my scans gives more room.");
        });
      }
      const n = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
      setRestored([
        found.scans.length || found.spots.length ? `Added ${n(found.scans.length, "scan")} and ${n(found.spots.length, "spot")}.` : "Nothing new to add.",
        found.already && `${n(found.already, "scan")} ${found.already === 1 ? "was" : "were"} already here.`,
        found.unreadable && `${n(found.unreadable, "item")} couldn't be read.`,
      ].filter(Boolean).join(" "));
    } catch (e) {
      setProblem(e.message);
    }
  }

  return (
    <Layout wide>
      <h1 className="text-3xl font-bold tracking-tight">Your scans</h1>

      {scans.length === 0 && spots.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-line bg-surface px-6 py-14 text-center">
          <p className="text-lg font-semibold">Nothing here yet</p>
          <p className="mt-1 text-muted">Check a spot and it will show up here.</p>
          <Link to="/detect" className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-accent px-5 text-sm font-semibold text-on-accent hover:bg-accent-dark">
            Check a spot
          </Link>
        </div>
      ) : (
        <>
          {placesOf(scans, spots).length > 0 && <BodyPins scans={scans} spots={spots} />}
          {spots.length > 0 && (
            <section className="mt-6">
              <h2 className="text-lg font-semibold">Spots you're tracking</h2>
              <ul className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {spots.map((s) => <li key={s.id}><SpotCard spot={s} scans={scans.filter((x) => x.spotId === s.id)} /></li>)}
              </ul>
            </section>
          )}
          {scans.length > 0 && (
            <section className="mt-8">
              <h2 className="text-lg font-semibold">All scans</h2>
              <ul className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {scans.map((s) => <li key={s.id}><ScanCard scan={s} /></li>)}
              </ul>
            </section>
          )}
        </>
      )}

      <section className="mt-10 border-t border-line pt-6">
        <h2 className="text-base font-semibold">Where your scans are kept</h2>
        <label className="mt-2 flex max-w-xl cursor-pointer items-start gap-3 py-2">
          <input type="checkbox" checked={keep} onChange={(e) => toggleKeep(e.target.checked)} className="mt-1 size-5 shrink-0 accent-[#2dd4bf]" />
          <span>
            <span className="block font-medium">Keep my scans on this device</span>
            <span className="block text-sm text-muted">
              {keep
                ? "They stay in this browser until you delete them. Anyone who uses this browser can see them."
                : "Off: everything goes when you close this tab, but reopening the closed tab can bring it back. On a shared computer, use Delete everything first. Turn it on to follow a spot over weeks."}
            </span>
          </span>
        </label>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          {scans.length > 0 && (
            <button
              type="button"
              onClick={() => (canLock() ? setSaving(true) : save(null))}
              className="min-h-11 rounded-lg border border-line px-4 text-sm font-medium hover:bg-surface"
            >
              Save a copy to a file
            </button>
          )}
          <button type="button" onClick={() => fileRef.current.click()} className="min-h-11 rounded-lg border border-line px-4 text-sm font-medium hover:bg-surface">
            Add scans from a file
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            tabIndex={-1}
            aria-label="Saved copy of your scans"
            onChange={(e) => {
              pick(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
        {saving && <SaveCopy onSave={save} onClose={() => setSaving(false)} />}
        {locked && <OpenCopy onOpen={open} onClose={() => setLocked(null)} />}
        <p className="mt-2 max-w-xl text-sm text-muted">Use a file to move your scans to another device or browser. It holds your photos: without a password, anyone who has the file can see them.</p>
        {restored && <p role="status" className="mt-2 text-sm font-medium">{restored}</p>}
        {(problem || saveFailed) && (
          <p role="alert" className="mt-2 text-sm text-urgent">
            {problem ?? NO_ROOM}
          </p>
        )}
        {(scans.length > 0 || spots.length > 0) &&
          (confirming ? (
            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
              <span>Delete every scan and spot? This can't be undone.</span>
              <button type="button" onClick={removeAll} className="min-h-11 rounded-lg bg-urgent-wash px-4 font-semibold text-urgent">
                Delete everything
              </button>
              <button type="button" onClick={() => setConfirming(false)} className="min-h-11 rounded-lg border border-line px-4 font-medium">Cancel</button>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirming(true)} className="mt-1 min-h-11 text-sm text-muted underline hover:text-ink">
              Delete everything
            </button>
          ))}
      </section>
    </Layout>
  );
}
