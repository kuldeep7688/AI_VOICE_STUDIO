import type { HTMLAttributes, ReactNode } from 'react';

interface Props extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

export function GlassPanel({ children, className = '', onClick, ...rest }: Props) {
  return (
    <div className={`glass-panel rounded-xl ${onClick ? 'cursor-pointer' : ''} ${className}`} onClick={onClick} {...rest}>
      {children}
    </div>
  );
}
