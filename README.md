# Print Fit Cards

[![CI](https://github.com/watermelon-elite/print-fit-cards/actions/workflows/ci.yml/badge.svg)](https://github.com/watermelon-elite/print-fit-cards/actions/workflows/ci.yml)

**How much clearance does a printed pin need to slide through a hole?** Print one plate with six holes and a matching pin. Test each fit, then repeat the print to see which results hold up for your printer, filament, and slicer profile.

Print Fit Cards generates the models, checks the meshes, and keeps a local test notebook in your browser. No account, backend, or printer connection is required.

![The preview moves a pin from station C to E, then magnifies the gap between the pin and the hole](docs/preview.gif)

[Download the 3MF](https://github.com/watermelon-elite/print-fit-cards/raw/refs/heads/main/output/print-fit-6.00mm-start-0.00-step-0.10.model.3mf) · [Get the STL kit](https://github.com/watermelon-elite/print-fit-cards/raw/refs/heads/main/output/default-kit-mm.zip) · [View a simulated result card](output/pdf/simulated-completed.pdf) · [Run the app](#run-the-app)

## Try the default test

The sample uses a **6.00 mm pin**. Each station adds 0.10 mm to the hole diameter. At C, a 6.20 mm hole leaves 0.20 mm of total clearance, or 0.10 mm on each side when the pin is centered.

| Design dimension in mm | A | B | C | D | E | F |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Hole diameter | 6.00 | 6.10 | 6.20 | 6.30 | 6.40 | 6.50 |
| Diametral clearance | 0.00 | 0.10 | 0.20 | 0.30 | 0.40 | 0.50 |
| Gap per side | 0.00 | 0.05 | 0.10 | 0.15 | 0.20 | 0.25 |

1. **Slice both parts together.** The 3MF places two separate objects on the bed in millimeters. Apply your usual print profile. If using the [plate STL](output/plate-6.00mm-00000001.stl) and [pin STL](output/pin-6.00mm-00000001.stl), import them in millimeters at 100%. Check the flat plate measures 84 × 20 × 4 mm and the upright pin is 18 mm tall.
2. **Cool and orient the print.** Look down at the plate with its clipped corner at the upper left. Count the notches above each hole to identify A through F. Inspect the parts before sanding or drilling.
3. **Start at F, the largest hole.** Insert the end of the pin that faced away from the print bed. Test gently through the full thickness, moving toward A. Use the same pin throughout and stop if a fit requires force.
4. **Record the feel.** Choose **Bind** if the pin fails to pass freely, **Slide** for light guidance with little play, or **Loose** for noticeable side play. Mark damage or obstruction **Invalid** and record the reason. Leave skipped holes untested.

The ZIP includes both STLs, a blank A4 worksheet, a recipe, an inspection report, and printing instructions. Print the worksheet at actual size and check its 50 mm scale bar. The sample QR links point to the [local preview](#run-the-app).

## Run the app

Use Node.js 24 and pnpm 11.25.0. The repository pins the package manager and dependencies.

```sh
git clone https://github.com/watermelon-elite/print-fit-cards.git
cd print-fit-cards
pnpm install --frozen-lockfile --ignore-scripts
pnpm dev
```

Open the URL Vite prints. **View example** opens a simulated job without changing your notebook. To open the QR links embedded in the included samples, serve the production build at [http://localhost:4173/](http://localhost:4173/).

```sh
pnpm build
pnpm preview --host localhost --port 4173 --strictPort
```

<details>
<summary>See the full workspace</summary>

![The workspace shows the geometry, print settings, 3D model, and a linked station table](docs/workspace.png)

</details>

## Design your own test

Choose **Fine** (0–0.25 mm), **Standard** (0–0.50 mm), or **Wide** (0–1.00 mm). Each preset keeps your chosen pin diameter. For a custom range, set the pin to 5–8 mm, starting clearance to 0–0.30 mm, and step to 0.05–0.20 mm. The final clearance can reach 1.00 mm.

- Select a hole to see its dimensions. **Insert pin** shows the nominal geometry. **Fit detail** magnifies the radial gap at a fixed scale. The dimensioned plan also works without WebGL.
- Record the printer, filament, and slicer settings. A blank compensation field means unknown. Enter zero for a known zero.
- Choose **Download kit** for the complete ZIP. The arrow beside it offers the two-object 3MF, individual STLs, and an A4 or Letter PDF.
- The first file export or print job locks the recipe. Use **Fork to edit** for a change in settings. Use **New print job** for a fresh print of the same recipe.

## Compare prints

In these two **simulated** jobs, C slid once and bound once. D slid both times. The notebook marks C as a conflict and D as the first repeatable slide.

![Comparison of two simulated prints with a conflict at C and two slides at D](docs/notebook.png)

A station qualifies as repeatable after at least two completed jobs slide there with no valid contradiction. Invalid and untested results stay visible and outside the denominator. **Revise** preserves a previous result without counting it as another print.

- **Measured clearance** subtracts the pin diameter from the hole diameter on each axis. A missing reading stays blank in CSV and appears as a dash in the notebook.
- **Refine** creates a finer recipe that includes the first observed sliding clearance when a smaller step fits the design limits.
- **Plan transfer** lets you choose two clearances to try in a different part. Record both outcomes later. A fit on the test plate alone cannot establish how a different part will behave.

## Share a card or move your data

A card is a frozen snapshot. Anyone with the QR code or copied link can read its public labels, dimensions, settings, job date, revision, and outcomes. **Save copy** creates a separate local record. Reprint the card after a revision.

| Export | What it carries |
| --- | --- |
| 3MF or STL | Geometry only |
| PDF and QR | Public snapshot. The paper also shows short identifiers. |
| Results CSV | Six rows per current job, including unfinished jobs, measurements, IDs, and setup labels. Excludes notes, photos, spool IDs, and older revisions. |
| Kit ZIP | Printable files and the full recipe, including private setup notes and spool ID |
| Notebook backup | Saved recipes, jobs, history, transfer tests, notes, and referenced photos |

**Keep kits and backups private.** Saved records live in IndexedDB for the current browser profile and origin. Changing the hostname or port opens a different notebook. Use **Local data** to back up before moving or clearing browser data. Restore validates the archive before writing, skips identical records, and stops on conflicting IDs.

### Serve cards on another device

A phone cannot reach a desktop's localhost address. Host the contents of `dist/` at a stable HTTPS address reachable by both devices. By default the app uses its current origin and base path for QR links. For a subdirectory or a separate public card URL, substitute your own addresses in this build command.

```sh
VITE_BASE_PATH=/fit/ VITE_CARD_BASE=https://example.org/fit/ pnpm build
```

Keep that path available for printed cards. The versioned `#fit1=` fragment contains the snapshot, so a scan works with an empty notebook.

## Development and verification

The app uses React, TypeScript, Vite, and Three.js. Dimensions are stored as integer micrometers. [Geometry](src/geometry.ts), [inspection](src/inspect.ts), [3MF packaging](src/threeMF.ts), [card encoding](src/card.ts), and [notebook storage](src/records.ts) are separate modules.

| Command | Check |
| --- | --- |
| `pnpm build` | Strict TypeScript and production bundle |
| `pnpm test` | Geometry, 3MF round trips, storage, cards, refinement, and results |
| `pnpm test:e2e` | Playwright workflows on a production build served under `/fit/` |
| `pnpm samples` | Regenerate the files in `output/` |
| `pnpm check:samples` | Inspect the sample meshes, compare 3MF bytes, and decode both PDF QR codes at 300 dpi |

Browser tests use installed Chrome locally. For Playwright's Chromium, run `pnpm exec playwright install --no-shell chromium`, then `PLAYWRIGHT_CHANNEL=chromium pnpm test:e2e`.

The exporter reopens each STL and checks face area, edge pairing, connectedness, volume, bounds, and cross-sections at Z = 2 mm. The 3MF uses the same checked triangles. Automated checks cover digital files and browser behavior. Verify slicer import, paper scale, camera scanning, and physical fit with your own equipment.
