export default function OwnersOnly({
  title = "Owners only",
  message = "Only the venue owner can change this. Ask the owner if something needs updating.",
}: {
  title?: string;
  message?: string;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-text-body">{message}</p>
    </div>
  );
}
