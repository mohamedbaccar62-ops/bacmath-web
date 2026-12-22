/** Demande de l'utilisateur, alignée en fin de ligne. */
export default function UserBubble({ prompt }: { prompt: string }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[88%] rounded-2xl rounded-ee-md bg-highlight px-4 py-3 text-sm text-foreground">
        <p className="whitespace-pre-wrap leading-relaxed">{prompt}</p>
      </div>
    </div>
  );
}
