// A subject's picture on the Learn index: still, and a short loop while its card is pointed at.
import { useEffect, useMemo, useState } from "react";
import { useReducedMotion } from "../engine/media";
import { subjectLoop } from "../poses/art";
import { Picture } from "./Picture";

export function SubjectArt({ subject, playing, className }: { subject: string; playing: boolean; className?: string }) {
  const { scene, ms, still } = useMemo(() => subjectLoop(subject), [subject]);
  const reduced = useReducedMotion(), moves = playing && !reduced;
  const [beat, setBeat] = useState(0);
  useEffect(() => {
    if (!moves) return setBeat(0);
    const timer = window.setTimeout(() => setBeat((b) => (b + 1) % ms.length), ms[beat]);
    return () => window.clearTimeout(timer);
  }, [moves, beat, ms]);
  return <Picture className={className} of={{ key: `subject:${subject}`, scene: () => scene, index: still, view: "iso" }} moving={moves ? { scene, index: beat, pace: 1.1 } : null} />;
}
