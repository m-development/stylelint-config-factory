# stylelint-config-factory

The Site Factory's shared Stylelint config for WordPress block themes. It extends
[`@wordpress/stylelint-config`](https://www.npmjs.com/package/@wordpress/stylelint-config) and adds rules that check
the CSS against the site's own `theme.json`, so a typo in a preset, a breakpoint name or a container width fails the
lint instead of failing silently in the browser.

It also ships `factory-css`, the command that builds a site's CSS. It holds only lint rules and that build command, so it is public: every PC and CI can install it without a token.

## Install

```
npm i -D "github:m-development/stylelint-config-factory#semver:^1.0.0" stylelint@^17
```

Until 1.0.0 is tagged, that range matches nothing: install a release candidate by its tag instead.

```
npm i -D "github:m-development/stylelint-config-factory#v1.0.0-rc4" stylelint@^17
```

Needs Node 22+ and Stylelint 17 (the version `@wordpress/stylelint-config` 27 supports).

`.stylelintrc.json` in the project root:

```json
{
  "extends": "stylelint-config-factory"
}
```

Then:

```
npx stylelint "theme/**/*.css" "plugins/**/*.css"
```

Each CSS file is checked against the nearest `theme.json` above it, so theme CSS needs no setup.

**Block CSS uses the `themeJson` option.** A blocks plugin lives outside the theme folder, so its CSS has no
`theme.json` above it and reports "Cannot check presets: no theme.json found" until you point the rules at the
theme's:

```json
{
  "extends": "stylelint-config-factory",
  "overrides": [
    {
      "files": [ "plugins/**/*.css" ],
      "rules": {
        "factory/known-preset": [ true, { "themeJson": "theme/acme/theme.json" } ],
        "factory/known-custom-media": [ true, { "themeJson": "theme/acme/theme.json" } ],
        "factory/container-sizes": [ true, { "themeJson": "theme/acme/theme.json" } ],
        "factory/strict-spacing": [ true, { "themeJson": "theme/acme/theme.json", "severity": "warning" } ]
      }
    }
  ]
}
```

The `themeJson` path is relative to the folder you run Stylelint from.

## theme.json: breakpoints and container sizes

Both live in `settings.custom`, next to the rest of the tokens:

```json
{
  "version": 3,
  "settings": {
    "custom": {
      "breakpoint": {
        "sm": "600px",
        "md": "782px",
        "lg": "992px",
        "xl": "1280px"
      },
      "container": {
        "sm": "480px",
        "md": "720px",
        "lg": "960px"
      }
    }
  }
}
```

- **`breakpoint`**: name → width, as a string with a unit (`px`, `em` or `rem`). The key is the name you write in CSS:
  `"lg"` is used as `@media (--lg)`. The build writes one `@custom-media --<name> (width >= <width>);` per entry, in
  this order.
- **`container`**: name → width, with the keys `sm`, `md`, `lg`, `xl` (use only what the site needs). Only the
  values are checked: CSS can't use a name in a container query, so you write the number and put the name in a
  comment.
- **`settings.custom.container` is only for container-query sizes. Page widths go in `settings.custom.width`.**
  A theme that already keeps page widths under `container` (`container.wide`, `container.header`, …) moves them:
  `--wp--custom--container--wide` becomes `--wp--custom--width--wide`.
- **No digit runs in names or slugs: `xxl`, not `2xl`.** WordPress splits letters from digits when it writes
  custom properties, so a font size with the slug `2xl` becomes `--wp--preset--font-size--2-xl` and a breakpoint
  `2xl` becomes `--wp--custom--breakpoint--2-xl`, while the custom media name stays `--2xl`. One name written three
  ways is a typo waiting to happen. This applies to every preset slug and every `settings.custom` key.

```css
.site-header {
	padding: 0 var(--wp--preset--spacing--40);

	@media (--lg) {
		padding: var(--wp--preset--spacing--50) var(--wp--preset--spacing--40);
	}
}

.news-list {
	container: news / inline-size;
}

@container news (width >= 720px) /* md */ {

	.news-list__items {
		grid-template-columns: repeat(2, 1fr);
	}
}
```

**For a style that mustn't carry upward, use `@media not (--lg)`.** Raw `max-width` queries are not allowed, and
no second set of "below" names is needed: negating the named breakpoint compiles to `@media (width < 992px)`.
Say in a comment why the style stops there.

```css
.site-header__panel {

	/* below lg the panel is a drop-down sheet */
	@media not (--lg) {
		display: none;
	}
}
```

**Blocks that live in the theme** keep their sources in `src/blocks/<block>/style.css`; the compiled file is
`assets/build/blocks/<block>/style.css`, and block.json points at it:
`"style": "file:../../assets/build/blocks/<block>/style.css"`.

## What it checks

| Rule | Catches | Level |
|---|---|---|
| `@wordpress/stylelint-config` | General style and WordPress conventions | error |
| `factory/known-preset` | `var(--wp--preset--*)` / `var(--wp--custom--*)` that theme.json doesn't generate | error |
| `factory/known-custom-media` | `@media (--name)` that isn't in `settings.custom.breakpoint` | error |
| `media-feature-name-disallowed-list` | Raw `width`, `min-width`, `max-width` in `@media` (the generated `custom-media.css` is exempt) | error |
| `factory/container-sizes` | Unnamed `@container`; a width that isn't in `settings.custom.container` | error |
| `color-no-hex`, `color-named: never` | Raw colours | error |
| `scale-unlimited/declaration-strict-value` | Raw values for `*color`, `font-family`, `font-size` | error |
| `factory/strict-custom-properties` | The same raw colours and font sizes stored in a local custom property (`--x: #fff`) | error |
| `factory/strict-spacing` | A raw `gap`, `margin` or `padding` value that an existing spacing preset covers | warning |

Not linted at all: `prototype/**`, `assets/build/**` and `node_modules/**`, anywhere in the project.

Three changes to the WordPress config:

- **Class names may be BEM.** `@wordpress/stylelint-config` allows only hyphens (`news-list`) and rejects
  `news-list__items`. This config also accepts `block__element`, `block--modifier` and `block__element--modifier`.
- **`@custom-media` is a known at-rule.**
- **`no-descending-specificity` is off.** With nesting it compares selectors from unrelated components
  (`.menu a` against `.social a:hover`). On the three validation themes it raised two false positives and nothing
  real.

A value passes the "raw value" rules when it is a CSS-wide keyword (`inherit`, `unset`, …), `currentcolor` /
`transparent` for colours, or anything built from a custom property: `var(--wp--preset--color--primary)`,
`calc(var(--wp--preset--spacing--40) * -1)`, `color-mix(in srgb, var(--wp--preset--color--primary) 60%, transparent)`.
**A one-off raw value needs a disable comment with a reason**, in this form:

```css
/* stylelint-disable-next-line <rule> -- <reason> */
```

```css
.hero__title {
	/* stylelint-disable-next-line scale-unlimited/declaration-strict-value -- one-off display size, hero only */
	font-size: clamp(2.5rem, 1.5rem + 4vw, 5rem);
}
```

The reason is the point: a value that turns up in a second block isn't a one-off, and becomes a preset or a
`settings.custom` value instead.

### factory/known-preset

Works out the custom properties WordPress generates from theme.json and reports any `var(--wp--preset--…)` or
`var(--wp--custom--…)` that isn't one of them, with the nearest real name:

```
Unknown "--wp--preset--color--primery": theme.json does not generate it (did you mean "--wp--preset--color--primary"?)
```

The hint appears only when a real name is one or two characters away.

What it resolves:

- **Every preset type**: `color`, `gradient`, `duotone`, `font-size`, `font-family`, `text-shadow`, `spacing`,
  `shadow`, `aspect-ratio`, `border-radius`, `dimension`; including presets set per block under `settings.blocks`.
- **Spacing**: `spacingSizes` slugs and the steps `spacingScale` generates (50 is the middle step; they run down
  from 40 and up from 60 in tens, so 5 steps gives `30`–`70`).
- **Slugs the way WordPress writes them.** WordPress kebab-cases every slug and key, and that splits letters from
  digits: font size `2xl` becomes `--wp--preset--font-size--2-xl`, colour `accent2` becomes `…--accent-2`, `h1`
  becomes `…--h-1`. Writing the slug as it appears in theme.json is the usual mistake, and the rule names the fix.
  Better: keep digit runs out of slugs (`xxl`, not `2xl`).
- **`settings.custom`**: camelCase keys to kebab-case, `--` between levels: `custom.lineHeight.body` is
  `--wp--custom--line-height--body`.
- **Core's default presets** (core palette, gradients, font sizes, spacing scale, shadows, aspect ratios) count only
  while theme.json leaves them on. With `"defaultPalette": false`, `var(--wp--preset--color--black)` is an error that
  names the setting. The flags are `color.defaultPalette`, `color.defaultGradients`, `color.defaultDuotone`,
  `typography.defaultFontSizes`, `typography.defaultTextShadowPresets`, `spacing.defaultSpacingSizes`,
  `shadow.defaultPresets` and `dimensions.defaultAspectRatios`. This is stricter than WordPress, which still prints
  the default variables on the page after a theme hides them from the editor.
- **`--wp--style--*`** (`--wp--style--global--content-size`, `--wp--style--block-gap`, …) and every other custom
  property are left alone.

- **Style variations**: presets and custom values defined in `styles/*.json` next to theme.json count as known
  (they exist while that variation is active). A variation can't bring back core defaults the theme turned off.

Not resolved: presets added by plugins in PHP. Written for theme.json version 3 (WordPress 6.6+). Core's defaults
come from `data/core-theme.json`, a copy of WordPress's own theme.json at the tag in `data/core-theme.ref`
(WordPress 7.1.0); `npm run update-core-defaults -- <tag>` moves it to another version.

### factory/known-custom-media

Every `@media (--name)` must be a key of `settings.custom.breakpoint`. Names are case-sensitive.

```
Unknown custom media "--lgg": not in settings.custom.breakpoint (did you mean "--lg"?)
```

### factory/container-sizes

Every `@container` needs a name, and every width in its query (`width`, `min-width`, `max-width`, `inline-size`, in
either syntax, on either side of a range) must equal a value in `settings.custom.container`. Heights and style
queries aren't checked.

```
Name the container: "@container <name> (width >= ...)"
Container width "721px" is not in settings.custom.container (sm: 480px, md: 720px, lg: 960px)
```

### factory/strict-spacing

A raw px or rem value in `gap`, `row-gap`, `column-gap`, `margin*` or `padding*` is a warning only when one of the
site's spacing presets is the same size to within a pixel, and the message names it:

```
Raw spacing "24px" in "padding": a preset covers it, use var(--wp--preset--spacing--50) (1.5rem)
```

Every other raw spacing value passes: design-led pages have dozens of one-off offsets, and a warning on each one
teaches people to stop reading warnings. Sizes are compared in px with 1rem as 16px. Presets without a fixed size
(`clamp()`, `calc()`), negative values, `em`, `%` and viewport units are not compared.

### factory/strict-custom-properties

Applies the colour and font-size checks to local custom properties (every `--name` that isn't `--wp--…`), so a raw
value can't be hidden behind an alias:

```
Raw colour "#fff" in "--card-bg": use a colour preset, var(--wp--preset--color--...)
Raw font size "1.6rem" in "--fs-title": use a font-size preset, var(--wp--preset--font-size--...)
```

- **Colours** are recognised by value, anywhere in it: hex, `rgb()`, `hsl()`, `oklch()` and the other colour
  functions, or a named colour on its own. `--shadow: 0 3px 40px rgb(0 0 0 / 0.15)` fails.
- **Font sizes** can't be told from other lengths by value, so a property counts as a font size when its name says
  so (`--fs-title`, `--title-font-size`, `--text-size-lg`) or when `font-size` or `font` uses it in the same file.
  A raw length under another name, used as a font size from a different file, is not caught.
- **Derived values pass**: anything built from another custom property, such as `calc(var(--u) * 3.125)`,
  `var(--wp--preset--color--base)` or `rgb(from var(--wp--preset--color--primary) r g b / 50%)`.
- Other raw values in custom properties (`--gutter: 20px`, `--speed: 200ms`) are left alone.

### Options

The four rules that read theme.json (`known-preset`, `known-custom-media`, `container-sizes`, `strict-spacing`)
take one option, `themeJson`: the path to the theme.json to check against, relative to
the folder Stylelint runs from. Without it, each CSS file uses the nearest `theme.json` above it. If none is found,
the rule reports that once per file rather than passing.

The rules are also available without the config:

```js
import factoryRules from 'stylelint-config-factory/plugin';

export default {
	plugins: [ ...factoryRules ],
	rules: { 'factory/known-preset': true },
};
```

## factory-css: the build

Installing the config also installs the `factory-css` command, which compiles a site's CSS with
[Lightning CSS](https://lightningcss.dev/) in one Node process.

```
npx factory-css build <theme folder> [--plugins <plugins folder>]
npx factory-css dev   <theme folder> [--plugins <plugins folder>]
```

In a site's `package.json`:

```json
{
  "scripts": {
    "build:css": "factory-css build theme/acme --plugins plugins",
    "dev:css": "factory-css dev theme/acme --plugins plugins",
    "lint:css": "stylelint \"theme/**/*.css\" \"plugins/**/*.css\""
  }
}
```

```
custom-media.css: 4 breakpoints
  css/global.css -> assets/build/css/global.css (851 B)
  plugins/acme-blocks/src/card/style.css -> plugins/acme-blocks/build/card/style.css (93 B)
✓ 2 files compiled in 41 ms
```

1. Reads `settings.custom.breakpoint` from `<theme>/theme.json` and writes `<theme>/src/css/custom-media.css`.
   Nobody edits that file; git-ignore it.
2. Compiles every `.css` file under `<theme>/src/` to the same path under `<theme>/assets/build/`
   (`src/core-blocks/button.css` → `assets/build/core-blocks/button.css`).
3. With `--plugins`, compiles every `.css` file under each `<plugins>/<plugin>/src/` to the same path under that
   plugin's `build/` (`src/card/style.css` → `build/card/style.css`), so block CSS gets the theme's named
   breakpoints too. If wp-scripts also builds the plugin, run it first: it empties `build/` when it starts.

Every file gets nesting, `@custom-media`, browserslist `defaults` targets and minifying, and can use the named
breakpoints without importing anything: the definitions are added to each file as it compiles. An `@media (--name)`
that isn't defined stops the build with the file and line, and the command exits 1. `@import` is left as written,
not inlined.

`dev` builds once, then rebuilds everything whenever theme.json or a source CSS file changes (a full build takes
tens of milliseconds). It doesn't notice a new plugin folder until it is restarted.

From JavaScript: `import { buildCss, watchCss } from 'stylelint-config-factory/build-css';`

## Development

```
npm install
npm test
```

Tests use `node:test` with a fixture site in `test/fixtures/site`: pass cases, fail cases and a one-character typo
for each rule, the whole config against the fixture, and the build command (including watch mode).

## Licence

GPL-2.0-or-later. `data/core-theme.json` is from WordPress (GPL-2.0-or-later).
