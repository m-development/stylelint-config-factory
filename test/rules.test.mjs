import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { THEME, lint } from './helpers.mjs';

const outsideAnyTheme = path.join( os.tmpdir(), 'stylelint-config-factory-no-theme', 'a.css' );
const texts = ( warnings ) => warnings.map( ( w ) => w.text );

describe( 'factory/known-preset', () => {
	const rules = { 'factory/known-preset': true };
	const check = ( code, options ) => lint( code, rules, options );

	const pass = {
		'theme colour': 'a { color: var(--wp--preset--color--primary); }',
		'kebab-cased slug (accent2 -> accent-2)': 'a { color: var(--wp--preset--color--accent-2); }',
		'kebab-cased slug (2xl -> 2-xl)': 'a { font-size: var(--wp--preset--font-size--2-xl); }',
		'spacingSizes slug': 'a { padding: var(--wp--preset--spacing--gutter); }',
		'spacingScale step': 'a { padding: var(--wp--preset--spacing--30) var(--wp--preset--spacing--70); }',
		'custom, camelCase key': 'a { line-height: var(--wp--custom--line-height--body); }',
		'custom, top level': 'a { height: var(--wp--custom--header-height); }',
		'custom breakpoint value': 'a { max-width: var(--wp--custom--breakpoint--lg); }',
		'--wp--style--* is always allowed': 'a { max-width: var(--wp--style--global--content-size); gap: var(--wp--style--block-gap); }',
		'core default left on (gradient)': 'a { background: var(--wp--preset--gradient--vivid-cyan-blue-to-vivid-purple); }',
		'core default left on (aspect ratio)': 'a { aspect-ratio: var(--wp--preset--aspect-ratio--16-9); }',
		'block-level preset': 'a { color: var(--wp--preset--color--button-only); }',
		'preset from a style variation (styles/dark.json)': 'a { color: var(--wp--preset--color--night); box-shadow: var(--wp--custom--glow) currentcolor; }',
		'with a fallback': 'a { color: var(--wp--preset--color--primary, currentColor); }',
		'inside calc()': 'a { margin: calc(var(--wp--preset--spacing--40) * -1); }',
		'other custom properties': 'a { color: var(--my-colour); width: var(--wp-admin-theme-color); }',
	};
	for ( const [ name, code ] of Object.entries( pass ) ) {
		it( `passes: ${ name }`, async () => assert.deepEqual( texts( await check( code ) ), [] ) );
	}

	const fail = {
		'unknown colour': [ 'a { color: var(--wp--preset--color--secondary); }', /Unknown "--wp--preset--color--secondary"/ ],
		'slug as written in theme.json, not as WordPress outputs it': [ 'a { font-size: var(--wp--preset--font-size--2xl); }', /did you mean "--wp--preset--font-size--2-xl"/ ],
		'spacing step outside the scale': [ 'a { padding: var(--wp--preset--spacing--80); }', /--wp--preset--spacing--80/ ],
		'core colour while defaultPalette is false': [ 'a { color: var(--wp--preset--color--black); }', /core default, turned off by settings\.color\.defaultPalette: false/ ],
		'core font size while defaultFontSizes is false': [ 'a { font-size: var(--wp--preset--font-size--x-large); }', /settings\.typography\.defaultFontSizes: false/ ],
		'unknown preset type': [ 'a { color: var(--wp--preset--colour--primary); }', /did you mean "--wp--preset--color--primary"/ ],
		'unknown custom value': [ 'a { height: var(--wp--custom--footer-height); }', /Unknown "--wp--custom--footer-height"/ ],
		'custom key written in camelCase': [ 'a { line-height: var(--wp--custom--lineHeight--body); }', /--wp--custom--lineHeight--body/ ],
		'inside a fallback': [ 'a { color: var(--x, var(--wp--preset--color--nope)); }', /--wp--preset--color--nope/ ],
		'in an at-rule': [ '@container card (width >= var(--wp--custom--container--xl)) { a { top: 0; } }', /--wp--custom--container--xl/ ],
	};
	for ( const [ name, [ code, expected ] ] of Object.entries( fail ) ) {
		it( `fails: ${ name }`, async () => {
			const warnings = await check( code );
			assert.equal( warnings.length, 1 );
			assert.equal( warnings[ 0 ].rule, 'factory/known-preset' );
			assert.equal( warnings[ 0 ].severity, 'error' );
			assert.match( warnings[ 0 ].text, expected );
		} );
	}

	it( 'typo, one character off: primery -> names the right preset and points at the name', async () => {
		const [ warning, ...rest ] = await check( 'a {\n\tcolor: var(--wp--preset--color--primery);\n}' );
		assert.equal( rest.length, 0 );
		assert.match( warning.text, /Unknown "--wp--preset--color--primery".*did you mean "--wp--preset--color--primary"\?/ );
		assert.deepEqual( [ warning.line, warning.column ], [ 2, 13 ] );
	} );

	it( 'typo, one character off: spacing--4 (for 40)', async () => {
		const warnings = await check( 'a { margin: var(--wp--preset--spacing--4); }' );
		assert.match( warnings[ 0 ].text, /did you mean "--wp--preset--spacing--40"\?/ );
	} );

	it( 'no hint when nothing is close: a wrong name is not "corrected" to an unrelated one', async () => {
		const [ warning ] = await check( 'a { color: var(--wp--preset--color--secondary); }' );
		assert.ok( ! warning.text.includes( 'did you mean' ), warning.text );
		const [ far ] = await check( 'a { color: var(--wp--preset--color--bass); }' );
		assert.match( far.text, /did you mean "--wp--preset--color--base"/ );
		const [ three ] = await check( 'a { color: var(--wp--preset--color--prmr); }' );
		assert.ok( ! three.text.includes( 'did you mean' ), 'three edits away is not a hint' );
	} );

	it( 'reports every unknown name in a declaration', async () => {
		const warnings = await check( 'a { padding: var(--wp--preset--spacing--1) var(--wp--preset--spacing--40) var(--wp--preset--spacing--2); }' );
		assert.equal( warnings.length, 2 );
	} );

	it( 'themeJson option: an explicit path wins over the search', async () => {
		const option = [ true, { themeJson: path.join( THEME, 'theme.json' ) } ];
		const good = await lint( 'a { color: var(--wp--preset--color--primary); }', { 'factory/known-preset': option }, { file: outsideAnyTheme } );
		const bad = await lint( 'a { color: var(--wp--preset--color--primery); }', { 'factory/known-preset': option }, { file: outsideAnyTheme } );
		assert.equal( good.length, 0 );
		assert.equal( bad.length, 1 );
	} );

	it( 'no theme.json: one clear error instead of passing silently', async () => {
		const warnings = await check( 'a { color: var(--wp--preset--color--primary); }', { file: outsideAnyTheme } );
		assert.equal( warnings.length, 1 );
		assert.match( warnings[ 0 ].text, /Cannot check presets: no theme\.json found above/ );
	} );

	it( 'themeJson option pointing nowhere: one clear error', async () => {
		const warnings = await lint( 'a { top: 0; }', { 'factory/known-preset': [ true, { themeJson: 'does/not/exist/theme.json' } ] } );
		assert.match( warnings[ 0 ].text, /Cannot check presets: theme\.json not found at/ );
	} );
} );

