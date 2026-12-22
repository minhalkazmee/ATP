# Sunhub ATP SEO audit

## Cause

The production Vite/React site returned the same mostly empty HTML, homepage title, and homepage canonical URL for the homepage, liquidation categories, and other paths. Listings loaded after JavaScript. The static sitemap listed only the homepage. Pegasus items existed in the liquidation accessories feed but had no dedicated crawlable URL or internal link. React itself was not the blocker; the absence of route-specific HTML and URLs was.

## Changes

- The homepage build includes crawlable links to all eight ATP categories and liquidation.
- A Vercel function returns current HTML for all eight ATP categories, five liquidation categories, every active ATP deal, every liquidation sheet row, and the Pegasus accessory subset. Each page has a unique title, description, canonical URL, and visible H1 and listing content before JavaScript.
- A live sitemap uses the same sources as the HTML. Product links connect category and detail pages. The app footer links to the categories and Pegasus, and category URLs show the matching interactive inventory section after JavaScript runs.
- The dashboard is excluded from indexing. Unknown URLs return 404. Failed inventory reads return 503 rather than a misleading empty category page.
- The broker feed is fetched in full and checked against its `pagination.total` and unique `listing_id` count. Incomplete pagination is retried twice, then fails visibly; it is never silently deduplicated into a partial page.

## Coverage and freshness verification

The live audit at implementation time returned 1,429 broker rows across eight categories. Every category's fetched row count and unique ID count matched the broker total. Of those, 687 were active and included in the SEO pages. The liquidation feed contained 855 rows across five categories, including 16 Pegasus accessories. The sitemap had 1,542 distinct product URLs (687 + 855), plus category pages and the homepage. The audit compared the number of links in each category HTML page with its sitemap detail URLs and opened a sample detail page from every category.

ATP SEO responses use a 60 second function cache and 60 second CDN cache. Liquidation data is cached for five minutes in the sheet reader, with another 60 seconds in the SEO function and 60 seconds at the CDN. These are maximum approximate staleness windows under normal operation; source and CDN timing can vary. The tests advance the clock and change the feed to confirm that initial HTML and sitemap content refresh. A source outage returns 503 and is not cached.

## Liquidation URL identity limit

The public Google Sheet export has brand, model, technical fields, quantity and notes, but no durable listing ID. URLs use a fingerprint of type, brand, model or part number, power and capacity. Quantity, total watts and notes do not affect the fingerprint. When more than one row has the same model identity, its current sheet row position is appended so every row receives a distinct URL. Tests confirm quantity and note changes leave the URLs unchanged, including duplicate model rows. Inserting, deleting or reordering rows can change the URLs for duplicate models. A durable ID column in the sheet is needed to remove that remaining limitation. Search engines may also consolidate indistinguishable duplicate rows.

## Deployment checks and remaining gaps

`npm run build`, `npm run seo:test`, `npm run routing:test`, `node scripts/check-live-seo.mjs`, and `git diff --check` verify the generated homepage, server HTML, metadata, route configuration, sitemap coverage, freshness and live API totals. Local browser checks cover inventory category navigation and the interactive filtered view. The first two Vercel previews exposed a function error: Vercel's Node runtime could not resolve an extensionless import of the liquidation API module. The SEO function now reads the existing public liquidation endpoint directly and uses the checked-in HTML source with stable built asset names.

The final Vercel preview built successfully. Request logs show HTTP 200 for `/inventory/solar-panels`, `/liquidation/accessories/pegasus`, and `/sitemap.xml`; the sitemap function finished in 4.1 seconds, within its 60-second limit. Browser checks confirmed the solar category's initial HTML contains current product links and metadata, its interactive filters and product table load, the dashboard PIN page still works, and an unknown route returns `Not found`. The dashboard has an explicit `X-Robots-Tag: noindex, nofollow` header in the Vercel config and the routing test, though the preview header was not independently captured. The preview is protected by Vercel Authentication, so public crawler access can only be verified after production promotion. After production deployment, submit the sitemap in Google Search Console and inspect representative category, Pegasus and product URLs. Crawlability does not guarantee that Google will index every thin or duplicate listing, nor does it control Google's crawl timing.
