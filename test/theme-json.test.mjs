import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { findThemeJson, loadThemeJson, resolveThemeJson, spacingScaleSlugs, wpKebabCase } from '../lib/theme-json.js';
import { THEME, inTheme } from './helpers.mjs';

describe( 'wpKebabCase (port of _wp_to_kebab_case)', () => {
	const cases = {
		primary: 'primary',
		'primary-dark': 'primary-dark',
		primaryDark: 'primary-dark',
		lineHeight: 'line-height',
		'x-large': 'x-large',
		'2xl': '2-xl',
		h1: 'h-1',
		accent2: 'accent-2',
		'c-sm': 'c-sm',
		contentSize: 'content-size',
		HTMLBlock: 'html-block',
		snake_case: 'snake-case',
		'16-9': '16-9',
		20: '20',
	};
	for ( const [ input, expected ] of Object.entries( cases ) ) {
		it( `${ input } -> ${ expected }`, () => assert.equal( wpKebabCase( input ), expected ) );
	}
} );

describe( 'spacingScaleSlugs (port of compute_spacing_sizes)', () => {
	const scale = ( steps, extra = {} ) => ( { operator: '*', increment: 1.5, steps, mediumStep: 1.5, unit: 'rem', ...extra } );

	it( 'core default, 7 steps: 20 to 80', () => assert.deepEqual( spacingScaleSlugs( scale( 7 ) ), [ '20', '30', '40', '50', '60', '70', '80' ] ) );
	it( '5 steps: 30 to 70', () => assert.deepEqual( spacingScaleSlugs( scale( 5 ) ), [ '30', '40', '50', '60', '70' ] ) );
	it( '1 step: only 50', () => assert.deepEqual( spacingScaleSlugs( scale( 1 ) ), [ '50' ] ) );
	it( '0 steps: nothing', () => assert.deepEqual( spacingScaleSlugs( scale( 0 ) ), [] ) );
	it( 'invalid operator: nothing', () => assert.deepEqual( spacingScaleSlugs( scale( 5, { operator: '-' } ) ), [] ) );
	it( 'never goes below slug 10', () => assert.equal( spacingScaleSlugs( scale( 20 ) )[ 0 ], '10' ) );
	it( 'steps that would reach 0 move above the middle ("+" scale)', () =>
		assert.deepEqual( spacingScaleSlugs( scale( 7, { operator: '+', increment: 1, mediumStep: 2 } ) ), [ '40', '50', '60', '70', '80', '90', '100' ] ) );
} );

