# Marjoram 4 · Mac project handoff

This is a rebuilt standalone design prototype for the meal planning project. Keep it in its own subfolder next to the Mini session's work. Compare code before merging. No earlier ZIPs, personal browser records or mini files were available to this build.

## Run on the Mac
With Python 3.9+ installed, open Terminal in this folder and run `python3 server.py --open`. Alternatively open Launch.command. No packages or API keys required. Browse to http://127.0.0.1:8765 on that Mac. Stop with Control-C. Opening index.html alone omits URL reading. The server is loopback only. Running on the mini does not give a MacBook access until the backend session integrates it with the household service.

Recipes → New recipe → Read recipe or Type or paste ingredients. Use Paste list for normal lines such as “1 1/2 cups flour” and “2 eggs”. Edit an ingredient first, then select the USDA result, then adjust grams if needed. Text edits reset matches and overrides. Confirm all suggestions, especially raw vs cooked, edible portions, salt, packed cups and ingredient state. One food per line. Enter a weighed amount for ranges and uncertain measures. The column is grams for the complete recipe. Total nutrients are sums of grams times nutrients per 100 g, divided by recipe yield for each serving. A dash indicates missing data. The weekly dashboard counts servings eaten, including leftovers. No cooking losses, evaporation or absorption adjustments.

URL reader supports public HTML with schema.org Recipe JSON-LD, including nested graph and step data. It selects the first recipe with ingredients. Review title, yield, minutes, source, category tags, steps and food matches. Photo links open separately. Some sites block readers, require JavaScript, or omit structured data. The fallback is paste. Test link https://www.bbcgoodfood.com/recipes/easy-pancakes . “Makes 12” is a count of pancakes, so choose the number of people.

## Data and boundaries
Use Recipes → Export data before switching browsers or machines. The JSON export is a transfer artifact for the developer. There is no restore UI yet. Browser local storage is origin-specific, limited in size, and unsuitable for the household archive. Do not load the 100 real recipes until persistent storage and backups are verified. No production synchronization, Inkling connection, or Reminders Shortcut is included. Groceries exports via clipboard and email draft. Ingredients are grouped by parsed name and unit, using available weights. Manual overrides persist, so review after schedule changes. Templates replace the selected week including absences. Recipe edits affect previous plans. Sample meals are incomplete examples.

## Files
- index.html, style.css, app.js implement the planner and nutrition editor
- server.py handles local preview and public recipe extraction
- foods.js contains the offline catalog. build_foods.py rebuilds it from extracted USDA CSVs
- photos and photos.txt contain demo images and the IDs from https://images.unsplash.com/photo-{id}?w=500&q=82
- PROJECT.md records requirements and next steps. RESEARCH.md records sources
- week.jpg, editor.jpg and import.jpg show the prototype

## Checks
Run `python3 -m unittest test_reader`. The cloud session also tested Chromium recipe extraction from a downloaded page, entry of 125 g flour, 100 g eggs and 120 ml milk, recipe saving and reload, six tabs and a leftover headcount change. Live HTTPS extraction from BBC Good Food returned Easy pancakes. Mac Safari and launch permissions remain untested.
