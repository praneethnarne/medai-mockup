import { useEffect, useState } from "react";

/** True once the element is on screen or about to be, and from then on. */
export default function useNear(ref, margin = "400px") {
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (near) return;
    if (!ref.current || typeof IntersectionObserver === "undefined") return setNear(true);
    const seen = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setNear(true), { rootMargin: margin });
    seen.observe(ref.current);
    return () => seen.disconnect();
  }, [ref, near, margin]);
  return near;
}