describe( 'resolveThemeJson', () => {
	const theme = loadThemeJson( path.join( THEME, 'theme.json' ) );

	it( 'reads the fixture without error', () => assert.equal( theme.error, undefined ) );

	it( 'theme presets, kebab-cased the WordPress way', () => {
		for ( const name of [
			'--wp--preset--color--primary',
			'--wp--preset--color--primary-dark',
			'--wp--preset--color--accent-2',
			'--wp--preset--font-size--2-xl',
			'--wp--preset--font-family--body',
			'--wp--preset--spacing--gutter',
		] ) {
			assert.ok( theme.presets.has( name ), name );
		}
		assert.ok( ! theme.presets.has( '--wp--preset--font-size--2xl' ) );
		assert.ok( ! theme.presets.has( '--wp--preset--color--accent2' ) );
	} );

	it( 'spacingScale steps as well as spacingSizes', () => {
		for ( const slug of [ '30', '40', '50', '60', '70', 'gutter' ] ) {
			assert.ok( theme.presets.has( `--wp--preset--spacing--${ slug }` ), slug );
		}
		assert.ok( ! theme.presets.has( '--wp--preset--spacing--20' ) );
		assert.ok( ! theme.presets.has( '--wp--preset--spacing--80' ) );
	} );

	it( 'core defaults only where theme.json leaves them on', () => {
		assert.ok( ! theme.presets.has( '--wp--preset--color--black' ), 'defaultPalette is false' );
		assert.equal( theme.defaultsOff.get( '--wp--preset--color--black' ), 'settings.color.defaultPalette' );
		assert.ok( ! theme.presets.has( '--wp--preset--font-size--x-large' ), 'defaultFontSizes is false' );
		assert.ok( theme.presets.has( '--wp--preset--gradient--vivid-cyan-blue-to-vivid-purple' ), 'defaultGradients is not set' );
		assert.ok( theme.presets.has( '--wp--preset--aspect-ratio--16-9' ), 'defaultAspectRatios is not set' );
		assert.ok( theme.presets.has( '--wp--preset--shadow--natural' ), 'shadow.defaultPresets is not set' );
	} );

	it( 'a theme with no settings gets every core default, including the core spacing scale', () => {
		const bare = resolveThemeJson( { version: 3 } );
		for ( const name of [ '--wp--preset--color--black', '--wp--preset--font-size--x-large', '--wp--preset--spacing--20', '--wp--preset--spacing--80' ] ) {
			assert.ok( bare.presets.has( name ), name );
		}
		assert.equal( bare.custom.size, 0 );
	} );

	it( 'settings.custom: camelCase to kebab-case, -- between levels', () => {
		assert.deepEqual(
			[ ...theme.custom ].sort(),
			[
				'--wp--custom--breakpoint--lg',
				'--wp--custom--breakpoint--md',
				'--wp--custom--breakpoint--sm',
				'--wp--custom--breakpoint--xl',
				'--wp--custom--container--lg',
				'--wp--custom--container--md',
				'--wp--custom--container--sm',
				'--wp--custom--glow',
				'--wp--custom--header-height',
				'--wp--custom--line-height--body',
				'--wp--custom--line-height--heading',
			]
		);
	} );

	it( 'block-level presets (settings.blocks)', () => assert.ok( theme.presets.has( '--wp--preset--color--button-only' ) ) );

	it( 'breakpoints and container sizes', () => {
		assert.deepEqual( [ ...theme.breakpoints ], [ [ 'sm', '600px' ], [ 'md', '782px' ], [ 'lg', '992px' ], [ 'xl', '1280px' ] ] );
		assert.deepEqual( [ ...theme.containers ], [ [ 'sm', '480px' ], [ 'md', '720px' ], [ 'lg', '960px' ] ] );
	} );
} );

describe( 'finding theme.json', () => {
	it( 'nearest theme.json above a CSS file', () => assert.equal( findThemeJson( path.dirname( inTheme() ) ), path.join( THEME, 'theme.json' ) ) );
	it( 'a missing file is an error, not a crash', () => assert.match( loadThemeJson( path.join( THEME, 'nope.json' ) ).error, /not found/ ) );
	it( 'the bundled core theme.json is version 3', () => {
		const core = JSON.parse( fs.readFileSync( new URL( '../data/core-theme.json', import.meta.url ), 'utf8' ) );
		assert.equal( core.version, 3 );
	} );
} );

describe( 'style variations (styles/*.json)', () => {
	const theme = loadThemeJson( path.join( THEME, 'theme.json' ) );

	it( 'finds the variation files', () => assert.deepEqual( theme.variations.map( ( f ) => path.basename( f ) ), [ 'dark.json' ] ) );
	it( 'a preset only a variation defines is known', () => assert.ok( theme.presets.has( '--wp--preset--color--night' ) ) );
	it( 'a custom value only a variation defines is known', () => assert.ok( theme.custom.has( '--wp--custom--glow' ) ) );
	it( 'a variation does not bring back core defaults the theme turned off', () => {
		assert.ok( ! theme.presets.has( '--wp--preset--color--black' ) );
		assert.ok( theme.defaultsOff.has( '--wp--preset--color--black' ) );
	} );
	it( 'breakpoints and container sizes still come from theme.json alone', () => {
		assert.equal( theme.breakpoints.size, 4 );
		assert.equal( theme.containers.size, 3 );
	} );
	it( 'a broken variation file is an error that names the file', () => {
		const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'factory-variation-' ) );
		fs.mkdirSync( path.join( dir, 'styles' ) );
		fs.writeFileSync( path.join( dir, 'theme.json' ), '{"version":3}' );
		fs.writeFileSync( path.join( dir, 'styles', 'bad.json' ), '{ nope' );
		assert.match( loadThemeJson( path.join( dir, 'theme.json' ) ).error, /could not read .*bad\.json/ );
		fs.rmSync( dir, { recursive: true, force: true } );
	} );
} );
