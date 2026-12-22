import { AlertCircleIcon } from "@/components/icons";
import { cn } from "@/lib/cn";

export default function ErrorAlert({
  message,
  className,
}: {
  message: string;
  className?: string;
}) {
  return (
    <div
      role="alert"
      aria-live="assertive"
      className={cn(
        "flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700",
        className,
      )}
    >
      <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
      <p className="leading-5">{message}</p>
    </div>
  );
}
