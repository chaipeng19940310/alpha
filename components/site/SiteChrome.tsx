"use client";

import { usePathname } from "next/navigation";
import type { ReactElement } from "react";

import type { SiteConfig } from "../../lib/site-config";
import { AuthControls } from "./AuthControls";
import { AnalyticsTags } from "./AnalyticsTags";
import { PageTelemetry } from "./telemetry";

// The site's shared chrome: the header and footer every page renders. Drawn
// from the approved first-screen comp (.shipsite/plan/approved-drafts/
// home.html) and kept in the site's own stylesheet (app/globals.css). Pages
// pass the site config in as a prop; usePathname() keeps aria-current right
// on every route even when a page does not pass currentPath.

const CONTACT = { label: "Contact", href: "/contact/" } as const;

// Plain-text links to every tool page, so each page of the site links to all
// four tools. Rendered in the footer; a link a footer group already carries is
// not repeated.
const TOOL_LINKS = [
  { label: "Transparent PNG", href: "/transparent-png/" },
  { label: "Remove object from photo", href: "/remove-object-from-photo/" },
  { label: "Video background remover", href: "/video-background-remover/" },
  { label: "Remove object from video", href: "/remove-object-from-video/" },
] as const;

function FooterTools({ config }: { config: SiteConfig }): ReactElement | null {
  const listed = new Set(
    (config.footerGroups ?? []).flatMap((group) => group.links.map((link) => link.href)),
  );
  const links = TOOL_LINKS.filter((link) => !listed.has(link.href));
  if (links.length === 0) return null;
  return (
    <nav aria-label="Tools">
      <h4>Tools</h4>
      <ul>
        {links.map((link) => (
          <li key={link.href}>
            <a href={link.href}>{link.label}</a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function BrandMark(): ReactElement {
  return (
    <svg width="30" height="30" viewBox="0 0 64 64" aria-hidden="true">
        <rect width="64" height="64" rx="14" fill="#122229" />
        <rect x="13" y="13" width="13" height="13" fill="#f2b544" />
        <rect x="38" y="13" width="13" height="13" fill="#1a2e36" />
        <rect x="13" y="38" width="13" height="13" fill="#1a2e36" />
        <rect x="38" y="38" width="13" height="13" fill="#f2b544" />
        <path d="M31 21 L49 43 L31 43 Z" fill="#e9eef1" />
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
  // The platform writes the owner's GA4 id either as a list or as a keyed map
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <AnalyticsTags tags={config.analyticsTags} />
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
          <FooterTools config={config} />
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
          Last updated <time dateTime="2026-12-03">December 3, 2026</time>
        </p>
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
