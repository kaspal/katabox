// The shared parts of the interface (ADR 0052): the page and its header, card, chip,
// segmented switch, row, side box, empty state, progress strip and picture card. Pages use
// these, not their own copies.
import { cn } from "@/lib/utils";

/** A page: the whole window up to 1840 px, then centred. `fill` pages never scroll as a
 * page (their parts do); the others scroll inside the shell. */
export function Page({
  title,
  lead,
  actions,
  children,
  className,
  fill = false,
}: {
  title: React.ReactNode;
  /** One line under the title. */
  lead?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  fill?: boolean;
}) {
  return (
    <section
      className={cn(
        "mx-auto flex w-full max-w-[1840px] flex-col gap-5 px-8 pt-6 pb-7 narrow:px-5 low:gap-3 low:pt-4 low:pb-4",
        fill ? "h-full min-h-0" : "min-h-full",
        className,
      )}
    >
      <PageHeader title={title} lead={lead} actions={actions} />
      {children}
    </section>
  );
}

export function PageHeader({ title, lead, actions }: { title: React.ReactNode; lead?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <header className="flex min-h-11 flex-none flex-wrap items-center gap-x-4 gap-y-3">
      <div className={cn("min-w-0 flex-1", lead ? "basis-64" : "basis-auto")}>
        <h1 className="text-[30px] leading-[1.15] font-[750] tracking-[-0.02em]">{title}</h1>
        {lead && <p className="mt-1.5 text-base text-muted-foreground">{lead}</p>}
      </div>
      {actions}
    </header>
  );
}

/** A surface on the page. */
export function Card({ className, as: As = "section", ...rest }: React.HTMLAttributes<HTMLElement> & { as?: "section" | "div" | "aside" | "nav" }) {
  return <As className={cn("rounded-card border border-card-line bg-card text-card-foreground shadow-card", className)} {...rest} />;
}

/** A card with a title and, at the right, a note or a link. */
export function SideBox({
  title,
  note,
  children,
  className,
  titleId,
  ...rest
}: Omit<React.ComponentProps<"section">, "title"> & { title: React.ReactNode; note?: React.ReactNode; titleId?: string }) {
  return (
    <Card className={cn("flex min-w-0 flex-col gap-3 px-6 py-5", className)} aria-labelledby={titleId} {...rest}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <CardTitle id={titleId}>{title}</CardTitle>
        {note !== undefined && <span className="text-muted-foreground">{note}</span>}
      </div>
      {children}
    </Card>
  );
}

export function CardTitle({ className, ...rest }: React.ComponentProps<"h2">) {
  return <h2 className={cn("text-[17px] leading-snug font-bold", className)} {...rest} />;
}

/** A filter or choice: a button that is on or off (`aria-pressed`). */
export function Chip({ on, className, ...rest }: React.ComponentProps<"button"> & { on: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className={cn(
        "inline-flex h-11 flex-none items-center gap-2 rounded-lg border border-card-line px-4 text-sm font-semibold whitespace-nowrap transition-colors disabled:opacity-50",
        on ? "border-pick bg-pick text-pick-foreground" : "bg-card hover:bg-chip",
        className,
      )}
      {...rest}
    />
  );
}

export type SegmentedOption<T extends string> = { value: T; label: React.ReactNode; name?: string; testId?: string };

