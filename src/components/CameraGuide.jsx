import { useEffect, useRef, useState } from "react";
import { NO_VIEW, RING, frameHint, framing } from "../lib/framing.js";
import { aimOnDevice } from "../lib/onDevice.js";

export const cameraAvailable = () => Boolean(navigator.mediaDevices?.getUserMedia);
/** Phones and tablets, where a web page can also open the camera app. */
export const onTouch = () => matchMedia("(pointer: coarse)").matches;

const LOOK = 448; // pixels per side checked while aiming
const EVERY = 350; // ms between checks
const REST = 400; // ms between two looks by the model, so the phone stays cool
const PATIENCE = 8000; // ms of trying before the photo may be taken anyway

/**
 * Full-screen camera with hints about light, focus and distance. The circle is the photo, the small ring in it is for the spot.
 * previous: an earlier photo of the same spot, shown faintly so the new one can be lined up.
 * onCameraApp: opens the phone's own camera app instead, offered until the picture is there.
 * live: the model is on this device and may look at frames too, for the distance.
 * The shutter waits until nothing needs fixing. After a while it can be pressed anyway: the checks are
 * sometimes wrong, and the photo is checked again with the result.
 */
export default function CameraGuide({ previous, onPhoto, onClose, onCameraApp, live = false }) {
  const dialog = useRef(null);
  const video = useRef(null);
  const stream = useRef(null);
  const [state, setState] = useState("starting"); // starting | live | failed
  const [problem, setProblem] = useState("");
  const [hint, setHint] = useState(null);
  const [ghost, setGhost] = useState(Boolean(previous));
  const [light, setLight] = useState(null); // null: this camera has no light to switch
  const model = useRef(live); // known only a moment after the page opens
  useEffect(() => {
    model.current = live;
  }, [live]);
  const lamp = useRef(null);
  useEffect(() => {
    lamp.current = light;
  }, [light]);
  const [waited, setWaited] = useState(false);
  const [size, setSize] = useState([1440, 1440]); // of the camera's picture; it swaps when the phone is turned
  const { zoom, circle } = framing(...size);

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
    let seen = null; // the model's last view of a frame, NO_VIEW if it can't look
    let looking = false;
    let began = 0;
    function lookToo(frame) {
      if (looking || !model.current) return;
      looking = true;
      aimOnDevice(frame, LOOK)
        .then((v) => { seen = v; }, () => { seen = NO_VIEW; })
        .finally(() => setTimeout(() => { looking = false; }, REST));
    }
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
        setSize((s) => (s[0] === v.videoWidth && s[1] === v.videoHeight ? s : [v.videoWidth, v.videoHeight]));
        const { side, x, y } = framing(v.videoWidth, v.videoHeight);
        ctx.drawImage(v, x, y, side, side, 0, 0, LOOK, LOOK);
        const frame = ctx.getImageData(0, 0, LOOK, LOOK).data;
        const next = frameHint(frame, LOOK, LOOK, { seen: model.current ? seen : NO_VIEW, light: lamp.current === false ? "off" : null });
        lookToo(frame);
        began ||= performance.now();
        if (performance.now() - began > PATIENCE) setWaited(true);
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
    const { side, x, y } = framing(v.videoWidth, v.videoHeight);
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
            <p aria-live="polite" className={`min-h-6 text-center font-medium ${hint && (!hint.ok || hint.advice) ? "text-prompt" : "text-ink"}`}>
              {state === "starting" ? "Starting the camera…" : (hint?.text ?? "Put the spot in the small ring.")}
            </p>
            <div className="relative aspect-square w-full max-w-[min(100%,62dvh,100dvh-13rem)] shrink-0 overflow-hidden rounded-2xl bg-surface">
              <video ref={video} playsInline muted className="absolute inset-0 size-full object-cover" style={{ transform: `scale(${zoom})` }} />
              <span
                aria-hidden="true"
                data-photo
                className={`absolute left-1/2 top-1/2 aspect-square -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full shadow-[0_0_0_100vmax_rgb(5_7_10/0.7)] outline-2 ${hint?.ok && !hint.advice ? "outline-accent" : "outline-white/80"}`}
                style={{ width: `${circle * 100}%` }}
              >
                {ghost && previous && <img src={previous} alt="" className="absolute inset-0 size-full object-cover opacity-35" />}
                <span className="absolute left-1/2 top-1/2 aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-white/80" style={{ width: `${RING * 100}%` }} />
              </span>
            </div>
            <p className="text-center text-sm text-muted">Spot in the small ring. The photo is cut to the big circle.</p>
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
            <button type="button" onClick={take} disabled={!hint?.ok} className="min-h-14 rounded-full bg-accent px-7 font-semibold text-on-accent hover:bg-accent-dark disabled:bg-surface disabled:text-muted disabled:ring-1 disabled:ring-line">Take photo</button>
          )}
          {state === "live" && waited && hint && !hint.ok && <button type="button" className={button} onClick={take}>Take it anyway</button>}
          {light !== null && <button type="button" aria-pressed={light} className={button} onClick={toggleLight}>{light ? "Light off" : "Light on"}</button>}
          {previous && state === "live" && (
            <button type="button" aria-pressed={ghost} className={button} onClick={() => setGhost(!ghost)}>{ghost ? "Hide last photo" : "Show last photo"}</button>
          )}
        </div>
      </div>
    </dialog>
  );
}
