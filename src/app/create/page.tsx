import { CreateLobbyForm } from "@/components/lobby/create-lobby-form";
import { getMapImages } from "@/lib/maps/images";

export default function CreateLobbyPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-16 sm:py-20">
      <CreateLobbyForm mapImages={getMapImages()} />
    </main>
  );
}