/** One of a few: a radio group on a dark track, the choice in cream. Arrow keys move. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  quiet = false,
  wide = false,
  className,
  ...rest
}: {
  label: string;
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (v: T) => void;
  /** On the page itself, beside the main buttons: the choice in the control fill. */
  quiet?: boolean;
  /** In a form: each choice its own button, together as wide as the row. */
  wide?: boolean;
  className?: string;
  "data-testid"?: string;
}) {
  const at = options.findIndex((o) => o.value === value);
  const move = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    e.stopPropagation();
    const k = (at + by + options.length) % options.length;
    onChange(options[k].value);
    (e.currentTarget.children[k] as HTMLElement).focus();
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={move}
      className={cn("flex w-fit flex-none gap-1 rounded-xl border border-card-line p-1", quiet ? "gap-[3px] bg-card" : "bg-accent", wide && "w-full gap-1.5 border-0 bg-transparent p-0", className)}
      {...rest}
    >
      {options.map((o, k) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          aria-label={o.name}
          title={o.name}
          tabIndex={o.value === value || (at < 0 && k === 0) ? 0 : -1}
          onClick={() => onChange(o.value)}
          data-testid={o.testId}
          className={cn(
            "inline-flex h-9 min-w-10 flex-auto items-center justify-center gap-2 rounded-md px-3 text-sm font-bold whitespace-nowrap transition-colors",
            wide && "h-[42px] flex-1 rounded-[13px] border border-card-line font-semibold",
            quiet && "h-[38px] min-w-[46px] px-2 low:h-8 max-[1279px]:h-8 max-[1279px]:min-w-10",
            o.value === value ? (quiet ? "bg-chip text-foreground hc:ring-2 hc:ring-ring hc:ring-inset" : "bg-pick text-pick-foreground") : cn(wide && "bg-accent", "hover:bg-chip", quiet && "text-muted-foreground"),
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** The look of a line in a list; put it on a link, a button or a list item. `on` is the
 * selected line. */
export const rowClass = (on = false, className?: string) =>
  cn(
    "flex w-full min-w-0 items-center gap-3.5 rounded-xl border border-card-line px-3.5 py-3 text-left transition-colors",
    on ? "bg-accent-soft ring-2 ring-primary ring-inset" : "bg-accent hover:bg-chip",
    className,
  );

/** What stands in front of a line: a number, or a sign with its meaning. */
export function Mark({ tone = "plain", className, ...rest }: React.ComponentProps<"span"> & { tone?: "plain" | "ok" | "warn" | "bad" | "next" }) {
  return (
    <span
      className={cn(
        "flex size-[34px] flex-none items-center justify-center rounded-[12px] text-sm font-bold [&_svg]:size-4",
        {
          plain: "bg-chip text-foreground",
          ok: "bg-ok-soft text-verdict-accepted",
          warn: "bg-warn-soft text-verdict-error",
          bad: "bg-bad-soft text-verdict-wrong",
          next: "bg-primary text-primary-foreground",
        }[tone],
        className,
      )}
      {...rest}
    />
  );
}

/** Nothing here yet: what it is for and the first thing to do. */
export function EmptyState({
  title,
  children,
  action,
  className,
  ...rest
}: { title: React.ReactNode; children?: React.ReactNode; action?: React.ReactNode; className?: string; "data-testid"?: string }) {
  return (
    <div className={cn("flex flex-col items-start gap-3 rounded-xl border border-card-line bg-accent p-6", className)} {...rest}>
      <p className="text-base font-semibold">{title}</p>
      {children && <div className="max-w-prose text-muted-foreground">{children}</div>}
      {action}
    </div>
  );
}

/** How much of something is done. The words beside it say the same. */
export function ProgressStrip({
  value,
  total,
  label,
  tone = "ok",
  className,
}: {
  value: number;
  total: number;
  /** For screen readers; leave it out when the words beside it are enough. */
  label?: string;
  tone?: "ok" | "warn" | "bad" | "primary";
  className?: string;
}) {
  const pct = total > 0 ? Math.min(100, (value / total) * 100) : 0;
  return (
    <div
      className={cn("h-2 min-w-0 overflow-hidden rounded-full bg-chip hc:outline-1 hc:outline-border", className)}
      {...(label
        ? { role: "progressbar", "aria-label": label, "aria-valuemin": 0, "aria-valuemax": total, "aria-valuenow": value }
        : { "aria-hidden": true })}
    >
      <div
        className={cn("h-full rounded-full", { ok: "bg-verdict-accepted", warn: "bg-verdict-error", bad: "bg-verdict-wrong", primary: "bg-primary" }[tone])}
        style={{ width: `${pct}%`, minWidth: value > 0 ? 8 : 0 }}
      />
    </div>
  );
}

/** A picture with its name under it: a topic in a path, a subject, a kind of practice.
 * Put it inside the link or button that opens it. `corner` is its state, also in words. */
export function PictureCard({
  picture,
  title,
  note,
  corner,
  on = false,
  className,
}: {
  picture: React.ReactNode;
  title: React.ReactNode;
  note?: React.ReactNode;
  corner?: React.ReactNode;
  on?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "relative flex h-full w-full flex-col overflow-hidden rounded-xl border border-card-line bg-accent text-left transition-colors group-hover:bg-chip",
        on && "ring-2 ring-primary ring-inset",
        className,
      )}
    >
      <span className="block min-h-0 flex-1" aria-hidden>
        {picture}
      </span>
      {corner && <span className="absolute top-2.5 right-2.5">{corner}</span>}
      <span className="block px-3.5 pt-1 pb-3">
        <span className="block leading-snug font-semibold">{title}</span>
        {note && <span className="block text-xs text-muted-foreground">{note}</span>}
      </span>
    </span>
  );
}

/** A large title whose short hyphenated words ("Big-O") stay on one line. */
export function Whole({ text }: { text: string }) {
  return text.split(/(\S*-\S*)/).map((x, k) => (k % 2 && x.length < 10 ? <span key={k} className="whitespace-nowrap">{x}</span> : x));
}
