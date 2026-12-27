// Which copy of the site this is. Filled in by vite.config.js; "dev" outside a build.
/* global __BUILD__ */
export const BUILD = typeof __BUILD__ === "undefined" ? "dev" : __BUILD__;

// The published site can't be connected to a model server: its security policy (vite.config.js) lets
// the page send requests to its own address only.
export const LOCKED = import.meta.env?.VITE_LOCKED === "1";