describe( 'factory/known-custom-media', () => {
	const rules = { 'factory/known-custom-media': true };
	const check = ( code, options ) => lint( code, rules, options );

	const pass = {
		'defined name': '@media (--lg) { a { top: 0; } }',
		'every defined name': '@media (--sm) { a { top: 0; } } @media (--md) { a { top: 0; } } @media (--xl) { a { top: 0; } }',
		'combined with another feature': '@media (--md) and (prefers-reduced-motion: no-preference) { a { top: 0; } }',
		'negated': '@media not (--lg) { a { top: 0; } }',
		'nested in a rule': 'a { @media (--lg) { top: 0; } }',
		'no custom media at all': '@media print { a { top: 0; } } @media (prefers-color-scheme: dark) { a { top: 0; } }',
		'a name in a comment is not a use': '@media (--lg) /* was (--tablet) */ { a { top: 0; } }',
		'@container style queries are not custom media': '@container card style(--featured: true) { a { top: 0; } }',
	};
	for ( const [ name, code ] of Object.entries( pass ) ) {
		it( `passes: ${ name }`, async () => assert.deepEqual( texts( await check( code ) ), [] ) );
	}

	const fail = {
		'undefined name': [ '@media (--tablet) { a { top: 0; } }', /Unknown custom media "--tablet".*defined: --sm, --md, --lg, --xl/ ],
		'a size the site does not use': [ '@media (--2xl) { a { top: 0; } }', /Unknown custom media "--2xl"/ ],
		'wrong case': [ '@media (--LG) { a { top: 0; } }', /Unknown custom media "--LG"/ ],
		'one bad name among good ones': [ '@media (--md) and (--wide) { a { top: 0; } }', /"--wide"/ ],
		'nested in a rule': [ 'a { @media (--desktop) { top: 0; } }', /"--desktop"/ ],
	};
	for ( const [ name, [ code, expected ] ] of Object.entries( fail ) ) {
		it( `fails: ${ name }`, async () => {
			const warnings = await check( code );
			assert.equal( warnings.length, 1 );
			assert.equal( warnings[ 0 ].rule, 'factory/known-custom-media' );
			assert.equal( warnings[ 0 ].severity, 'error' );
			assert.match( warnings[ 0 ].text, expected );
		} );
	}

	it( 'typo, one character off: --lgg -> did you mean --lg, pointing at the name', async () => {
		const [ warning, ...rest ] = await check( '@media (--lgg) {\n\ta { top: 0; }\n}' );
		assert.equal( rest.length, 0 );
		assert.match( warning.text, /Unknown custom media "--lgg".*did you mean "--lg"\?/ );
		assert.deepEqual( [ warning.line, warning.column ], [ 1, 9 ] );
	} );

	it( 'typo, one character off: --m (for --md)', async () => {
		const warnings = await check( '@media (--m) { a { top: 0; } }' );
		assert.equal( warnings.length, 1 );
		assert.match( warnings[ 0 ].text, /did you mean/ );
	} );

	it( 'no theme.json: one clear error', async () => {
		const warnings = await check( '@media (--lg) { a { top: 0; } }', { file: outsideAnyTheme } );
		assert.match( warnings[ 0 ].text, /Cannot check custom media: no theme\.json found above/ );
	} );
} );

