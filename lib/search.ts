import type { Metadata } from "next";

const productionOrigin = "https://pixworks.io";

export const siteOrigin =
  process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "preview"
    ? productionOrigin
    : new URL(process.env.NEXT_PUBLIC_APP_URL ?? productionOrigin).origin;

const pages = {
  "/": [
    "AI Image Generator",
    "Generate product photos, portraits, and campaign images from a prompt or reference photo. Preview the credit cost before generating.",
  ],
  "/editor": [
    "AI Photo Editor",
    "Edit a photo with a point, box, or brush selection. Describe a local change, compare the result with the original, and download your edit.",
  ],
  "/decomposer": [
    "AI Photo Decomposer",
    "Separate a photo into editable layers. Move, hide, or reorder subjects and backgrounds to explore a different composition.",
  ],
  "/pricing": [
    "AI Image Credit Pricing",
    "Compare one-time Pixworks AI credit packs, see prices in US dollars, and learn how checkout and task pricing work.",
  ],
  "/contact": [
    "Contact Pixworks",
    "Contact the Pixworks team for help with image tools, account access, credit purchases, or enterprise inquiries.",
  ],
  "/privacy": [
    "Privacy Policy",
    "Read how Pixworks handles account information, uploaded images, generated outputs, and payment events.",
  ],
  "/terms": [
    "Terms and Conditions",
    "Read the Pixworks terms covering acceptable use of the image tools, account responsibilities, and generation credits.",
  ],
} as const;

export const publicPaths = Object.keys(pages);

export function pageMetadata(path: keyof typeof pages): Metadata {
  const [title, description] = pages[path];
  return {
    title: path === "/" ? { absolute: title + " · Pixworks AI" } : title,
    description,
    alternates: { canonical: new URL(path, siteOrigin).href },
  };
}
