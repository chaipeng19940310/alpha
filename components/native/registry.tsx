import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import AccountPage from "./AccountPage";
import ContactPage from "./ContactPage";
import CookiesPage from "./CookiesPage";
import PricingPage from "./PricingPage";
import PrivacyPage from "./PrivacyPage";
import RefundsPage from "./RefundsPage";
import RemoveObjectFromPhotoPage from "./RemoveObjectFromPhotoPage";
import RemoveObjectFromVideoPage from "./RemoveObjectFromVideoPage";
import RemoveBackgroundFromGifPage from "./RemoveBackgroundFromGifPage";
import RemoveBackgroundFromLogoPage from "./RemoveBackgroundFromLogoPage";
import RemoveBackgroundFromSignaturePage from "./RemoveBackgroundFromSignaturePage";
import RemoveAlphaChannelPage from "./RemoveAlphaChannelPage";
import TermsPage from "./TermsPage";
import TransparentPngPage from "./TransparentPngPage";
import WhiteBackgroundPage from "./WhiteBackgroundPage";
import ChangeBackgroundColorPage from "./ChangeBackgroundColorPage";
import RemoveBackgroundFromPhotoOnIphonePage from "./RemoveBackgroundFromPhotoOnIphonePage";
import VideoBackgroundRemoverPage from "./VideoBackgroundRemoverPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/account/": AccountPage,
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/refund/": RefundsPage,
  "/refunds/": RefundsPage,
  "/refund-policy/": RefundsPage,
  "/remove-object-from-photo/": RemoveObjectFromPhotoPage,
  "/remove-object-from-video/": RemoveObjectFromVideoPage,
  "/remove-background-from-logo/": RemoveBackgroundFromLogoPage,
  "/remove-background-from-gif/": RemoveBackgroundFromGifPage,
  "/remove-background-from-signature/": RemoveBackgroundFromSignaturePage,
  "/remove-alpha-channel/": RemoveAlphaChannelPage,
  "/terms/": TermsPage,
  "/white-background/": WhiteBackgroundPage,
  "/transparent-png/": TransparentPngPage,
  "/video-background-remover/": VideoBackgroundRemoverPage,
  "/change-background-color/": ChangeBackgroundColorPage,
  "/remove-background-from-photo-on-iphone/": RemoveBackgroundFromPhotoOnIphonePage,
};

