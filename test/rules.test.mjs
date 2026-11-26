import assert from 'node:assert/strict';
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

describe( 'factory/strict-spacing', () => {
	const rules = { 'factory/strict-spacing': true };
	const check = ( code ) => lint( code, rules );

	const pass = [
		'a { margin: 0; }',
		'a { margin: 0 auto; }',
		'a { padding: 0px; }',
		'a { gap: var(--wp--preset--spacing--40); }',
		'a { padding: var(--wp--preset--spacing--30) var(--wp--preset--spacing--gutter); }',
		'a { margin-block-start: calc(var(--wp--preset--spacing--40) * -1); }',
		'a { margin-inline: auto; padding: inherit; row-gap: normal; }',
		'a { margin: 0 !important; }',
		'a { width: 12px; top: 3px; border-width: 1px; }',
	];
	for ( const code of pass ) {
		it( `passes: ${ code }`, async () => assert.deepEqual( texts( await check( code ) ), [] ) );
	}

	const fail = {
		'a { margin: 12px; }': 1,
		'a { padding: 1rem 2rem; }': 2,
		'a { gap: 1.5rem; }': 1,
		'a { column-gap: 8px; }': 1,
		'a { padding-inline-start: 2em; }': 1,
		'a { margin: 0 auto 24px; }': 1,
		'a { padding: calc(1rem + 2px); }': 1,
		'a { margin-top: -1px; }': 1,
	};
	for ( const [ code, count ] of Object.entries( fail ) ) {
		it( `fails: ${ code }`, async () => {
			const warnings = await check( code );
			assert.equal( warnings.length, count );
			assert.equal( warnings[ 0 ].rule, 'factory/strict-spacing' );
		} );
	}
} );
