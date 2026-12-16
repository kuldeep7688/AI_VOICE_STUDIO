import { API_DOCS_URL } from '../lib/api';

export function AppFooter() {
  return (
    <footer className="fixed bottom-0 left-64 right-0 h-8 bg-surface-container-lowest border-t border-white/10 flex items-center justify-between px-4 z-20">
      <span className="text-[11px] text-on-surface-variant font-mono">
        AI Voice Studio v0.1.0 · models via NVIDIA API Catalog
      </span>
      <a
        href={API_DOCS_URL}
        target="_blank"
        rel="noreferrer"
        className="text-[11px] text-on-surface-variant hover:text-on-surface transition-colors font-mono"
      >
        API Docs
      </a>
    </footer>
  );
}
