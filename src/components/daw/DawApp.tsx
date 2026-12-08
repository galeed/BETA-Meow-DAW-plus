import { useEffect } from "react";
import { bindProject, togglePlayback } from "@/lib/audio/engine";
import { Studio } from "@/components/daw/Studio";
import { TransportBar } from "@/components/daw/TransportBar";
import { useDaw } from "@/lib/store";

export function DawApp() {
  useEffect(() => {
    bindProject(() => useDaw.getState().current());
    void useDaw.persist.rehydrate();
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) return;
      if (event.code === "Space") {
        event.preventDefault();
        void togglePlayback();
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        useDaw.getState().undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <main className="min-h-dvh bg-ink text-fg">
      <Studio />
      <TransportBar />
    </main>
  );
}
