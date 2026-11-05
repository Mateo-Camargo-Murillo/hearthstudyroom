import type { Metadata } from "next";
import { ImmersiveHome } from "@/components/home/immersive-home";

export const metadata: Metadata = {
  title: "Hearth — a room to study in",
  description: "Step into a rainy bedroom, a midnight library, or a night café. A timer, a little weather, and a short list wait on the desk.",
};

export default function HomePage() {
  return <ImmersiveHome />;
}
