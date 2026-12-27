import { useEffect, useRef, useState } from "react";
import { CIRCLE, centreSquare, frameHint } from "../lib/framing.js";

export const cameraAvailable = () => Boolean(navigator.mediaDevices?.getUserMedia);
/** Phones and tablets, where a web page can also open the camera app. */
export const onTouch = () => matchMedia("(pointer: coarse)").matches;

const LOOK = 448; // pixels per side checked while aiming
const EVERY = 350; // ms between checks

/**
 * Full-screen camera with a circle to fit the spot in and hints about light and focus.
 * previous: an earlier photo of the same spot, shown faintly so the new one can be lined up.
 * onCameraApp: opens the phone's own camera app instead, offered until the picture is there.
 * The hints never block the shutter: the photo is checked again with the result.
 */
export default function CameraGuide({ previous, onPhoto, onClose, onCameraApp }) {
  const dialog = useRef(null);
  const video = useRef(null);
  const stream = useRef(null);
  const [state, setState] = useState("starting"); // starting | live | failed
  const [problem, setProblem] = useState("");
  const [hint, setHint] = useState(null);
  const [ghost, setGhost] = useState(Boolean(previous));
  const [light, setLight] = useState(null); // null: this camera has no light to switch

  useEffect(() => {
    let alive = true;
    let timer = 0;
    const box = dialog.current;
    if (!box.open) box.showModal();
    const canvas = document.createElement("canvas");
    canvas.width = LOOK;
    canvas.height = LOOK;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    let last = null;
    const fail = (text) => {
      if (!alive) return;
      setProblem(text);
      setState("failed");
    };

    function check() {
      const v = video.current;
      if (!alive || stream.current?.getVideoTracks()[0]?.readyState === "ended") return;
      if (v?.videoWidth > 64) {
        setState("live"); // there is a picture to take
        const { side, x, y } = centreSquare(v.videoWidth, v.videoHeight);
        ctx.drawImage(v, x, y, side, side, 0, 0, LOOK, LOOK);
        const next = frameHint(ctx.getImageData(0, 0, LOOK, LOOK).data, LOOK, LOOK);
        if (last?.text === next.text) setHint((h) => (h?.text === next.text ? h : next)); // twice in a row, so it doesn't flicker
        last = next;
      }
      timer = setTimeout(check, EVERY);
    }

    navigator.mediaDevices
      .getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1440 } } })
      .then((s) => {
        if (!alive) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream.current = s;
        video.current.srcObject = s;
        video.current.play().catch(() => {});
        const track = s.getVideoTracks()[0];
        track.addEventListener("ended", () => alive && fail("The camera stopped. Another app may be using it."));
        if (track.getCapabilities?.().torch) setLight(false);
        check();
      })
      .catch((e) => {
        fail(
          e?.name === "NotAllowedError" ? "The camera is blocked for this site. Allow it in the browser's settings, or choose a photo instead."
            : e?.name === "NotFoundError" ? "No camera was found. Choose a photo instead."
              : "The camera could not be started. Choose a photo instead.",
        );
      });

    return () => {
      alive = false;
      clearTimeout(timer);
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
    };
  }, []);

  function close() {
    dialog.current.close(); // gives the focus back to the button that opened it
    onClose(); // now, not when the browser gets round to its close event
  }

  function take() {
    const v = video.current;
    const { side, x, y } = centreSquare(v.videoWidth, v.videoHeight);
    const canvas = document.createElement("canvas");
    canvas.width = side;
    canvas.height = side;
    canvas.getContext("2d").drawImage(v, x, y, side, side, 0, 0, side, side);
    canvas.toBlob((blob) => blob && onPhoto(new File([blob], "spot.jpg", { type: "image/jpeg" })), "image/jpeg", 0.95);
  }

  async function toggleLight() {
    const next = !light;
    try {
      await stream.current.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: next }] });
      setLight(next);
    } catch {
      setLight(null);
    }
  }

  const button = "min-h-11 rounded-full px-4 text-sm font-medium text-ink ring-1 ring-line hover:bg-surface";
  return (
    <dialog ref={dialog} onClose={onClose} aria-label="Camera" className="m-0 h-dvh max-h-none w-screen max-w-none bg-ground p-0 text-ink backdrop:bg-ground">
      <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center gap-4 p-4">
        {state === "failed" ? (
          <p role="alert" className="max-w-sm text-center">{problem}</p>
        ) : (
          <>
            <p aria-live="polite" className={`min-h-6 text-center font-medium ${hint && !hint.ok ? "text-prompt" : "text-ink"}`}>
              {state === "starting" ? "Starting the camera…" : (hint?.text ?? "Put the spot inside the circle, with skin all round it.")}
            </p>
            <div className="relative aspect-square w-full max-w-[min(100%,62dvh)] overflow-hidden rounded-2xl bg-surface">
              <video ref={video} playsInline muted className="absolute inset-0 size-full object-cover" />
              {ghost && previous && <img src={previous} alt="" className="absolute inset-0 size-full object-cover opacity-35" />}
              <span
                aria-hidden="true"
                className={`absolute left-1/2 top-1/2 aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full border-2 shadow-[0_0_0_100vmax_rgb(5_7_10/0.45)] ${hint?.ok ? "border-accent" : "border-white/80"}`}
                style={{ width: `${CIRCLE * 100}%` }}
              />
            </div>
          </>
        )}
        <div className="flex w-full max-w-md flex-wrap items-center justify-center gap-3">
          <button type="button" className={button} onClick={close}>{state === "failed" ? "Back" : "Cancel"}</button>
          {state !== "live" && onTouch() && (
            <button
              type="button"
              onClick={() => {
                close(); // first: while the dialog is open, nothing outside it can be pressed
                onCameraApp();
              }}
              className="min-h-14 rounded-full bg-accent px-7 font-semibold text-on-accent hover:bg-accent-dark"
            >
              Open the camera app
            </button>
          )}
          {state === "live" && (
            <button type="button" onClick={take} className="min-h-14 rounded-full bg-accent px-7 font-semibold text-on-accent hover:bg-accent-dark">Take photo</button>
          )}
          {light !== null && <button type="button" aria-pressed={light} className={button} onClick={toggleLight}>{light ? "Light off" : "Light on"}</button>}
          {previous && state === "live" && (
            <button type="button" aria-pressed={ghost} className={button} onClick={() => setGhost(!ghost)}>{ghost ? "Hide last photo" : "Show last photo"}</button>
          )}
        </div>
      </div>
    </dialog>
  );
}
