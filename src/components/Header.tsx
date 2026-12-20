import { CalendarCheckIcon } from "./Icons";

interface HeaderProps {
  onHome: () => void;
}

export default function Header({ onHome }: HeaderProps) {
  return (
    <header className="topbar">
      <a
        className="brand"
        href="/"
        aria-label="My-Kurasu, ke beranda"
        onClick={(event) => {
          event.preventDefault();
          onHome();
        }}
      >
        <span className="brand__mark">
          <CalendarCheckIcon size={20} />
        </span>
        My-Kurasu
      </a>

      <nav className="topbar__actions" aria-label="Akun">
        <button type="button" className="btn btn--light-outline btn--sm">
          Login
        </button>
        <button type="button" className="btn btn--white btn--sm">
          Register
        </button>
      </nav>
    </header>
  );
}