describe( 'factory/container-sizes', () => {
	const rules = { 'factory/container-sizes': true };
	const check = ( code, options ) => lint( code, rules, options );

	const pass = {
		'named, range syntax, size from the set': '@container news (width >= 720px) /* md */ { a { top: 0; } }',
		'every size in the set': '@container news (width >= 480px) { a { top: 0; } } @container news (width >= 960px) { a { top: 0; } }',
		'min-width syntax': '@container news (min-width: 720px) { a { top: 0; } }',
		'value first': '@container news (720px <= width) { a { top: 0; } }',
		'two-sided range': '@container news (480px <= width < 960px) { a { top: 0; } }',
		'two conditions': '@container news (width >= 480px) and (width < 720px) { a { top: 0; } }',
		'inline-size': '@container news (inline-size >= 720px) { a { top: 0; } }',
		'same size written differently': '@container news (width >= 720.0PX) { a { top: 0; } }',
		'height queries are not checked': '@container news (height >= 333px) { a { top: 0; } }',
		'named style query': '@container card style(--featured: true) { a { top: 0; } }',
		'a width in a comment is not checked': '@container news (width >= 720px) /* was 700px */ { a { top: 0; } }',
	};
	for ( const [ name, code ] of Object.entries( pass ) ) {
		it( `passes: ${ name }`, async () => assert.deepEqual( texts( await check( code ) ), [] ) );
	}

	const fail = {
		'unnamed': [ '@container (width >= 720px) { a { top: 0; } }', [ /Name the container/ ] ],
		'unnamed, negated': [ '@container not (width >= 720px) { a { top: 0; } }', [ /Name the container/ ] ],
		'unnamed style query': [ '@container style(--featured: true) { a { top: 0; } }', [ /Name the container/ ] ],
		'width outside the set': [ '@container news (width >= 700px) { a { top: 0; } }', [ /Container width "700px" is not in settings\.custom\.container \(sm: 480px, md: 720px, lg: 960px\)/ ] ],
		'min-width outside the set': [ '@container news (min-width: 640px) { a { top: 0; } }', [ /"640px"/ ] ],
		'right number, wrong unit': [ '@container news (width >= 720em) { a { top: 0; } }', [ /"720em"/ ] ],
		'one bad side of a range': [ '@container news (480px <= width < 900px) { a { top: 0; } }', [ /"900px"/ ] ],
		'one bad condition of two': [ '@container news (width >= 480px) and (max-width: 719px) { a { top: 0; } }', [ /"719px"/ ] ],
		'inline-size outside the set': [ '@container news (inline-size > 30rem) { a { top: 0; } }', [ /"30rem"/ ] ],
		'unnamed and outside the set': [ '@container (width >= 700px) { a { top: 0; } }', [ /Name the container/, /"700px"/ ] ],
	};
	for ( const [ name, [ code, expected ] ] of Object.entries( fail ) ) {
		it( `fails: ${ name }`, async () => {
			const warnings = await check( code );
			assert.equal( warnings.length, expected.length, texts( warnings ).join( ' | ' ) );
			expected.forEach( ( pattern, i ) => {
				assert.equal( warnings[ i ].rule, 'factory/container-sizes' );
				assert.equal( warnings[ i ].severity, 'error' );
				assert.match( warnings[ i ].text, pattern );
			} );
		} );
	}

	it( 'typo, one character off: 721px (for 720px), pointing at the number', async () => {
		const [ warning, ...rest ] = await check( '@container news (width >= 721px) {\n\ta { top: 0; }\n}' );
		assert.equal( rest.length, 0 );
		assert.match( warning.text, /Container width "721px" is not in settings\.custom\.container/ );
		assert.deepEqual( [ warning.line, warning.column, warning.endColumn ], [ 1, 27, 32 ] );
	} );

	it( 'typo, one character off: 72px and 7200px', async () => {
		assert.equal( ( await check( '@container news (width >= 72px) { a { top: 0; } }' ) ).length, 1 );
		assert.equal( ( await check( '@container news (width >= 7200px) { a { top: 0; } }' ) ).length, 1 );
	} );

	it( 'no theme.json: one clear error', async () => {
		const warnings = await check( '@container news (width >= 720px) { a { top: 0; } }', { file: outsideAnyTheme } );
		assert.match( warnings[ 0 ].text, /Cannot check container sizes: no theme\.json found above/ );
	} );
} );

