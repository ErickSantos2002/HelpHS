import type { ReactNode } from "react";

/** Link de fora do Help: outra aba, sem `window.opener`, e o leitor de tela sabe disso. */
export function LinkExterno({
  href,
  children,
  className,
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <a href={href} target="_blank" rel="noopener" className={className}>
      {children}
      <span className="sr-only"> (abre em outra aba)</span>
    </a>
  );
}
