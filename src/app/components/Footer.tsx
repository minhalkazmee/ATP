const font = "Inter, sans-serif";

export function Footer() {
  return (
    <footer id="footer" style={{ background: "#0B2545" }}>
      <div className="mx-auto max-w-7xl px-5 py-6">
        <nav aria-label="Inventory and liquidation categories" className="mb-5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-white/70">
          <a href="/inventory/solar-panels">Solar Panels</a>
          <a href="/inventory/inverters">Inverters</a>
          <a href="/inventory/storage">Storage</a>
          <a href="/inventory/racking">Racking</a>
          <a href="/inventory/accessories">Accessories</a>
          <a href="/inventory/diy">DIY &amp; Smart Energy</a>
          <a href="/inventory/components">Components</a>
          <a href="/inventory/misc">EV Chargers</a>
          <a href="/liquidation">Liquidation</a>
          <a href="/liquidation/accessories/pegasus">Pegasus</a>
        </nav>
        <div className="flex items-center justify-between">
          {/* Logo */}
          <a href="/" className="flex items-center">
            <img
              src="https://www.sunhub.com/assets/images/revamp/logo.svg"
              alt="Sunhub"
              style={{ height: "22px", filter: "brightness(0) invert(1)" }}
            />
          </a>


          {/* Right */}
          <div className="flex flex-col items-end gap-1">
          <a
            href="mailto:sales@sunhub.com"
            style={{
              fontFamily: font,
              fontWeight: 500,
              fontSize: "0.75rem",
              color: "rgba(255,255,255,0.6)",
            }}
            className="hover:text-white"
          >
            sales@sunhub.com
          </a>
          <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
            <span
              style={{
                fontFamily: font,
                fontWeight: 400,
                fontSize: "0.72rem",
                color: "rgba(255,255,255,0.3)",
              }}
            >
              &copy; 2026 Sunhub, Inc. All rights reserved.
            </span>
            <a
              href="https://www.sunhub.com/privacy-notice"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                fontFamily: font,
                fontWeight: 400,
                fontSize: "0.72rem",
                color: "rgba(255,255,255,0.3)",
              }}
              className="hover:text-white transition-colors"
            >
              Privacy Policy
            </a>
          </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
