// One line between the header and the panes: a rule, a clock, a way on (ADR 0052).
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function SlimBar({ icon, actions, children, className, ...rest }: Omit<React.ComponentProps<"div">, "children"> & { icon?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className={cn("flex min-h-11 flex-none flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-card-line bg-card py-1 pr-1.5 pl-4 text-sm low:min-h-10", className)} {...rest}>
      {icon && (
        <span aria-hidden className="flex-none text-muted-foreground [&>svg]:size-[18px]">
          {icon}
        </span>
      )}
      <div className="flex min-w-0 flex-1 basis-64 flex-wrap items-center gap-x-3 gap-y-0.5">{children}</div>
      {actions && <div className="flex flex-none items-center gap-1.5">{actions}</div>}
    </div>
  );
}
