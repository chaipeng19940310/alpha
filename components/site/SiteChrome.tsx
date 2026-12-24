"use client";

// The site's header and footer: the one shell every page renders.
//
// Contract this file keeps (the platform measures it on the rendered page):
// - exports SiteHeader and SiteFooter;
// - the navigation comes from config.nav, and the link of the page being read
//   carries aria-current="page";
// - the brand is config.brandLogo beside config.brandName;
// - the footer lists config.footerGroups (every page of the site is reachable
//   from the header or the footer) and config.footerNote as the smallprint;
// - on a phone the links fold into one menu the visitor opens, labelled with
//   its own words from lib/ui-strings.ts.
//
// Every word the site's own code writes comes from lib/ui-strings.ts; page copy
// comes from content/*.json.

import { useEffect, useId, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AccountArea } from "@/components/AccountArea";
import { SiteCtaReporter } from "@/components/site/SiteCtaReporter";
import type { SiteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";

// `currentPath` is optional: the header works out the page being read from the
// router itself (usePathname), so no page has to pass it; when a page does know
// its path it can hand it over as `currentPath` (or the older `path`) and that
// wins.
export type ChromeProps = { config: SiteConfig; path?: string; currentPath?: string; language?: string };

function samePath(a: string, b: string): boolean {
  const norm = (value: string) => (value === "/" ? "/" : value.replace(/\/+$/, "") + "/");
  return norm(a || "/") === norm(b || "/");
}

export function SiteHeader({ config, path, currentPath, language }: ChromeProps) {
  const t = uiStringsFor(language || config.language || "en");
  const routerPath = usePathname();
  // The page being read: an explicit currentPath from the page, else the
  // router's own pathname, else the older `path` prop, else the home page.
  const activePath = currentPath || routerPath || path || "/";
  const [open, setOpen] = useState(false);

  // A drawer left open while the viewport grows would cover the desktop bar.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const nav = (config.nav || []).filter((item) => item && item.href);

  return (
    <header className="ac-header">
      <div className="ac-wrap ac-header-row">
        <Link href="/" className="ac-brand" aria-label={t.brandHome}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={config.brandLogo || "/brand/logo.svg"} alt="" width={28} height={28} className="ac-mark" />
          <span className="ac-brand-name">{config.brandName || "AlphaCut"}</span>
        </Link>

        <nav className="ac-nav" aria-label={t.navLabel}>
          {nav.map((item) => {
            const here = samePath(activePath, item.href);
            return (
              <Link key={item.href} href={item.href} aria-current={here ? "page" : undefined} className="ac-nav-link">
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="ac-header-end">
          <div className="ac-account">
            <AccountArea />
          </div>
          <button
            type="button"
            className="ac-menu-toggle"
            aria-expanded={open}
            aria-controls="ac-menu"
            onClick={() => setOpen((value) => !value)}
          >
            <span className="ac-menu-bars" aria-hidden="true">
              <i />
              <i />
            </span>
            {t.menuLabel}
          </button>
        </div>
      </div>

      <div id="ac-menu" className="ac-menu" hidden={!open}>
        <nav className="ac-menu-links" aria-label={t.navLabel}>
          {nav.map((item) => {
            const here = samePath(activePath, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={here ? "page" : undefined}
                className="ac-menu-link"
                onClick={() => setOpen(false)}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="ac-menu-account">
          <AccountArea layout="list" />
        </div>
      </div>
    </header>
  );
}

/** One footer column. On a phone the title becomes a real disclosure button so a
 * tap answers (the title used to be a plain heading that swallowed taps); on and
 * above the 760px break it stays the plain column it always was. Starts open, so
 * every link is reachable even before the page hydrates. */
function FooterGroup({ group, activePath }: { group: NonNullable<SiteConfig["footerGroups"]>[number]; activePath: string }) {
  const [phone, setPhone] = useState(false);
  const [open, setOpen] = useState(true);
  const listId = useId();
  useEffect(() => {
    const query = window.matchMedia("(max-width: 760px)");
    const apply = () => { setPhone(query.matches); if (!query.matches) setOpen(true); };
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);
  const links = (group.links || []).filter((item) => item && item.href);
  const list = (
    <ul id={phone ? listId : undefined} className="ac-footer-links" hidden={phone && !open}>
      {links.map((item) => (
        <li key={item.href}>
          <Link href={item.href} aria-current={samePath(activePath, item.href) ? "page" : undefined}>
            {item.label}
          </Link>
        </li>
      ))}
    </ul>
  );
  return (
    <nav className="ac-footer-group" aria-label={group.title}>
      {phone ? (
        <h2 className="ac-footer-title">
          <button type="button" className="ac-footer-toggle" aria-expanded={open} aria-controls={listId} onClick={() => setOpen((was) => !was)}>
            {group.title}
            <span className="ac-footer-caret" aria-hidden="true">{open ? "−" : "+"}</span>
          </button>
        </h2>
      ) : (
        <h2 className="ac-footer-title">{group.title}</h2>
      )}
      {list}
    </nav>
  );
}

export function SiteFooter({ config, path, currentPath, language }: ChromeProps) {
  const t = uiStringsFor(language || config.language || "en");
  const routerPath = usePathname();
  // Same rule as the header: the router knows the page being read.
  const activePath = currentPath || routerPath || path || "/";
  const groups = config.footerGroups || [];

  return (
    <footer className="ac-footer">
      <div className="ac-wrap ac-footer-grid">
        <div className="ac-footer-brand">
          <Link href="/" className="ac-brand" aria-label={t.brandHome}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={config.brandLogo || "/brand/logo.svg"} alt="" width={26} height={26} className="ac-mark" />
            <span className="ac-brand-name">{config.brandName || "AlphaCut"}</span>
          </Link>
          <p className="ac-footer-note">{config.footerNote}</p>
        </div>

        {groups.map((group) => (
          <FooterGroup key={group.title} group={group} activePath={activePath} />
        ))}
      </div>
      <div className="ac-wrap ac-footer-end">
        <p className="ac-footer-small">© {new Date().getFullYear()} {config.brandName || "AlphaCut"}</p>
      </div>
    </footer>
  );
}

/** The page shell: skip link, header, one main landmark, the footer. */
export function SiteChrome({
  config,
  path,
  currentPath,
  language,
  children,
}: ChromeProps & { children: ReactNode }) {
  const t = uiStringsFor(language || config.language || "en");
  return (
    <div className="ac-page">
      <a className="ac-skip" href="#main">
        {t.skipToContent}
      </a>
      <SiteHeader config={config} path={path} currentPath={currentPath} language={language} />
      <main id="main" className="ac-main">
        {children}
      </main>
      <SiteFooter config={config} path={path} currentPath={currentPath} language={language} />
      <SiteCtaReporter />
    </div>
  );
}
