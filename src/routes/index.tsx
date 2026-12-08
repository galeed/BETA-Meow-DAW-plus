import { createFileRoute } from "@tanstack/react-router";
import { DawApp } from "@/components/daw/DawApp";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return <DawApp />;
}
