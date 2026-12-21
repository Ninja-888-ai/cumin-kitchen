# Recipe import from scanned PDFs

How we add recipes from scanned PDFs (printed pages, handwritten notes,
cookbook pages, meal-kit cards) to the live app. Used in December 2026 for
10 PDFs: about 100 recipes found, about 2/3 already in the app, 34 added.

**Privacy.** The repo is public. Recipes, page text, images, data files and
ledgers hold family names and never go into git. `/Recipes/` is in the
local `.git/info/exclude`. Work in a scratch folder outside the repo; keep
the ledger next to the earlier ones (outside git).

## Tools (Mac mini)
| Tool | What it does |
|---|---|
| `ocr.swift` | PDF → text per page: the PDF text layer and macOS Vision OCR. Build: `swiftc -O ocr.swift -o ocr` |
| `render.swift` | PDF pages → JPEG, to read a page as an image. Build: `swiftc -O render.swift -o render`. Run: `render <pdf> <out-prefix> <page> [<page> …]` |
| `split_pages.py` | OCR output → `p<N>.txt` per page; prints the first lines of each page |
| `extract.py` | Printed pages → recipe JSON with the local model (Ollama, `inkling-2-mini`, about 10-35 s a recipe) |
| `verify.py` | Checks every ingredient line and step from the model is in the page text |
| `load.py` | Creates new ingredients and recipes through the app API. `--dry` first; a ledger stops duplicates on a rerun |
| `example_data.py` | Shape of the data file `load.py` reads |

## Steps
1. **Find the files.** The newest PDFs in `Recipes/` (`ls -lt`). Copy each to a scratch folder.
2. **OCR.** `ocr <file.pdf> > file.txt`, then `split_pages.py file.txt pages/`. Several PDFs can run at the same time.
3. **List recipes and duplicates.** From the page heads, list the recipes (some span 2 pages; one page can hold 2-3). Get the app's recipe names (`GET /api/foods?kind=composed&limit=500`). For a name that matches, compare the first ingredient lines with the recipe's notes ("Original ingredients"). Same recipe → skip it. In December most pages were printouts of Word files already imported.
4. **Sort the new pages.**
   - Printed, one column → `extract.py`.
   - Handwritten, two-column ingredient tables, meal-kit cards (amounts in a table on the back, often rotated), and any page where OCR reads "tsp" as "top"/"tip" → read the page image (`render`) and write the recipe by hand.
5. **Extract printed pages.** Write `jobs.json` (`{"key": ["pages/p10.txt", "pages/p11.txt"]}`), run `extract.py jobs.json out.json` in the background, then `verify.py jobs.json out.json`. Lines it flags are usually OCR fixes; read the image when an amount or name changed. The model is accurate on printed text and wrong on handwriting (it turned cornstarch into coriander and changed amounts).
6. **Write the data file** (copy `example_data.py`, outside git). For each recipe: the app ingredient for each line (use existing ones; get the list from `GET /api/foods?kind=leaf`), the original lines and steps, tags, role, servings.
7. **Dry run.** `load.py data.py --ledger <ledger.json> --dry`. Fix every "NO PORTION" and "MISSING" line.
8. **Back up, then load.** The nightly backup (02:50) is enough if nothing was imported since. `load.py data.py --ledger <ledger.json>`.
9. **Check.** For each new recipe: ingredient grams look right (no 600 g of salad leaves), steps present, kcal per portion plausible. `GET /api/foods/<id>`.
10. **Write down** the count and the ledger in `STATUS.md`.

## Rules we used (agreed with Neeraj)
1. Keep the source: every recipe's notes have the original ingredient lines, where it came from (file and page) and an `Import ID`.
2. No servings in the source → stand-in 4 and tag `servings missing`.
3. A guess (a range like "3-4 tbsp", "1 can", "a splash", a crossed-out amount, no amount) → tag `check amounts` and a `CHECK:` line in the notes saying what was used.
4. No amount at all → the ingredient is stored "to taste".
5. Optional add-ons (meal kit "add chicken") are left out of the ingredients and named in the check note.
6. Tags follow the existing ones (`Indian food`, `Desserts`, `Salads`, `vegetarian`, `vegan`, `baking`, `chicken` …). Names keep the person who gave the recipe, in brackets.
7. Store brand names (Longo's, HelloFresh spice blends) stay in the original lines; the ingredient is the plain food.

## App behaviour to know
1. `error.invalid_body` (HTTP 400) is returned for any validation error, not only bad JSON. Test one ingredient at a time to find the cause.
2. The unit `pinch` is refused unless the ingredient has a `pinch` portion (only Salt has one). Use 1/16 tsp (`0.0625 tsp`).
3. Garlic uses the unit `clove`, not `piece`.
4. A volume unit uses the ingredient's ml density and ignores the grams you send. Explicit grams work only where no portion applies (for example `1 piece` of cauliflower = 600 g).
5. A wrong density changes every recipe that uses the ingredient. Saved recipes keep their old grams: after a density fix, save each recipe that uses it again (PUT with the same fields and grams 0).
6. New ingredients: the app's matcher (`POST /api/import/extract`) gives FDC nutrition for some foods (bulgur, sunflower oil, Greek yogurt, chicken breast) and wrong matches for others (almond flour → flour, golden syrup → maple syrup). Accept only a pick you checked; create the rest without nutrition.
