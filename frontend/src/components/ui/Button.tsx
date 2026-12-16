import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'primary-container' | 'secondary' | 'ghost';

interface Props extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> {
  children: ReactNode;
  variant?: Variant;
  fullWidth?: boolean;
  onClick?: () => void;
}

const variantClasses: Record<Variant, string> = {
  primary:
    'bg-primary text-on-primary hover:brightness-110 font-semibold rounded-lg',
  'primary-container':
    'bg-primary-container text-on-primary-container hover:brightness-110 font-semibold rounded-lg',
  secondary:
    'border border-outline/30 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high rounded-lg',
  ghost:
    'text-on-surface-variant hover:text-on-surface hover:bg-white/5 rounded-lg',
};

export function Button({
  children,
  variant = 'secondary',
  disabled = false,
  fullWidth = false,
  className = '',
  onClick,
  type = 'button',
  ...rest
}: Props) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      {...rest}
      className={`btn-press inline-flex items-center justify-center gap-2 px-4 py-2 text-sm transition-colors duration-200 ${
        disabled
          ? 'opacity-40 cursor-not-allowed'
          : ''
      } ${variantClasses[variant]} ${fullWidth ? 'w-full' : ''} ${className}`}
    >
      {children}
    </button>
  );
}
