// Shown while the model works. `progress` (0..1) is the one-off model download, when there is one.
export default function AnalysingState({ imageUrl, progress, mode }) {
  const downloading = progress != null && progress < 1;
  return (
    <div className="mx-auto flex max-w-sm flex-col items-center py-10 text-center" role="status">
      <div className="scan relative size-56 overflow-hidden rounded-2xl border border-line bg-ground">
        <img src={imageUrl} alt="" className="size-full object-cover" />
      </div>
      <h1 className="mt-6 text-xl font-semibold">{downloading ? "Getting the model ready" : "Checking your photo"}</h1>
      <p className="mt-1 text-sm text-muted">
        {downloading
          ? "An 11 MB download, only the first time. A second one for the other photo type follows after your check."
          : { device: "On this device. Your photo isn't uploaded.", server: "On the connected model server." }[mode] ??
            "Simulation: this is not a real result."}
      </p>
      {downloading && (
        <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-routine-wash">
          <span className="block h-full rounded-full bg-accent" style={{ width: `${progress * 100}%` }} />
        </div>
      )}
    </div>
  );
}
