"use client";

import { usePathname } from "next/navigation";
import type { ReactElement } from "react";

import type { SiteConfig } from "../../lib/site-config";
import { AuthControls } from "./AuthControls";
import { PageTelemetry } from "./telemetry";

// The site's shared chrome: the header and footer every page renders. Drawn
// from the approved first-screen comp (.shipsite/plan/approved-drafts/
// home.html) and kept in the site's own stylesheet (app/globals.css). Pages
// pass the site config in as a prop; usePathname() keeps aria-current right
// on every route even when a page does not pass currentPath.

const CONTACT = { label: "Contact", href: "/contact/" } as const;

function BrandMark(): ReactElement {
  return (
    <svg width="30" height="30" viewBox="0 0 64 64" aria-hidden="true">
      <rect x="10" y="12" width="20" height="20" fill="#3FE081" />
      <rect x="10" y="36" width="20" height="20" fill="#3FE081" />
      <rect x="34" y="36" width="20" height="20" fill="#3FE081" />
      <path d="M34 12 L54 12 L34 32 Z" fill="#EDF1F4" />
      <path d="M38 6 L58 6 L58 26 Z" fill="#9DB6C4" />
    </svg>
  );
}

export function SiteHeader({
  config,
  currentPath,
}: {
  config: SiteConfig;
  currentPath?: string;
}): ReactElement {
  const pathname = usePathname();
  const current = currentPath ?? pathname;
  const rows = [...config.nav];
  if (!rows.some((l) => l.href === CONTACT.href)) rows.push(CONTACT);
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="site-header">
        <div className="wrap bar">
          <a className="brand" href="/" aria-label="AlphaCut home">
            {config.brandLogo ? (
              <img
                className="brand-logo"
                src={config.brandLogo}
                alt=""
                width={30}
                height={30}
              />
            ) : (
              <BrandMark />
            )}
            AlphaCut
          </a>
          <nav className="nav" aria-label="Primary">
            {rows.map((row) => (
              <a
                key={row.href}
                href={row.href}
                aria-current={row.href === current ? "page" : undefined}
              >
                {row.label}
              </a>
            ))}
          </nav>
          <details className="mnav">
            <summary>Menu</summary>
            <nav aria-label="Primary menu">
              {rows.map((row) => (
                <a
                  key={row.href}
                  href={row.href}
                  aria-current={row.href === current ? "page" : undefined}
                >
                  {row.label}
                </a>
              ))}
            </nav>
          </details>
          <AuthControls />
        </div>
      </header>
    </>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }): ReactElement {
  return (
    <footer className="site-footer">
      <div className="wrap inner">
        <div className="fgrid">
          <div>
            <a
              className="brand"
              href="/"
              style={{ marginBottom: 12, display: "inline-flex" }}
            >
              {config.brandLogo ? (
                <img
                  className="brand-logo"
                  src={config.brandLogo}
                  alt=""
                  width={30}
                  height={30}
                />
              ) : (
                <BrandMark />
              )}
              AlphaCut
            </a>
          </div>
          {(config.footerGroups ?? []).map((group) => (
            <nav key={group.title} aria-label={group.title}>
              <h4>{group.title}</h4>
              <ul>
                {group.links.map((link) => (
                  <li key={link.href}>
                    <a href={link.href}>{link.label}</a>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <p className="fnote">{config.footerNote}</p>
        <p className="fnote">
          <a href="https://shipsite.ai" target="_blank" rel="noopener noreferrer">
            Made with ShipSite.ai
          </a>
        </p>
      </div>
      <PageTelemetry />
    </footer>
  );
}
