import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import stylelint from 'stylelint';
import config from '../index.js';
import { customMediaCss } from '../lib/build-css.js';
import { ROOT, SITE, THEME, inTheme } from './helpers.mjs';

const wordpressOnly = { extends: config.extends };

async function lintCode( code, { file = inTheme(), using = config } = {} ) {
	const { results } = await stylelint.lint( { code, codeFilename: file, config: using, cwd: ROOT } );
	assert.deepEqual( results[ 0 ].invalidOptionWarnings, [] );
	assert.deepEqual( results[ 0 ].parseErrors, [] );
	return results[ 0 ].warnings;
}

const rulesOf = ( warnings ) => [ ...new Set( warnings.map( ( w ) => w.rule ) ) ].sort();
const summary = ( warnings ) => warnings.map( ( w ) => `${ w.line }:${ w.column } ${ w.severity } ${ w.text }` ).join( '\n' );

describe( 'the config on the fixture site', () => {
	const generated = path.join( THEME, 'src', 'css', 'custom-media.css' );
	let results;

	before( async () => {
		const theme = JSON.parse( fs.readFileSync( path.join( THEME, 'theme.json' ), 'utf8' ) );
		fs.writeFileSync( generated, customMediaCss( theme ) );
		( { results } = await stylelint.lint( { files: [ 'test/fixtures/site/**/*.css' ], config, cwd: ROOT } ) );
	} );
	after( () => fs.rmSync( generated, { force: true } ) );

	const resultFor = ( relative ) => {
		const wanted = path.join( SITE, relative );
		return results.find( ( r ) => path.resolve( r.source ) === wanted );
	};

	it( 'has no invalid options', () => {
		for ( const result of results ) {
			assert.deepEqual( result.invalidOptionWarnings, [], result.source );
			assert.deepEqual( result.parseErrors, [], result.source );
		}
	} );

	it( 'global.css (presets, nesting, named breakpoint, named container, BEM classes): clean', () => {
		const result = resultFor( 'theme/acme/src/css/global.css' );
		assert.equal( summary( result.warnings ), '' );
	} );

	it( 'core-blocks/button.css: every rule in the lint table fires, at its level', () => {
		const { warnings } = resultFor( 'theme/acme/src/core-blocks/button.css' );
		const levels = Object.fromEntries( warnings.map( ( w ) => [ w.rule, w.severity ] ) );
		assert.deepEqual( levels, {
			'color-named': 'error',
			'color-no-hex': 'error',
			'factory/container-sizes': 'error',
			'factory/known-custom-media': 'error',
			'factory/known-preset': 'error',
			'factory/strict-spacing': 'warning',
			'media-feature-name-disallowed-list': 'error',
			'scale-unlimited/declaration-strict-value': 'error',
		} );
		assert.equal( warnings.length, 11, summary( warnings ) );
	} );

	it( 'prototype/** is ignored entirely', () => {
		const result = resultFor( 'prototype/css/proto.css' );
		assert.ok( ! result || result.ignored || result.warnings.length === 0 );
		assert.ok( ! result || result.ignored, 'proto.css should be reported as ignored' );
	} );

	it( 'the generated custom-media.css is clean (raw widths are allowed there, and only there)', () => {
		const result = resultFor( 'theme/acme/src/css/custom-media.css' );
		assert.ok( result, 'custom-media.css was linted' );
		assert.equal( summary( result.warnings ), '' );
	} );
} );

describe( 'raw widths in @media', () => {
	const block = ( query ) => `@media ${ query } {\n\n\ta {\n\t\ttop: 0;\n\t}\n}\n`;
	for ( const query of [ '(min-width: 992px)', '(max-width: 991px)', '(width >= 992px)', '(600px <= width < 992px)', 'screen and (min-width: 62em)' ] ) {
		it( `rejected: @media ${ query }`, async () => {
			const warnings = await lintCode( block( query ) );
			assert.deepEqual( rulesOf( warnings ), [ 'media-feature-name-disallowed-list' ] );
			assert.ok( warnings.every( ( w ) => w.severity === 'error' ) );
		} );
	}
	it( 'allowed in custom-media.css', async () =>
		assert.equal( summary( await lintCode( '@custom-media --lg (width >= 992px);\n', { file: inTheme( 'custom-media.css' ) } ) ), '' ) );
	it( 'other media features are fine', async () =>
		assert.equal( summary( await lintCode( '@media (prefers-reduced-motion: reduce) {\n\n\ta {\n\t\ttop: 0;\n\t}\n}\n' ) ), '' ) );
} );

