import {
  PillButton,
  type ButtonVariant,
  type PillButtonProps,
} from "./PrimaryButton";

export function Button({
  variant = "primary",
  ...props
}: PillButtonProps & { variant?: ButtonVariant }) {
  return <PillButton {...props} variant={variant} />;
}
