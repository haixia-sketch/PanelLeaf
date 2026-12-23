# PanelLeaf

Turn a folder of illustrations and a text file into one offline picture book. Keep the original art, give each speaker a color and check the story page by page.

[**Open the editor**](https://haixia-sketch.github.io/PanelLeaf/) · [Download the offline editor](https://github.com/haixia-sketch/PanelLeaf/releases/latest/download/PanelLeaf.html) · [Download a five-page book](https://github.com/haixia-sketch/PanelLeaf/releases/latest/download/PanelLeaf-example.html) · [简体中文](README.zh-CN.md)

![The PanelLeaf editor showing the lighthouse story, original artwork and export controls](docs/walkthrough.gif)

## Try the story first

The editor opens on *The Last Light*, a little paper boat's journey home. Press **→** to turn a page and **Original** to check the illustration. Change Mira's dialogue color, then choose **Preview** to read the result.

For an offline copy, download `PanelLeaf.html` and open it in a current browser with JavaScript enabled. No packages, account, server or API key are required.

## Make your own book

1. **Add images.** Drop PNG, JPEG or WebP files onto the untouched sample. Each batch follows natural filename order, so `2.png` precedes `10.png`. Later batches append. Use **Help & sample → New from images** to start over after editing.
2. **Import text.** Paste your story or open a TXT file. **Balance paragraphs** uses sentence boundaries if it runs out of paragraphs. **One line per page** groups any extra lines on the last page. Short scripts can leave pages empty. Inspect the proposed split before applying it.
3. **Adjust the lettering.** Start a line with `Mira:` or `米拉：` to assign a speaker. Set colors, size, position and alignment across the book. Overflow moves below the picture. **Split at cursor** puts the remaining text on a new page with the same illustration.
4. **Review each pairing.** Check who is speaking, the action and the setting. **Reorder → Swap art only** fixes two misplaced illustrations without disturbing the text. **Move page** moves both together. Mark each page after checking it. PanelLeaf has no automatic picture matching.
5. **Save project** downloads an editable `.panelleaf` file. Use **Open** to resume. **Export book → Download HTML** creates a separate, self-contained reader. Save the project before refreshing or closing the tab. There is no autosave.

Try the [English](examples/the-last-light.txt) or [Chinese](examples/最后一束灯光.txt) script with the five sample pages. The artwork is drawn by the [included canvas code](web/art.js).

## Read and share

Open an exported book in a browser. Use **← / →**, swipe or enter a page number. **Home / End** jump to the first or last page. **O** toggles the original image and **T** moves the text below it. Full screen depends on browser support.

The editor processes selected files in the browser. It keeps the source image bytes, including any embedded metadata such as location. Check the images, text and sharing rights before distributing either file. If metadata is sensitive, remove it from copies before importing. Only open HTML files from sources you trust.

## Limits and formats

- Up to 120 pages, 96 MiB of total artwork and 48 megapixels per image. Reusing an image counts again. Start smaller on low-memory devices.
- Up to 400,000 UTF-16 code units in the book text. TXT import normalizes line endings and removes a leading byte-order mark. UTF-8 is preferred.
- A project file can be up to 150 MiB. Embedded images make a project or reader larger than its source images.
- The editor exports HTML. It has no cloud sync, EPUB or print layout. Page checks record your own review.

## Run and test

Open `web/index.html` directly to develop. With Node.js 22 or later, run these commands from the repository root. There are no third-party build dependencies.

```sh
node --test tests/core.test.cjs
node build.cjs
```

The build writes `dist/PanelLeaf.html`. [MIT license](LICENSE).
