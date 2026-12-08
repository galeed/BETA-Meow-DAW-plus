import { useEffect, useState } from "react";
import { getPlayIndex } from "@/lib/audio/engine";
import { normalizeProject } from "@/lib/music/project";
import { useDaw } from "@/lib/store";

export function useProject() {
  const raw = useDaw((s) => s.projects.find((p) => p.id === s.activeId) ?? s.projects[0]);
  return normalizeProject(raw);
}

export function usePlayIndex() {
  const [index, setIndex] = useState(-1);
  useEffect(() => {
    let frame = 0;
    let last = -2;
    const loop = () => {
      const next = getPlayIndex();
      if (next !== last) {
        last = next;
        setIndex(next);
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, []);
  return index;
}
