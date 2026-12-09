# User manual source

`manual.html` is the source of `docs/BreathDx-User-Manual.pdf`; the screenshots are in `img/`
(taken from the app with demo data only).

To rebuild the PDF (needs Node with `playwright-core`, Google Chrome, and Python with `pypdf`),
run these from this folder:

```bash
node render.js <path-to>/node_modules/playwright-core   # renders cover.pdf and body.pdf
python pages.py                                         # finds each heading's page for the contents
node render.js <path-to>/node_modules/playwright-core   # renders again with the page numbers
python pages.py BreathDx-User-Manual.pdf                # merges cover + body
```

Then copy the result to `docs/` and `landing/downloads/`, and redeploy the landing page.
