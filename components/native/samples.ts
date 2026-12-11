import type { SamplePhoto } from "./CutoutTool";

// The one-click photos under the drop zone: real photographs of the three cases
// a cutout gets judged on — a product on a plain backdrop, hands holding it, and
// a listing photo with clutter around it. Each carries its source.
export const photoSamples: SamplePhoto[] = [
  { src: "/images/studio-product-shoot.png", label: "Studio product shot", credit: "Pexels" },
  { src: "/images/home-hands-crop.png", label: "Hands holding a product", credit: "Pexels" },
  { src: "/images/home-marketplace-listing.png", label: "Marketplace listing", credit: "Pexels" },
];
