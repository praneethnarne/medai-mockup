import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Layout from "../components/Layout.jsx";
import BodyMap from "../components/BodyMap.jsx";
import CompareSlider from "../components/CompareSlider.jsx";
import ScanCard from "../components/ScanCard.jsx";
import Section from "../components/Section.jsx";
import TriageBadge from "../components/TriageBadge.jsx";
import { REGIONS } from "../data/bodyRegions.js";
import { NOT_DELETED, deleteSpot, placeSpot, renameSpot, useStore } from "../lib/store.js";
import download from "../lib/download.js";
import { monthAfter, reminderFile } from "../lib/reminder.js";
import { spotCare } from "../lib/triage.js";

const photoOf = (s) => s.photoUrl ?? s.cropUrl;
const label = (s) => new Date(s.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

export default function Spot() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { spots, scans, keep, ready } = useStore();
  const spot = spots.find((s) => s.id === id);
  const mine = scans.filter((s) => s.spotId === id && photoOf(s)); // newest first
  const [firstId, setFirst] = useState(null);
  const [stuck, setStuck] = useState(false);
  const [secondId, setSecond] = useState(null);

  const [place, setPlace] = useState(null); // { region, point } while choosing where it is

  const care = spotCare(mine);
  // Waiting a month is only ever suggested when no photo of this spot led to "see a doctor".
  const canWait = care?.level === "routine";
  const next = mine[0] && monthAfter(mine[0].createdAt);
  const due = next && next <= new Date();

  if (!ready) return <Layout />;
  if (!spot) {
    return (
      <Layout>
        <h1 className="text-2xl font-bold">You're not tracking this spot</h1>
        <Link to="/dashboard" className="mt-4 inline-block font-medium text-accent-dark underline">Your scans</Link>
      </Layout>
    );
  }

  const before = mine.find((s) => s.id === firstId) ?? mine[mine.length - 1];
  const after = mine.find((s) => s.id === secondId) ?? mine[0];

  const picker = (name, value, onChange) => (
    <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-muted">
      {name}
      <select value={value} onChange={(e) => onChange(e.target.value)} className="min-h-11 w-full rounded-lg border border-line bg-ground px-3 text-sm text-ink">
        {mine.map((s, i) => <option key={s.id} value={s.id}>{label(s)} (photo {mine.length - i})</option>)}
      </select>
    </label>
  );

  return (
    <Layout>
      <Link to="/dashboard" className="text-sm font-medium text-accent-dark hover:underline">Your scans</Link>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 flex-1 basis-60">
          <h1 className="sr-only">{spot.name}</h1>
          <input
            aria-label="Name of this spot"
            defaultValue={spot.name}
            key={spot.name}
            onBlur={(e) => {
              const name = e.target.value.trim();
              if (name && name !== spot.name) renameSpot(spot, name);
              else e.target.value = spot.name;
            }}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            className="w-full rounded-md bg-transparent text-3xl font-bold tracking-tight"
          />
          <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted">
            {REGIONS[spot.region]?.label !== spot.name && (REGIONS[spot.region]?.label ?? "Place not recorded")}
            {!place && (
              <button type="button" onClick={() => setPlace({ region: spot.region, point: spot.point })} className="min-h-11 font-medium text-accent-dark hover:underline">
                {spot.region ? "Change the place" : "Add the place"}
              </button>
            )}
          </p>
          {care && (
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
              <TriageBadge triage={care.level} size="sm" />
              {care.from !== mine[0] && <span className="text-sm text-muted">From an earlier photo. A milder answer since then doesn't cancel it.</span>}
            </div>
          )}
        </div>
        <Link to={`/detect?spot=${spot.id}`} className="flex min-h-11 items-center rounded-lg bg-accent px-5 text-sm font-semibold text-on-accent hover:bg-accent-dark">
          Add a new photo
        </Link>
      </div>

      {!keep && (
        <p className="mt-5 rounded-xl border border-prompt/30 bg-prompt-wash px-4 py-3 text-sm">
          <span className="font-semibold text-prompt">These photos are deleted when you close this tab.</span>{" "}
          To follow this spot over time, turn on <Link to="/dashboard" className="underline">Keep my scans on this device</Link>.
        </p>
      )}

      <div className="mt-5 flex flex-col gap-5">
        {place && (
          <Section title="Where is it?">
            <BodyMap value={place.region} point={place.point} onChange={(region, point) => setPlace({ region, point })} />
            <div className="mt-4 flex justify-center gap-3">
              <button
                type="button"
                disabled={!place.region}
                onClick={async () => {
                  await placeSpot(spot.id, place.region, place.point ?? null);
                  setPlace(null);
                }}
                className="min-h-11 rounded-lg bg-accent px-5 text-sm font-semibold text-on-accent hover:bg-accent-dark disabled:bg-routine-wash disabled:text-muted"
              >
                Save the place
              </button>
              <button type="button" onClick={() => setPlace(null)} className="min-h-11 rounded-lg border border-line px-4 text-sm font-medium hover:bg-ground">Cancel</button>
            </div>
          </Section>
        )}
        {mine.length >= 2 ? (
          <Section title="Has it changed?" why="Look for a new shape, new colours, a ragged edge, or growth. Any of those means see a doctor.">
            <div className="mx-auto max-w-lg">
              <CompareSlider before={photoOf(before)} after={photoOf(after)} beforeLabel={label(before)} afterLabel={label(after)} />
              <div className="mt-4 flex gap-3">
                {picker("Left", before.id, setFirst)}
                {picker("Right", after.id, setSecond)}
              </div>
            </div>
            <p className="mt-4 text-sm text-muted">
              You are the judge here: the model scores each photo by itself and can't measure change. Different light or distance can also make a spot look different.
            </p>
          </Section>
        ) : (
          <Section
            title={!canWait ? "Show this spot to a doctor first" : due ? "Time for another photo" : "Take another photo in about a month"}
            why={canWait ? "With two photos you can slide between them and see what has changed." : "Another photo can't replace that. New photos here only help you show what has changed."}
          >
            {canWait && <p className="text-sm text-muted">If it is growing, bleeding or changing now, don't wait for the next photo. See a doctor.</p>}
          </Section>
        )}

        {canWait && (!due || mine.length > 1) && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-5 py-4 sm:px-6">
            <p className="min-w-0 flex-1 basis-60 text-sm">
              {due ? "It's been over a month since the last photo. Time for a new one." : <>Next photo: <span className="font-semibold">{next.toLocaleDateString(undefined, { day: "numeric", month: "long" })}</span></>}
            </p>
            {!due && (
              <button
                type="button"
                onClick={() => download("spotscope-reminder.ics", "text/calendar", reminderFile(spot.id, next))}
                className="min-h-11 rounded-lg border border-line px-4 text-sm font-medium hover:bg-ground"
              >
                Add to my calendar
              </button>
            )}
          </div>
        )}

        <section>
          <h2 className="text-lg font-semibold">Photos</h2>
          <ul className="mt-3 grid gap-4 sm:grid-cols-2">{mine.map((s) => <li key={s.id}><ScanCard scan={s} /></li>)}</ul>
        </section>
        <button
          type="button"
          onClick={async () => {
            try {
              await deleteSpot(spot.id);
              navigate("/dashboard", { replace: true });
            } catch {
              setStuck(true);
            }
          }}
          className="min-h-11 self-start text-sm text-muted underline hover:text-ink"
        >
          Stop tracking (keeps the photos in your scans)
        </button>
        {stuck && <p role="alert" className="text-sm text-urgent">{NOT_DELETED}</p>}
      </div>
    </Layout>
  );
}
