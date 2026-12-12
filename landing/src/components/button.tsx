import type { ReactNode } from "react";

type ButtonProps = {
  children: ReactNode;
  className?: string;
} & ({ href: string; onClick?: never } | { href?: never; onClick: () => void });

function Button({
  children,
  href,
  onClick,
  className = "",
  variant,
}: ButtonProps & {
  variant: "primary" | "light" | "lime";
}) {
  const classes = `action action-${variant} ${className}`;
  if (href !== undefined)
    return (
      <a className={classes} href={href}>
        {children}
      </a>
    );
  return (
    <button type="button" className={classes} onClick={onClick}>
      {children}
    </button>
  );
}

export function PrimaryButton(props: ButtonProps) {
  return <Button {...props} variant="primary" />;
}

export function SecondaryButton({
  variant = "light",
  ...props
}: ButtonProps & { variant?: "light" | "lime" }) {
  return <Button {...props} variant={variant} />;
}
