/** Demande de l'utilisateur, alignée à droite. */
export default function UserBubble({ prompt }: { prompt: string }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[85%] rounded-xl rounded-br-sm bg-indigo-600 px-4 py-2.5 text-sm text-white shadow-sm">
        <p className="whitespace-pre-wrap leading-relaxed">{prompt}</p>
      </div>
    </div>
  );
}