/* The fixture's spacing presets: 30 = 0.67rem (10.72px), 40 = 1rem, 50 = 1.5rem, 60 = 2.25rem, 70 = 3.38rem,
 * and "gutter", a clamp() that has no single size. Core's defaults are off. */
describe( 'factory/strict-spacing', () => {
	const rules = { 'factory/strict-spacing': true };
	const check = ( code, options ) => lint( code, rules, options );

	const pass = [
		'a { margin: 0; }',
		'a { margin: 0 auto; }',
		'a { gap: var(--wp--preset--spacing--40); }',
		'a { margin-block-start: calc(var(--wp--preset--spacing--40) * -1); }',
		'a { margin-inline: auto; padding: inherit; row-gap: normal; }',
		// raw values no preset covers
		'a { margin: 12.5px; }',
		'a { padding: 2rem 0.5rem; }',
		'a { gap: 20px; }',
		'a { padding: 18px 14px 13px; }',
		'a { column-gap: 58px; }',
		'a { padding: calc(1rem + 2px); }',
		// units that are not a fixed size
		'a { padding: 1em 5%; margin: 2vw; }',
		// negative values and other properties are not checked
		'a { margin-top: -16px; }',
		'a { width: 16px; top: 24px; border-width: 1px; }',
	];
	for ( const code of pass ) {
		it( `passes: ${ code }`, async () => assert.deepEqual( texts( await check( code ) ), [] ) );
	}

	const fail = {
		'a { margin: 16px; }': [ /Raw spacing "16px" in "margin": a preset covers it, use var\(--wp--preset--spacing--40\) \(1rem\)/ ],
		'a { padding: 1rem; }': [ /Raw spacing "1rem" in "padding": a preset covers it, use var\(--wp--preset--spacing--40\)$/ ],
		'a { gap: 1.5rem; }': [ /use var\(--wp--preset--spacing--50\)/ ],
		'a { row-gap: 24px; }': [ /use var\(--wp--preset--spacing--50\) \(1\.5rem\)/ ],
		'a { padding-inline-start: 36px; }': [ /use var\(--wp--preset--spacing--60\) \(2\.25rem\)/ ],
		'a { margin: 0 auto 24px; }': [ /"24px"/ ],
		'a { padding: 1rem 24px 3px 36px; }': [ /"1rem"/, /"24px"/, /"36px"/ ],
		'a { margin-bottom: 1rem !important; }': [ /"1rem"/ ],
	};
	for ( const [ code, expected ] of Object.entries( fail ) ) {
		it( `fails: ${ code }`, async () => {
			const warnings = await check( code );
			assert.equal( warnings.length, expected.length, texts( warnings ).join( ' | ' ) );
			expected.forEach( ( pattern, i ) => {
				assert.equal( warnings[ i ].rule, 'factory/strict-spacing' );
				assert.match( warnings[ i ].text.replace( ' (factory/strict-spacing)', '' ), pattern );
			} );
		} );
	}

	it( 'within a pixel of a preset counts: 15px, 17px and 0.95rem are "1rem"; 14.9px and 17.1px are not', async () => {
		for ( const value of [ '15px', '17px', '0.95rem', '1.0625rem' ] ) {
			const warnings = await check( `a { margin: ${ value }; }` );
			assert.equal( warnings.length, 1, value );
			assert.match( warnings[ 0 ].text, /--wp--preset--spacing--40/ );
		}
		for ( const value of [ '14.9px', '17.1px', '0.9rem' ] ) {
			assert.equal( ( await check( `a { margin: ${ value }; }` ) ).length, 0, value );
		}
	} );

	it( 'names the nearest preset when two are within a pixel', async () => {
		const theme = path.join( os.tmpdir(), `factory-spacing-${ process.pid }` );
		fs.mkdirSync( theme, { recursive: true } );
		fs.writeFileSync( path.join( theme, 'theme.json' ), JSON.stringify( { version: 3, settings: { spacing: { defaultSpacingSizes: false, spacingSizes: [ { slug: 'a', size: '4px' }, { slug: 'b', size: '5.5px' } ] } } } ) );
		const warnings = await check( 'a { margin: 5px; }', { file: path.join( theme, 'a.css' ) } );
		fs.rmSync( theme, { recursive: true, force: true } );
		assert.equal( warnings.length, 1 );
		assert.match( warnings[ 0 ].text, /--wp--preset--spacing--b/ );
	} );

	it( 'core default spacing counts while the theme leaves it on', async () => {
		const theme = path.join( os.tmpdir(), `factory-spacing-core-${ process.pid }` );
		fs.mkdirSync( theme, { recursive: true } );
		fs.writeFileSync( path.join( theme, 'theme.json' ), JSON.stringify( { version: 3 } ) );
		const warnings = await check( 'a { margin: 1.5rem; padding: 13px; }', { file: path.join( theme, 'a.css' ) } );
		fs.rmSync( theme, { recursive: true, force: true } );
		assert.equal( warnings.length, 1 );
		assert.match( warnings[ 0 ].text, /--wp--preset--spacing--50/ );
	} );

	it( 'a theme whose presets have no fixed size (calc, clamp) reports nothing', async () => {
		const theme = path.join( os.tmpdir(), `factory-spacing-calc-${ process.pid }` );
		fs.mkdirSync( theme, { recursive: true } );
		fs.writeFileSync( path.join( theme, 'theme.json' ), JSON.stringify( { version: 3, settings: { spacing: { defaultSpacingSizes: false, spacingSizes: [ { slug: 'md', size: 'calc(var(--wp--custom--u) * 1.25)' } ] } } } ) );
		const warnings = await check( 'a { margin: 20px; padding: 1.25rem; }', { file: path.join( theme, 'a.css' ) } );
		fs.rmSync( theme, { recursive: true, force: true } );
		assert.equal( warnings.length, 0 );
	} );

	it( 'no theme.json: one clear message', async () => {
		const warnings = await check( 'a { margin: 16px; }', { file: outsideAnyTheme } );
		assert.match( warnings[ 0 ].text, /Cannot check spacing: no theme\.json found above/ );
	} );
} );

