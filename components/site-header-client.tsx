"use client";

import { LogIn, LogOut, Menu, X } from "lucide-react";
import { signIn, signOut } from "next-auth/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const links = [
  { href: "/", label: "AI Photo Generator" },
  { href: "/editor", label: "AI Photo Editor" },
  { href: "/decomposer", label: "AI Photo Decomposer" },
  { href: "/tasks", label: "My Creations" },
  { href: "/pricing", label: "Pricing" },
] as const;
const adminLink = { href: "/admin", label: "Admin" } as const;

type HeaderAccount = {
  name: string | null;
  email: string | null;
  balance: string;
  isAdmin: boolean;
};

function AccountControl({
  account,
  mobile = false,
}: {
  account: HeaderAccount | null;
  mobile?: boolean;
}) {
  const pathname = usePathname();

  if (!account) {
    return (
      <button
        className={mobile ? "mobile-login-button" : "header-login-button"}
        onClick={() => signIn("google", { callbackUrl: pathname })}
        type="button"
      >
        <LogIn aria-hidden="true" size={16} />
        Log in
      </button>
    );
  }

  if (mobile) {
    return (
      <div className="mobile-account">
        <div>
          <strong>{account.name ?? "Pixworks account"}</strong>
          <span>{account.balance} credits</span>
        </div>
        <button
          aria-label="Sign out"
          onClick={() => signOut({ callbackUrl: "/" })}
          type="button"
        >
          <LogOut aria-hidden="true" size={16} />
          Sign out
        </button>
      </div>
    );
  }

  return (
    <details className="header-account-menu">
      <summary>
        <span className="header-account-avatar" aria-hidden="true">
          {(account.name ?? account.email ?? "P").slice(0, 1).toUpperCase()}
        </span>
        <span>{account.balance} credits</span>
      </summary>
      <div className="header-account-popover">
        <strong>{account.name ?? "Pixworks account"}</strong>
        {account.email && <span>{account.email}</span>}
        <button onClick={() => signOut({ callbackUrl: "/" })} type="button">
          <LogOut aria-hidden="true" size={16} />
          Sign out
        </button>
      </div>
    </details>
  );
}

export function SiteHeaderClient({
  account,
}: {
  account: HeaderAccount | null;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const visibleLinks = account?.isAdmin ? [...links, adminLink] : links;

  return (
    <header className="site-header" data-od-id="site-header">
      <div className="header-inner">
        <Link
          className="logo"
          data-od-id="brand-lockup"
          href="/"
          onClick={() => setMobileOpen(false)}
        >
          <span className="logo-mark">P</span>
          <span>Pixworks AI</span>
        </Link>
        <nav className="nav-links" data-od-id="main-navigation">
          {visibleLinks.map((link) => (
            <Link
              aria-current={pathname === link.href ? "page" : undefined}
              href={link.href}
              key={link.href}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="header-auth">
          <AccountControl account={account} />
        </div>
        <button
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
          className="mobile-nav-toggle"
          onClick={() => setMobileOpen((current) => !current)}
          type="button"
        >
          {mobileOpen ? (
            <X aria-hidden="true" size={21} />
          ) : (
            <Menu aria-hidden="true" size={21} />
          )}
        </button>
      </div>
      {mobileOpen && (
        <div className="mobile-nav-panel">
          <nav aria-label="Mobile navigation">
            {visibleLinks.map((link) => (
              <Link
                aria-current={pathname === link.href ? "page" : undefined}
                href={link.href}
                key={link.href}
                onClick={() => setMobileOpen(false)}
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <AccountControl account={account} mobile />
        </div>
      )}
    </header>
  );
}