describe( 'raw values where a preset exists', () => {
	const strict = 'scale-unlimited/declaration-strict-value';
	const rejected = {
		'a { color: #2f6f5e; }': [ 'color-no-hex', strict ],
		'a { background-color: rgb(0 0 0 / 50%); }': [ strict ],
		'a { border-color: red; }': [ 'color-named', strict ],
		'a { font-size: 1.25rem; }': [ strict ],
		'a { font-size: clamp(1rem, 2vw, 2rem); }': [ strict ],
		'a { font-family: Georgia, serif; }': [ strict ],
		'a { border: 1px solid #ccc; }': [ 'color-no-hex' ],
	};
	for ( const [ code, rules ] of Object.entries( rejected ) ) {
		it( `rejected: ${ code }`, async () => {
			const warnings = await lintCode( code );
			assert.deepEqual( rulesOf( warnings ), [ ...rules ].sort() );
			assert.ok( warnings.every( ( w ) => w.severity === 'error' ) );
		} );
	}

	const allowed = [
		'a { color: var(--wp--preset--color--primary); }',
		'a { color: inherit; }',
		'a { color: currentcolor; }',
		'a { background-color: transparent; }',
		'a { border-color: color-mix(in srgb, var(--wp--preset--color--primary) 60%, transparent); }',
		'a { font-size: var(--wp--preset--font-size--lg); }',
		'a { font-size: calc(var(--wp--preset--font-size--lg) * 1.1); }',
		'a { font-family: var(--wp--preset--font-family--body); }',
		'a { font-family: inherit; }',
	];
	for ( const code of allowed ) {
		it( `allowed: ${ code }`, async () => assert.equal( summary( await lintCode( code ) ), '' ) );
	}

	it( 'raw spacing that a preset covers is a warning, not an error', async () => {
		const warnings = await lintCode( 'a { padding: 16px 0; }' );
		assert.deepEqual( warnings.map( ( w ) => [ w.rule, w.severity ] ), [ [ 'factory/strict-spacing', 'warning' ] ] );
	} );

	it( 'raw spacing that no preset covers passes', async () => assert.equal( summary( await lintCode( 'a { padding: 12px 0; }' ) ), '' ) );

	it( 'a raw colour in a local custom property is an error', async () => {
		const warnings = await lintCode( ':root { --card-bg: rgb(0 0 0 / 50%); }' );
		assert.deepEqual( warnings.map( ( w ) => [ w.rule, w.severity ] ), [ [ 'factory/strict-custom-properties', 'error' ] ] );
	} );

	it( 'a hex in a local custom property is reported by both colour rules', async () =>
		assert.deepEqual( rulesOf( await lintCode( ':root { --card-bg: #fff; }' ) ), [ 'color-no-hex', 'factory/strict-custom-properties' ] ) );

	it( 'a raw font size in a local custom property is an error', async () =>
		assert.deepEqual( rulesOf( await lintCode( ':root { --fs-title: 1.6rem; }' ) ), [ 'factory/strict-custom-properties' ] ) );

	it( 'a derived value in a local custom property passes', async () =>
		assert.equal( summary( await lintCode( ':root { --header-height: calc(var(--u) * 3.125); }' ) ), '' ) );

	it( 'no-descending-specificity is off: unrelated nested selectors are not compared', async () => {
		const code = '.menu {\n\n\t& .is-current a {\n\t\ttop: 0;\n\t}\n}\n\n.social {\n\n\t& a {\n\t\ttop: 1px;\n\t}\n}\n';
		assert.equal( summary( await lintCode( code ) ), '' );
		assert.deepEqual( rulesOf( await lintCode( code, { using: wordpressOnly } ) ), [ 'no-descending-specificity' ] );
	} );
} );

/* 07-STANDARDS section 5: "The validation test must also confirm that @wordpress/stylelint-config accepts
 * BEM-style class names (news-list__items) and range syntax (width >= 640px)." */
describe( 'BEM class names and range syntax', () => {
	const bem = '.news-list__items {\n\ttop: 0;\n}\n';

	it( '@wordpress/stylelint-config on its own REJECTS BEM class names', async () =>
		assert.deepEqual( rulesOf( await lintCode( bem, { using: wordpressOnly } ) ), [ 'selector-class-pattern' ] ) );

	for ( const name of [ 'news-list', 'news-list__items', 'news-list--featured', 'news-list__items--featured', 'wp-block-button__link', 'is-style-card', 'site-header', 'has-2-columns' ] ) {
		it( `this config accepts .${ name }`, async () => assert.equal( summary( await lintCode( `.${ name } {\n\ttop: 0;\n}\n` ) ), '' ) );
	}
	for ( const name of [ 'newsList', 'News-list', 'news_list', 'news-list__', 'news-list__items__link', 'news-list--' ] ) {
		it( `this config rejects .${ name }`, async () =>
			assert.deepEqual( rulesOf( await lintCode( `.${ name } {\n\ttop: 0;\n}\n` ) ), [ 'selector-class-pattern' ] ) );
	}

	const range = '@container news (width >= 720px) {\n\n\ta {\n\t\ttop: 0;\n\t}\n}\n';
	it( '@wordpress/stylelint-config accepts range syntax', async () => assert.equal( summary( await lintCode( range, { using: wordpressOnly } ) ), '' ) );
	it( 'this config accepts range syntax', async () => assert.equal( summary( await lintCode( range ) ), '' ) );
	it( '@wordpress/stylelint-config accepts @media (--name)', async () =>
		assert.equal( summary( await lintCode( '@media (--lg) {\n\n\ta {\n\t\ttop: 0;\n\t}\n}\n', { using: wordpressOnly } ) ), '' ) );
} );
