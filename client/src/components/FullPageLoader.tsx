import Spinner from "@/components/Spinner";

export default function FullPageLoader({ label = "Loading…" }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-screen w-full flex-col items-center justify-center gap-3 bg-slate-50 px-4"
    >
      <Spinner className="h-7 w-7 text-emerald-600" />
      <p className="text-sm font-medium text-slate-500">{label}</p>
    </div>
  );
}
