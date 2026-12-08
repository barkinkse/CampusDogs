// Browser equivalents for native-only SF Symbols. Care artwork remains unchanged.
export function InterfaceIcon({name}: {name: string}) {
  const shapes: Record<string, React.ReactNode> = {
    home: <><path d="m3 11 9-8 9 8M5 10v11h14V10M9 21v-8h6v8" /></>,
    info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7v.1" /></>,
    document: <><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6M9 16h6" /></>,
    health: <><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M7 15h10M7 18h7M12 7c-4-4-6 1 0 5 6-4 4-9 0-5Z" /></>,
    location: <><path d="M17 8c0 4-5 8-5 8S7 12 7 8a5 5 0 0 1 10 0ZM5 16c-6 7 20 7 14 0" /><circle cx="12" cy="8" r="1.5" /></>,
    warning: <><path d="m12 3 10 18H2Z M12 9v5M12 18v.1" /></>,
    check: <><circle cx="12" cy="12" r="9" /><path d="m7 12 3 3 7-7" /></>,
    heart: <path d="M12 20C-6 8 7-2 12 7 17-2 30 8 12 20Z" />,
    eye: <><path d="M2 12q10-14 20 0-10 14-20 0Z" /><circle cx="12" cy="12" r="3" /></>,
    medical: <><rect x="3" y="7" width="18" height="14" rx="3" /><path d="M8 7V3h8v4M12 11v6M9 14h6" /></>,
    edit: <><path d="M10 4H4v16h16v-6M9 15l1-5L19 1l4 4-9 9Z" /></>,
  };
  return <svg aria-hidden="true" className="interface-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{shapes[name] ?? shapes.info}</svg>;
}
