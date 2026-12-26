import { Component, useEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";
import { titleFor } from "../lib/pageTitle.js";
import { BASE } from "../lib/base.js";

/** On every page change: a title of its own, start at the top, and tell screen readers. */
export default function PageChange({ children }) {
  const { pathname } = useLocation();
  const how = useNavigationType();
  const before = useRef(pathname);

  useEffect(() => {
    document.title = titleFor(pathname);
    if (before.current === pathname) return;
    before.current = pathname;
    if (how !== "POP") window.scrollTo(0, 0); // Back and Forward return to where you were
    const main = document.querySelector("main");
    main?.setAttribute("tabindex", "-1");
    main?.focus({ preventScroll: true });
  }, [pathname, how]);

  return <Catch key={pathname}>{children}</Catch>;
}

/** A fault on one page shows a way on instead of a blank screen. */
class Catch extends Component {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="mx-auto max-w-xl px-4 py-24">
        <h1 className="text-2xl font-bold">Something went wrong on this page</h1>
        <p className="mt-2 text-muted">Your saved scans aren't affected. If a spot worries you, don't wait for the app: see a doctor.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" onClick={() => window.location.reload()} className="min-h-11 rounded-lg bg-accent px-5 text-sm font-semibold text-on-accent hover:bg-accent-dark">Try again</button>
          <a href={`${BASE}dashboard`} className="flex min-h-11 items-center rounded-lg border border-line px-4 text-sm font-medium hover:bg-surface">Your scans</a>
        </div>
      </main>
    );
  }
}