describe( 'factory/strict-custom-properties', () => {
	const rules = { 'factory/strict-custom-properties': true };
	const check = ( code ) => lint( code, rules );

	const pass = {
		'a preset': ':root { --card-bg: var(--wp--preset--color--base); }',
		'a derived length': ':root { --header-height: calc(var(--u) * 3.125); }',
		'a derived colour': ':root { --tint: color-mix(in srgb, var(--wp--preset--color--primary) 60%, transparent); }',
		'a relative colour from a preset': ':root { --veil: rgb(from var(--wp--preset--color--primary) r g b / 50%); }',
		'a font size from a preset': ':root { --fs-title: var(--wp--preset--font-size--lg); }',
		'a font size derived from a preset': ':root { --fs-title: calc(var(--wp--preset--font-size--lg) * 1.2); }',
		'keywords': ':root { --card-bg: transparent; --ink: currentcolor; --fs-title: inherit; }',
		'a raw length that is not a font size': ':root { --gutter: 20px; --header-height: 72px; --ratio: 1.5; }',
		'numbers, strings, urls and other values': ':root { --columns: 3; --icon: url(img/a.svg#red); --label: "red"; --ease: cubic-bezier(0.2, 0, 0, 1); --speed: 200ms; }',
		'a word that merely contains a colour name': ':root { --mode: reduced; --tone: redder; }',
		'--wp-- properties are not local': 'body { --wp--custom--type--base: 1.25; --wp--preset--font-size--sm: 1.125rem; }',
		'a size property used only for spacing': ':root { --pad: 1.2rem; } a { padding: var(--pad); }',
	};
	for ( const [ name, code ] of Object.entries( pass ) ) {
		it( `passes: ${ name }`, async () => assert.deepEqual( texts( await check( code ) ), [] ) );
	}

	const fail = {
		'hex colour': [ ':root { --x: #fff; }', /Raw colour "#fff" in "--x"/ ],
		'long hex with alpha': [ ':root { --x: #2f6f5e80; }', /Raw colour "#2f6f5e80"/ ],
		'rgb()': [ ':root { --veil: rgb(0 0 0 / 0.75); }', /Raw colour "rgb\(0 0 0 \/ 0\.75\)" in "--veil"/ ],
		'rgba() with commas': [ ':root { --veil: rgba(0, 0, 0, 0.15); }', /Raw colour "rgba\(0, 0, 0, 0\.15\)"/ ],
		'hsl()': [ ':root { --x: hsl(200 50% 40%); }', /Raw colour "hsl\(200 50% 40%\)"/ ],
		'oklch()': [ ':root { --x: oklch(60% 0.15 50); }', /Raw colour "oklch/ ],
		'named colour': [ ':root { --x: red; }', /Raw colour "red" in "--x"/ ],
		'named colour, any case': [ ':root { --x: RebeccaPurple; }', /Raw colour "RebeccaPurple"/ ],
		'a colour inside a longer value': [ ':root { --shadow: 0 3px 40px rgb(0 0 0 / 0.15); }', /Raw colour "rgb\(0 0 0 \/ 0\.15\)" in "--shadow"/ ],
		'a hex inside a gradient': [ ':root { --fade: linear-gradient(to right, #000, transparent); }', /Raw colour "#000"/ ],
		'in a nested rule and a media query': [ '.card { @media (--lg) { --card-bg: #f5f5f5; } }', /Raw colour "#f5f5f5" in "--card-bg"/ ],
		'font size by name (fs)': [ ':root { --pccc-fs-title: 1.6rem; }', /Raw font size "1\.6rem" in "--pccc-fs-title"/ ],
		'font size by name (font-size)': [ ':root { --title-font-size: 28px; }', /Raw font size "28px"/ ],
		'font size by name, raw clamp()': [ ':root { --fs-display: clamp(2rem, 1rem + 4vw, 4rem); }', /Raw font size "clamp/ ],
		'font size by use': [ ':root { --big: 2.6rem; } h1 { font-size: var(--big); }', /Raw font size "2\.6rem" in "--big"/ ],
		'font size by use in the font shorthand': [ ':root { --big: 2.6rem; } h1 { font: 700 var(--big)/1.2 serif; }', /Raw font size "2\.6rem" in "--big"/ ],
	};
	for ( const [ name, [ code, expected ] ] of Object.entries( fail ) ) {
		it( `fails: ${ name }`, async () => {
			const warnings = await check( code );
			assert.equal( warnings.length, 1, texts( warnings ).join( ' | ' ) );
			assert.equal( warnings[ 0 ].rule, 'factory/strict-custom-properties' );
			assert.equal( warnings[ 0 ].severity, 'error' );
			assert.match( warnings[ 0 ].text, expected );
		} );
	}

	it( 'typo-sized check: one error per bad declaration, good ones beside it pass', async () => {
		const warnings = await check( ':root {\n\t--a: var(--wp--preset--color--base);\n\t--b: #fff;\n\t--c: calc(var(--u) * 2);\n\t--fs-d: 1rem;\n}' );
		assert.deepEqual( warnings.map( ( w ) => w.line ), [ 3, 5 ] );
	} );
} );
