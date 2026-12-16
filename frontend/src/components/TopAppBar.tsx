interface Props {
  title: string;
}

export function TopAppBar({ title }: Props) {
  return (
    <header className="sticky top-0 h-16 bg-surface/80 backdrop-blur-xl border-b border-white/10 flex items-center justify-between px-6 z-20">
      <h2 className="text-[16px] font-semibold text-on-surface">{title}</h2>
    </header>
  );
}
