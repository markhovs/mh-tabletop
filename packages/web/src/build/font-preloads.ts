import type { HtmlTagDescriptor } from 'vite';

/** The fonts every page shows at once: the latin files of the display and the text face. */
const FONTS = ['fraunces-latin-wght-normal', 'inter-latin-wght-normal'];

/** Links that fetch the fonts along with the stylesheet, so text doesn't change face after it shows. */
export function fontPreloads(fileNames: readonly string[]): HtmlTagDescriptor[] {
  return FONTS.map((font) => {
    const file = fileNames.find((name) => name.includes(`/${font}-`));
    if (file === undefined) throw new Error(`No built font file for ${font}.`);
    return {
      tag: 'link',
      injectTo: 'head',
      attrs: {
        rel: 'preload',
        as: 'font',
        type: 'font/woff2',
        crossorigin: true,
        href: `/${file}`,
      },
    };
  });
}
