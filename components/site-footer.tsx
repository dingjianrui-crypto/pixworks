import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="site-footer" data-od-id="site-footer">
      <div className="footer-inner">
        <div className="footer-brand" data-od-id="footer-brand">
          <Link aria-label="Pixworks AI home" className="footer-logo" href="/">
            <span className="logo-mark">P</span>
            <span>Pixworks AI</span>
          </Link>
          <p>
            Create and refine images with AI. Generate new
            visuals from prompts, then edit details, backgrounds, and layouts
            with Pixworks AI.
          </p>
        </div>
        <nav
          aria-label="Product"
          className="footer-nav"
          data-od-id="footer-product-links"
        >
          <h2>Product</h2>
          <Link href="/">AI Image Generator</Link>
          <Link href="/editor">AI Image Editor</Link>
          <Link href="/decomposer">AI Photo Decomposer</Link>
        </nav>
        <nav
          aria-label="Resources"
          className="footer-nav"
          data-od-id="footer-resource-links"
        >
          <h2>Resources</h2>
          <Link href="/privacy">Privacy Policy</Link>
          <Link href="/terms">Terms &amp; Conditions</Link>
          <Link href="/pricing">Pricing</Link>
          <Link href="/contact">Contact US</Link>
        </nav>
      </div>
      <div className="footer-bottom">
        Copyright © 2026 Pixworks AI. All rights reserved.
      </div>
    </footer>
  );
}
