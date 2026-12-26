import { Link, NavLink } from "react-router-dom";
import Logo from "./Logo.jsx";
import DemoBadge from "./DemoBadge.jsx";
import FooterNote from "./FooterNote.jsx";

const navItems = [
  { to: "/dashboard", label: "Your scans", short: "Scans" },
  { to: "/cases", label: "Real cases", short: "Cases" },
  { to: "/about", label: "Accuracy" },
];

/** full: the page lays itself out from edge to edge, under the header. */
export default function Layout({ children, wide = false, full = false }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="print:hidden sticky top-0 z-10 border-b border-line bg-surface/85 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-x-1 gap-y-2 max-[359px]:flex-wrap px-3 sm:gap-x-6 py-3 sm:px-6">
          <Link to="/" className="shrink-0 rounded-sm">
            <Logo compact />
          </Link>
          <nav className="flex items-center gap-1">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex min-h-11 items-center whitespace-nowrap rounded-md px-2 text-sm sm:px-2.5 font-medium transition-colors ${
                    isActive
                      ? "bg-accent-wash text-accent-dark"
                      : "text-muted hover:bg-ground hover:text-ink"
                  }`
                }
              >
                {item.short ? <><span className="sm:hidden">{item.short}</span><span className="hidden sm:inline">{item.label}</span></> : item.label}
              </NavLink>
            ))}
          </nav>
          <div className="ms-auto flex items-center gap-2 sm:gap-3">
            <DemoBadge />
            <Link
              to="/detect"
              className="flex min-h-10 items-center whitespace-nowrap rounded-full bg-accent px-3.5 text-sm font-semibold sm:px-4 text-on-accent hover:bg-accent-dark"
            >
              New scan
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {full ? children : <div
          className={`mx-auto w-full px-4 py-8 sm:px-6 sm:py-10 print:max-w-none print:p-0 ${
            wide ? "max-w-6xl" : "max-w-4xl"
          }`}
        >
          {children}
        </div>}
      </main>

      <footer className="print:hidden border-t border-line bg-surface">
        <div className="mx-auto w-full max-w-6xl px-4 py-5 text-xs leading-relaxed text-muted sm:px-6">
          <FooterNote />
        </div>
      </footer>
    </div>
  );
}
