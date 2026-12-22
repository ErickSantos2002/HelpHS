import { cn } from "../../lib/utils";

/** O check verde (comparativo e chamada final). Decorativo: o texto ao lado diz tudo. */
export function Check({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn("shrink-0 text-hs-green", className)}
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}
