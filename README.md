# stylelint-config-factory

The Site Factory's shared Stylelint config for WordPress block themes. It extends
[`@wordpress/stylelint-config`](https://www.npmjs.com/package/@wordpress/stylelint-config) and adds rules that check
the CSS against the site's own `theme.json`, so a typo in a preset, a breakpoint name or a container width fails the
lint instead of failing silently in the browser.

It holds only lint rules and a build script, so it is public: every PC and CI can install it without a token.

## Install

```
npm i -D github:m-development/stylelint-config-factory#v1.0.0-rc1 stylelint@^17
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

Each CSS file is checked against the nearest `theme.json` above it, so theme CSS needs no setup. CSS that lives
outside the theme folder (a blocks plugin) has no `theme.json` above it and reports "Cannot check presets: no
theme.json found" until you point the rules at one:

```json
{
  "extends": "stylelint-config-factory",
  "overrides": [
    {
      "files": [ "plugins/**/*.css" ],
      "rules": {
        "factory/known-preset": [ true, { "themeJson": "theme/acme/theme.json" } ],
        "factory/known-custom-media": [ true, { "themeJson": "theme/acme/theme.json" } ],
        "factory/container-sizes": [ true, { "themeJson": "theme/acme/theme.json" } ]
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
        "c-sm": "480px",
        "c-md": "720px",
        "c-lg": "960px"
      }
    }
  }
}
```

- **`breakpoint`**: name → width, as a string with a unit (`px`, `em` or `rem`). The key is the name you write in CSS:
  `"lg"` is used as `@media (--lg)`. The build writes one `@custom-media --<name> (width >= <width>);` per entry, in
  this order.
- **`container`**: name → width. Only the values are checked: CSS can't use a name in a container query, so you
  write the number and put the name in a comment.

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

@container news (width >= 720px) /* c-md */ {

	.news-list__items {
		grid-template-columns: repeat(2, 1fr);
	}
}
```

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
| `factory/strict-spacing` | Raw values for `gap`, `margin`, `padding` (`0` and `auto` allowed) | warning |

Not linted at all: `prototype/**`, `assets/build/**` and `node_modules/**`, anywhere in the project.

Two changes to the WordPress config:

- **Class names may be BEM.** `@wordpress/stylelint-config` allows only hyphens (`news-list`) and rejects
  `news-list__items`. This config also accepts `block__element`, `block--modifier` and `block__element--modifier`.
- **`@custom-media` is a known at-rule.**

A value passes the "raw value" rules when it is a CSS-wide keyword (`inherit`, `unset`, …), `currentcolor` /
`transparent` for colours, or anything built from a custom property: `var(--wp--preset--color--primary)`,
`calc(var(--wp--preset--spacing--40) * -1)`, `color-mix(in srgb, var(--wp--preset--color--primary) 60%, transparent)`.
For a one-off value that has no preset, say why and switch the rule off for that line:

```css
.hero__title {
	/* stylelint-disable-next-line scale-unlimited/declaration-strict-value -- one-off display size, hero only */
	font-size: clamp(2.5rem, 1.5rem + 4vw, 5rem);
}
```

### factory/known-preset

Works out the custom properties WordPress generates from theme.json and reports any `var(--wp--preset--…)` or
`var(--wp--custom--…)` that isn't one of them, with the nearest real name:

```
Unknown "--wp--preset--color--primery": theme.json does not generate it (did you mean "--wp--preset--color--primary"?)
```

What it resolves:

- **Every preset type**: `color`, `gradient`, `duotone`, `font-size`, `font-family`, `text-shadow`, `spacing`,
  `shadow`, `aspect-ratio`, `border-radius`, `dimension`; including presets set per block under `settings.blocks`.
- **Spacing**: `spacingSizes` slugs and the steps `spacingScale` generates (50 is the middle step; they run down
  from 40 and up from 60 in tens, so 5 steps gives `30`–`70`).
- **Slugs the way WordPress writes them.** WordPress kebab-cases every slug and key, and that splits letters from
  digits: font size `2xl` becomes `--wp--preset--font-size--2-xl`, colour `accent2` becomes `…--accent-2`, `h1`
  becomes `…--h-1`. Writing the slug as it appears in theme.json is the usual mistake, and the rule names the fix.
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

Not resolved: presets added by style variations (`styles/*.json`) or by plugins in PHP. Written for theme.json
version 3 (WordPress 6.6+). Core's defaults come from `data/core-theme.json`, a copy of WordPress's own theme.json;
refresh it with `npm run update-core-defaults`.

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
Container width "721px" is not in settings.custom.container (c-sm: 480px, c-md: 720px, c-lg: 960px)
```

### factory/strict-spacing

`gap`, `row-gap`, `column-gap`, `margin*` and `padding*` take `0`, `auto`, a keyword, or a value built from a custom
property. Anything else is a warning.

### Options

The three theme.json rules take one option, `themeJson`: the path to the theme.json to check against, relative to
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

## tools/build-css.mjs

Compiles a theme's CSS with [Lightning CSS](https://lightningcss.dev/) in one Node process. It lives here for the
validation test and moves to the starter (`scripts/build-css.mjs`) afterwards.

```
node tools/build-css.mjs <theme folder>
```

```
custom-media.css: 4 breakpoints
  css/global.css -> assets/build/css/global.css (851 B)
✓ 1 file compiled in 41 ms
```

1. Reads `settings.custom.breakpoint` from `<theme>/theme.json` and writes `<theme>/src/css/custom-media.css`.
   Nobody edits that file; git-ignore it.
2. Compiles every `.css` file under `<theme>/src/` to the same path under `<theme>/assets/build/`
   (`src/core-blocks/button.css` → `assets/build/core-blocks/button.css`): nesting, `@custom-media`, browserslist
   `defaults` targets, minified.

Every file can use the named breakpoints without importing anything: the script adds the definitions to each file
as it compiles. An `@media (--name)` that isn't defined stops the build with the file and line, and the script
exits 1. `@import` is left as written, not inlined.

It needs `lightningcss` and `browserslist`, which are dev dependencies of this repo (installing the config in a
site doesn't pull them in): run it from a clone after `npm install`.

## Development

```
npm install
npm test
```

Tests use `node:test` with a fixture site in `test/fixtures/site`: pass cases, fail cases and a one-character typo
for each rule, the whole config against the fixture, and the build script.

## Licence

GPL-2.0-or-later. `data/core-theme.json` is from WordPress (GPL-2.0-or-later).
