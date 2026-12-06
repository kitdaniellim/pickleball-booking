import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "dark" | "ghost" | "danger";
type Size = "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-full font-semibold cursor-pointer select-none " +
  "transition-[background-color,color,box-shadow,transform] duration-200 ease-out active:scale-[0.97] " +
  "disabled:pointer-events-none";

const variants: Record<Variant, string> = {
  // Disabled primary goes neutral: a dimmed optic yellow reads as muddy olive on every surface.
  primary:
    "bg-optic text-ink hover:bg-optic-deep shadow-[0_6px_20px_-8px_rgba(196,220,42,0.9)] disabled:bg-ink/8 disabled:text-ink/40 disabled:shadow-none",
  dark: "bg-ink text-paper hover:bg-ink-2 disabled:opacity-45",
  ghost: "bg-transparent text-ink ring-1 ring-inset ring-ink/20 hover:bg-ink/5 disabled:opacity-45",
  danger: "bg-transparent text-danger ring-1 ring-inset ring-danger/40 hover:bg-danger/10 disabled:opacity-45",
};

const sizes: Record<Size, string> = {
  md: "min-h-11 px-5 text-[15px]",
  lg: "min-h-14 px-7 text-lg",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra = "") {
  return `${base} ${variants[variant]} ${sizes[size]} ${extra}`;
}

interface ButtonProps extends ComponentProps<"button"> {
  variant?: Variant;
  size?: Size;
}

export function Button({ variant = "primary", size = "md", className = "", ...rest }: ButtonProps) {
  return <button className={buttonClass(variant, size, className)} {...rest} />;
}

interface LinkButtonProps {
  href: string;
  variant?: Variant;
  size?: Size;
  className?: string;
  children: ReactNode;
}

export function LinkButton({ href, variant = "primary", size = "md", className = "", children }: LinkButtonProps) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)}>
      {children}
    </Link>
  );
}
