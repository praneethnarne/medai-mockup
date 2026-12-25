import { useState } from "react";
import { Link } from "react-router-dom";
import BodyPins from "../components/BodyPins.jsx";
import Layout from "../components/Layout.jsx";
import ScanCard from "../components/ScanCard.jsx";
import { NO_ROOM, deleteEverything, setKeep, useStore } from "../lib/store.js";
import { placesOf } from "../lib/places.js";

const day = (iso) => new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" });

function SpotCard({ spot, scans }) {
  const latest = scans[0];
  return (
    <Link to={`/spot/${spot.id}`} className="card-hover block overflow-hidden rounded-2xl border border-line bg-surface">
      {latest ? <img src={latest.photoUrl ?? latest.cropUrl} alt="" className="aspect-[4/3] w-full object-cover" /> : <span className="block aspect-[4/3] bg-ground" />}
      <span className="block p-4">
        <span className="block font-semibold">{spot.name}</span>
        <span className="block text-xs text-muted">
          {scans.length === 1 ? "1 photo" : `${scans.length} photos`}
          {latest && `, last ${day(latest.createdAt)}`}
        </span>
      </span>
    </Link>
  );
}

export default function Dashboard() {
  const { scans, spots, keep, ready, saveFailed } = useStore();
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState(null);
  if (!ready) return <Layout wide />;

  async function toggleKeep(next) {
    setProblem(null);
    try {
      await setKeep(next);
    } catch {
      setProblem("This browser wouldn't allow it. Private windows usually block saving.");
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
                : "Off: everything is deleted when you close this tab. Turn it on to follow a spot over weeks."}
            </span>
          </span>
        </label>
        {(problem || saveFailed) && (
          <p role="alert" className="mt-2 text-sm text-urgent">
            {problem ?? NO_ROOM}
          </p>
        )}
        {(scans.length > 0 || spots.length > 0) &&
          (confirming ? (
            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
              <span>Delete every scan and spot? This can't be undone.</span>
              <button type="button" onClick={async () => { await deleteEverything(); setConfirming(false); }} className="min-h-11 rounded-lg bg-urgent-wash px-4 font-semibold text-urgent">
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
