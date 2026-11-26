/**
 * Site Factory Stylelint config (07-STANDARDS.md, section 5 "Lint").
 * The spacing rule is a warning, as the standard lists it; everything else is an error.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import plugins from './plugin.js';

const resolve = ( name ) => fileURLToPath( import.meta.resolve( name ) );

/*
 * Stylelint resolves a shared config's ignoreFiles against the shared config's own folder
 * (node_modules/stylelint-config-factory), where they would match nothing. So the globs are made
 * absolute here, from the project that installed this package: the folder that holds node_modules.
 */
const here = path.dirname( fileURLToPath( import.meta.url ) );
const folders = here.split( path.sep );
const installedAt = folders.indexOf( 'node_modules' );
const projectRoot = ( installedAt > 0 ? folders.slice( 0, installedAt ).join( '/' ) : folders.join( '/' ) ).replace( /[()[\]{}!*?@+]/g, '\\$&' );
const everywhere = ( glob ) => `${ projectRoot }/**/${ glob }`;

// Never a raw value: CSS-wide keywords, and anything built from a custom property.
const KEYWORDS = [ 'inherit', 'initial', 'unset', 'revert', 'revert-layer' ];
const USES_VARIABLE = '/var\\(\\s*--/';

/** @type {import('stylelint').Config} */
export default {
	extends: [ resolve( '@wordpress/stylelint-config' ) ],
	plugins: [ ...plugins, resolve( 'stylelint-declaration-strict-value' ) ],
	// The prototype uses raw values on purpose; compiled CSS is not ours to lint.
	ignoreFiles: [ 'prototype/**', 'assets/build/**', 'node_modules/**' ].map( everywhere ),
	rules: {
		// theme.json is the only token list.
		'factory/known-preset': true,
		'factory/known-custom-media': true,
		'factory/container-sizes': true,

		// No raw widths in @media: use the named breakpoints, e.g. @media (--lg).
		'media-feature-name-disallowed-list': [
			[ 'width', 'min-width', 'max-width' ],
			{
				message: ( name ) =>
					`Raw "${ name }" in @media: use a named breakpoint from theme.json, e.g. @media (--lg) (media-feature-name-disallowed-list)`,
			},
		],

		// No raw colours.
		'color-no-hex': true,
		'color-named': 'never',

		// A preset wherever one exists.
		'scale-unlimited/declaration-strict-value': [
			[ '/color$/', 'font-family', 'font-size' ],
			{
				ignoreVariables: true,
				ignoreFunctions: false,
				ignoreValues: [ ...KEYWORDS, 'currentColor', 'currentcolor', 'transparent', USES_VARIABLE ],
				disableFix: true,
			},
		],
		// The same for local custom properties: --x: #fff and --title-size: 1.6rem are raw values too.
		'factory/strict-custom-properties': true,
		// Spacing: only a raw value that an existing preset already covers is reported.
		'factory/strict-spacing': [ true, { severity: 'warning' } ],

		// Compares selectors from unrelated components once nesting is involved: two false positives and no real
		// finding on the three validation themes.
		'no-descending-specificity': null,

		// @custom-media is compiled away by Lightning CSS.
		'at-rule-no-unknown': [ true, { ignoreAtRules: [ 'custom-media' ] } ],

		// WordPress's pattern is hyphens only. Ours also takes BEM: block, block__element, block--modifier.
		'selector-class-pattern': [
			'^[a-z][a-z0-9]*(-[a-z0-9]+)*(__[a-z0-9]+(-[a-z0-9]+)*)?(--[a-z0-9]+(-[a-z0-9]+)*)?$',
			{
				message:
					'Class names are lowercase with hyphens, optionally BEM: block__element--modifier (selector-class-pattern)',
			},
		],
	},
	overrides: [
		{
			// The file factory-css writes from settings.custom.breakpoint: the one place raw widths belong.
			files: [ '**/custom-media.css' ],
			rules: {
				'media-feature-name-disallowed-list': null,
			},
		},
	],
};
