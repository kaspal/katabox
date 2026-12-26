// Whether an element is, or has been, on screen: nothing is traced or drawn before that.
import { useEffect, useState, type RefObject } from "react";

/** Follows the element's visibility (true where the browser cannot tell). */
export function useVisible(ref: RefObject<Element | null>): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") return setVisible(true);
    const io = new IntersectionObserver((es) => setVisible(es.at(-1)!.isIntersecting), { threshold: 0.1 });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return visible;
}

/** True from the first time it is visible. */
export function useSeen(ref: RefObject<Element | null>): boolean {
  const visible = useVisible(ref), [seen, setSeen] = useState(false);
  useEffect(() => {
    if (visible) setSeen(true);
  }, [visible]);
  return seen || visible;
}
