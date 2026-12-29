import { Link } from "react-router-dom";
import Layout from "../components/Layout.jsx";
import { Bar, Dots, GROUPS, SKIN } from "../components/Figures.jsx";
import Section from "../components/Section.jsx";
import e from "../data/evaluation.json";

const pct = (v) => `${Math.round(v * 100)}%`;
const range = ([a, b]) => `${Math.round(a * 100)} to ${Math.round(b * 100)}%`;
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const p = e.phone;
const bar = e.harmlessBar;
const b = e.biopsied;
const o = e.otherClinics;

const kind = (type) => {
  const t = e.cancerTypes.find((c) => c.type === type);
  return `${t.flagged} of ${t.n}`;
};

const melanomas = e.cancerTypes.find((c) => c.type === "melanoma");

export default function About() {
  const missed = p.confusion[p.groups.indexOf("malignant")][p.groups.indexOf("benign")];
  const cancers = p.confusion[p.groups.indexOf("malignant")].reduce((a, b) => a + b, 0);
  return (
    <Layout>
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">How accurate is it?</h1>
      <p className="mt-3 max-w-2xl text-lg text-muted">
        On {p.n} new phone photos from the same source it learned from, it picked the right risk group {pct(p.accuracy)} of the time. It called {missed} of {cancers} cancers
        harmless. That is why it can't replace a doctor.
      </p>
      <p className="mt-3 max-w-2xl text-lg font-medium">
        On photos from other clinics it does worse: it called {o.melanomas.harmless} of {o.melanomas.n} melanomas harmless.
      </p>
      <div className="mt-2 flex flex-wrap gap-x-8">
        <Link to="/inside" className="inline-flex min-h-11 items-center font-medium text-accent-dark hover:underline">See how it works, step by step in 3D</Link>
        <Link to="/present" className="inline-flex min-h-11 items-center font-medium text-accent-dark hover:underline">Show it as a talk</Link>
      </div>

      <div className="mt-8 flex flex-col gap-5">
        <Section title="Every test photo, one dot each" why="The colour is what the model called it. All one colour would be perfect.">
          <ul className="mb-5 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
            {["malignant", "indeterminate", "benign"].map((g) => (
              <li key={g} className="flex items-center gap-2"><span className={`size-2.5 rounded-full ${GROUPS[g][1]}`} />{GROUPS[g][0]}</li>
            ))}
          </ul>
          <div className="flex flex-col gap-6">
            <Dots truth="malignant" />
            <Dots truth="indeterminate" />
            <Dots truth="benign" />
          </div>
        </Section>

        <Section title="It says when it isn't sure">
          <p className="max-w-2xl text-muted">
            Below a score of {pct(p.threshold)} it gives no answer and sends you to a doctor. To say harmless it needs {pct(bar.bar)}, because a wrong harmless is the
            worst mistake it can make. In the test it answered {pct(p.answered)} of photos.
            Counting those referrals, {pct(p.malignantCaughtOrReferred)} of cancers were either flagged or sent to a doctor.
            The dots above show its best guess for every photo, before these limits.
          </p>
          <p className="mt-3 max-w-2xl text-muted">
            Before it says harmless about a phone photo, it also looks at the middle of the photo again, as if from nearer. If that looks like a cancer or pre-cancer, it says it isn't sure.
          </p>
          <p className="mt-3 max-w-2xl text-muted">
            The stricter rule has a price. On {bar.validation.nPhotos} photos kept for setting such limits, cancers called harmless fell from {bar.validation.before.cancers} to{" "}
            {bar.validation.after.cancers} of {bar.validation.nCancers}, and harmless spots sent to a doctor rose from {bar.validation.before.sent} to {bar.validation.after.sent} of{" "}
            {bar.validation.nHarmless}. On the test photos those went from {bar.test.before.cancers} to {bar.test.after.cancers} of {bar.test.nCancers}, and from{" "}
            {bar.test.before.sent} to {bar.test.after.sent} of {bar.test.nHarmless}.
          </p>
        </Section>

        <Section title="A second photo can get a different answer">
          <p className="max-w-2xl text-muted">
            We altered each test photo slightly, as if it had been taken again: a bit closer, turned, lighter or darker. The answer changed {pct(e.retake.changed)} of the time,
            but went between harmless and cancer in only {e.retake.swapped} of {e.retake.retakes.toLocaleString()} tries. Real photos differ more.
            If two photos disagree, go by the more serious answer.
          </p>
        </Section>

        <Section title="It can miss a melanoma">
          <p className="mb-3 max-w-2xl">
            On {o.n.toLocaleString()} close-up photos from other clinics, with all three rules above, it called {o.melanomas.harmless} of {o.melanomas.n} melanomas harmless and wasn't sure about{" "}
            {o.melanomas.unsure}. Of all {o.cancers.n.toLocaleString()} cancers it called {o.cancers.harmless} harmless. Nearly all those spots had looked suspicious enough for a biopsy, so they are harder than everyday ones.
          </p>
          <p className="mb-3 max-w-2xl text-muted">
            Those photos were kept aside for one final check. The {pct(bar.bar)} needed to say harmless was chosen on {o.chosenOn.n.toLocaleString()} others from the same collection: with 80% it called{" "}
            {o.chosenOn.before} of {o.chosenOn.melanomas} melanomas harmless there, now {o.chosenOn.after}.
          </p>
          <p className="max-w-2xl text-muted">
            On photos from its own source it flagged {kind("basal_cell_carcinoma")} basal cell carcinomas, {kind("squamous_cell_carcinoma")} squamous cell carcinomas and {kind("melanoma")} melanomas.
            But {melanomas.n} melanomas are too few to judge by. Five test models trained the same way called {e.melanomaFolds.calledHarmless} of {e.melanomaFolds.n} melanomas harmless, {e.melanomaFolds.saidSo} of them without saying they were unsure (counted before the stricter rule above). A mole that is new, changing or unlike your others needs a doctor, whatever this says.
          </p>
        </Section>

        <Section title="It misses more cancers on darker skin" why="Measured on photos from online skin atlases, which are much harder than phone photos of one spot.">
          <div className="flex max-w-xl flex-col gap-4">
            {e.skinTone.map((s) => <Bar key={s.group} label={SKIN[s.group]} value={s.malignantRecall} note={`Share of ${s.nMalignant} cancers it flagged as cancer`} />)}
          </div>
          <p className="mt-4 max-w-2xl text-sm text-muted">
            Its training photos were mostly of lighter skin. If your skin is darker, trust a "harmless" result even less.
          </p>
        </Section>

        <Section title="What it can't do">
          <ul className="flex max-w-2xl list-disc flex-col gap-2 ps-5 text-muted">
            <li>Judge anything but single skin spots. Rashes, wounds, bites and infections are outside what it knows.</li>
            <li>Always tell a phone photo from a clinic skin magnifier photo. Sent with the wrong setting, it noticed {e.wrongSetting.clinic.noticed.toLocaleString()} of {e.wrongSetting.clinic.n.toLocaleString()} clinic photos and {e.wrongSetting.phone.noticed} of {e.wrongSetting.phone.n} phone photos, but only {e.wrongSetting.elsewhere.noticed} of {e.wrongSetting.elsewhere.n} clinic photos from another source. Unnoticed, the wrong setting can make a cancer look harmless.</li>
            <li>Always spot a photo that isn't skin. It caught {pct(e.skinCheck.texturesRejected)} of {e.skinCheck.nTextures.toLocaleString()} texture pictures it had never seen, but everyday objects and scenes are less tested and some get through. It also wrongly doubts real skin: {pct(e.skinCheck.wronglyDoubted["I-II"])} of photos of lighter skin and {pct(e.skinCheck.wronglyDoubted["V-VI"])} of darker skin. That is why it only adds a caution and never hides the result.</li>
            <li>Reliably pick out pre-cancer. Of the {b.preCancers} test pre-cancers proven by biopsy it recognised {b.preCancersCalled.indeterminate}. It called {b.preCancersCalled.malignant} cancer, which still means seeing a doctor, and {b.preCancersCalled.benign} harmless. That is too few photos to be sure. All {b.cancers} test cancers were proven by biopsy, but experts judged {p.n - b.n} of the other {p.n - b.cancers} photos without one.</li>
            <li>Tell whether a spot has changed. Comparing photos over time is up to you and your doctor.</li>
            <li>Diagnose. Only a doctor can, often with a biopsy.</li>
          </ul>
        </Section>

        <Section title="For the technically minded">
          <dl className="grid max-w-2xl gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
            {[
              ["Model", "EfficientNet-B0, pretrained on HAM10000, fine-tuned on PAD-UFES-20"],
              ["Test accuracy", `${pct(p.accuracy)} (95% interval ${range(p.accuracyCi)})`],
              ["Macro F1", p.macroF1.toFixed(3)],
              ["Cancer recall", `${pct(p.malignantRecall)} (95% interval ${range(p.malignantRecallCi)})`],
              ["Cancer precision", pct(p.malignantPrecision)],
              [`5-fold check, ${e.crossValidation.n.toLocaleString()} photos`, `Accuracy ${pct(mean(e.crossValidation.accuracy))}, cancer recall ${pct(mean(e.crossValidation.malignantRecall))}`],
              ["In your browser", `${e.browser[0].mb.toFixed(1)} MB download, same lesion type as the original on ${e.browserCheck.sameTopType} of ${e.browserCheck.photos} photos in Chrome and ${e.safariCheck.sameTopType} in Safari, which reads JPEG colours slightly differently. Safari caught ${e.safariCheck.phoneTest.safari.cancersFlagged} of ${e.safariCheck.phoneTest.cancers} test cancers, the original ${e.safariCheck.phoneTest.python.cancersFlagged}`],
              ["Heatmap", "Grad-CAM on the last convolutional layer"],
            ].map(([k, v]) => <div key={k}><dt className="text-muted">{k}</dt><dd className="mt-0.5">{v}</dd></div>)}
          </dl>
        </Section>

        <Section title="Where the photos came from">
          <p className="max-w-2xl text-sm text-muted">
            Phone photos, including the examples on this site: PAD-UFES-20, Federal University of Espírito Santo (CC BY). Dermatoscope
            photos: HAM10000 (CC BY-NC). Photos from other clinics, used only to test: MILK10k (CC BY-NC). The example photos were resized, and the front page adds the model's heatmap.
          </p>
        </Section>
      </div>

      <Link to="/detect" className="mt-8 inline-flex min-h-12 items-center rounded-lg bg-accent px-6 font-semibold text-on-accent hover:bg-accent-dark">Check a spot</Link>
    </Layout>
  );
}
