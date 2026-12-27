// Titles end up in the browser's history and tab list, so they never name a result or a spot.
const TITLES = {
  detect: "Check a spot", dashboard: "Your scans", result: "Your result", spot: "A spot over time",
  cases: "Real cases", inside: "Inside the model", present: "Presentation", about: "How accurate is it?", signin: "Sign in", signup: "Sign up",
};

export const titleFor = (pathname) => {
  const first = pathname.split("/")[1];
  if (!first) return "SpotScope: check a skin spot";
  return `${Object.hasOwn(TITLES, first) ? TITLES[first] : "Page not found"} | SpotScope`;
};
