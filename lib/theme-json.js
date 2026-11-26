/**
 * Reads a site's theme.json and works out what WordPress generates from it:
 * preset custom properties, settings.custom custom properties, breakpoints and container sizes.
 *
 * Follows WP_Theme_JSON (wp-includes/class-wp-theme-json.php) for theme.json version 3 (WordPress 6.6+).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CORE_FILE = fileURLToPath( new URL( '../data/core-theme.json', import.meta.url ) );

/**
 * WP_Theme_JSON::PRESETS_METADATA: where each preset list lives, the settings flag that controls
 * core's defaults for it, and the --wp--preset--<type>--<slug> type it generates.
 * Duotone variables come from WP_Duotone rather than this table, but have the same shape.
 */
export const PRESET_TYPES = [
	{ type: 'color', path: [ 'color', 'palette' ], defaultsFlag: [ 'color', 'defaultPalette' ] },
	{ type: 'gradient', path: [ 'color', 'gradients' ], defaultsFlag: [ 'color', 'defaultGradients' ] },
	{ type: 'duotone', path: [ 'color', 'duotone' ], defaultsFlag: [ 'color', 'defaultDuotone' ] },
	{ type: 'font-size', path: [ 'typography', 'fontSizes' ], defaultsFlag: [ 'typography', 'defaultFontSizes' ] },
	{ type: 'font-family', path: [ 'typography', 'fontFamilies' ], defaultsFlag: null },
	{ type: 'text-shadow', path: [ 'typography', 'textShadowPresets' ], defaultsFlag: [ 'typography', 'defaultTextShadowPresets' ] },
	{ type: 'spacing', path: [ 'spacing', 'spacingSizes' ], defaultsFlag: [ 'spacing', 'defaultSpacingSizes' ] },
	{ type: 'shadow', path: [ 'shadow', 'presets' ], defaultsFlag: [ 'shadow', 'defaultPresets' ] },
	{ type: 'aspect-ratio', path: [ 'dimensions', 'aspectRatios' ], defaultsFlag: [ 'dimensions', 'defaultAspectRatios' ] },
	{ type: 'border-radius', path: [ 'border', 'radiusSizes' ], defaultsFlag: null },
	{ type: 'dimension', path: [ 'dimensions', 'dimensionSizes' ], defaultsFlag: null },
];

/* Port of _wp_to_kebab_case() (itself a port of lodash's kebabCase), which WordPress applies to
 * preset slugs and settings.custom keys. Note what it does to digits: "2xl" -> "2-xl", "h1" -> "h-1". */
const LOWER = 'a-z\\xdf-\\xf6\\xf8-\\xff';
const UPPER = 'A-Z\\xc0-\\xd6\\xd8-\\xde';
const BREAK = '\\x00-\\x2f\\x3a-\\x40\\x5b-\\x60\\x7b-\\xbf\\u2000-\\u206f \\t\\x0b\\f\\xa0\\ufeff\\n\\r\\u2028\\u2029\\u1680\\u180e\\u202f\\u205f\\u3000';
const rsBreak = `[${ BREAK }]`;
const rsDigits = '\\d+';
const rsLower = `[${ LOWER }]`;
const rsMisc = `[^${ BREAK }\\d+${ LOWER }${ UPPER }]`;
const rsUpper = `[${ UPPER }]`;
const rsMiscLower = `(?:${ rsLower }|${ rsMisc })`;
const rsMiscUpper = `(?:${ rsUpper }|${ rsMisc })`;
const rsOrdLower = '\\d*(?:1st|2nd|3rd|(?![123])\\dth)(?=\\b|[A-Z_])';
const rsOrdUpper = '\\d*(?:1ST|2ND|3RD|(?![123])\\dTH)(?=\\b|[a-z_])';
const WORDS = new RegExp(
	[
		`${ rsUpper }?${ rsLower }+(?=${ [ rsBreak, rsUpper, '$' ].join( '|' ) })`,
		`${ rsMiscUpper }+(?=${ [ rsBreak, rsUpper + rsMiscLower, '$' ].join( '|' ) })`,
		`${ rsUpper }?${ rsMiscLower }+`,
		`${ rsUpper }+`,
		rsOrdUpper,
		rsOrdLower,
		rsDigits,
	].join( '|' ),
	'gu'
);

export function wpKebabCase( input ) {
	return ( String( input ).replace( /'/g, '' ).match( WORDS ) ?? [] ).join( '-' ).toLowerCase();
}

const get = ( obj, keys ) => keys.reduce( ( o, k ) => ( o && typeof o === 'object' ? o[ k ] : undefined ), obj );

/* A preset list is an array in a theme.json file; in merged data it is keyed by origin (default/theme/custom). */
function presetList( value ) {
	if ( Array.isArray( value ) ) {
		return value;
	}
	if ( value && typeof value === 'object' ) {
		return Object.values( value ).filter( Array.isArray ).flat();
	}
	return [];
}

const slugsOf = ( value ) => presetList( value ).map( ( p ) => p?.slug ).filter( ( s ) => s !== undefined && s !== null ).map( String );

const isNumeric = ( v ) => ( typeof v === 'number' && Number.isFinite( v ) ) || ( typeof v === 'string' && v.trim() !== '' && Number.isFinite( Number( v ) ) );

/**
 * Port of WP_Theme_JSON::compute_spacing_sizes(): the presets a spacingScale generates
 * (50 is the medium step; steps go down from 40 and up from 60 in tens).
 * @return {{ slug: string, size: string }[]}
 */
export function spacingScaleSizes( scale ) {
	if (
		! scale || typeof scale !== 'object' ||
		! isNumeric( scale.steps ) || Number( scale.steps ) === 0 ||
		! isNumeric( scale.mediumStep ) ||
		typeof scale.unit !== 'string' ||
		( scale.operator !== '+' && scale.operator !== '*' ) ||
		! isNumeric( scale.increment )
	) {
		return [];
	}
	const steps = Number( scale.steps );
	const increment = Number( scale.increment );
	const mid = Math.round( steps / 2 );
	const size = ( n ) => `${ Math.round( n * 100 ) / 100 }${ scale.unit }`;
	const below = [];
	let current = Number( scale.mediumStep );
	let slug = 40;
	let remainder = 0;
	for ( let count = mid - 1; steps > 1 && slug > 0 && count > 0; count-- ) {
		if ( scale.operator === '+' ) {
			current -= increment;
		} else if ( increment > 1 ) {
			current /= increment;
		} else {
			current *= increment;
		}
		if ( current <= 0 ) {
			remainder = count;
			break;
		}
		below.push( { slug: String( slug ), size: size( current ) } );
		slug -= 10;
	}
	const out = [ ...below.reverse(), { slug: '50', size: `${ Number( scale.mediumStep ) }${ scale.unit }` } ];
	const above = steps - mid + remainder;
	current = Number( scale.mediumStep );
	for ( let i = 0, n = 60; i < above; i++, n += 10 ) {
		if ( scale.operator === '+' ) {
			current += increment;
		} else if ( increment >= 1 ) {
			current *= increment;
		} else {
			current /= increment;
		}
		out.push( { slug: String( n ), size: size( current ) } );
	}
	return out;
}

/** The slugs a spacingScale generates. */
export const spacingScaleSlugs = ( scale ) => spacingScaleSizes( scale ).map( ( step ) => step.slug );

/** A length in px ("1.5rem" -> 24, "20px" -> 20), or null when it is not a plain px/rem length. */
export function lengthInPx( value ) {
	const m = /^([+-]?(?:\d+\.?\d*|\.\d+))(px|rem)$/i.exec( String( value ).trim() );
	return m ? Number( m[ 1 ] ) * ( m[ 2 ].toLowerCase() === 'rem' ? 16 : 1 ) : null;
}

/* Spacing presets with a size, for one settings object: the scale's steps, then spacingSizes (which win by slug). */
function spacingPresets( settings, into ) {
	const sizes = [ ...spacingScaleSizes( get( settings, [ 'spacing', 'spacingScale' ] ) ), ...presetList( get( settings, [ 'spacing', 'spacingSizes' ] ) ) ];
	for ( const preset of sizes ) {
		if ( preset?.slug !== undefined && preset?.size !== undefined ) {
			into.set( `--wp--preset--spacing--${ wpKebabCase( preset.slug ) }`, String( preset.size ) );
		}
	}
}

function presetSlugs( settings, def ) {
	const slugs = slugsOf( get( settings, def.path ) );
	if ( def.type === 'spacing' ) {
		slugs.push( ...spacingScaleSlugs( get( settings, [ 'spacing', 'spacingScale' ] ) ) );
	}
	return slugs;
}

/* settings.custom -> --wp--custom--a--b (WP_Theme_JSON::flatten_tree). */
function flattenCustom( tree, prefix, out ) {
	for ( const [ key, value ] of Object.entries( tree ?? {} ) ) {
		const name = prefix + wpKebabCase( key ).replace( /\//g, '-' );
		if ( value && typeof value === 'object' && ! Array.isArray( value ) ) {
			flattenCustom( value, name + '--', out );
		} else if ( ! Array.isArray( value ) ) {
			out.add( name );
		}
	}
	return out;
}

let coreCache;
function coreSettings() {
	coreCache ??= JSON.parse( fs.readFileSync( CORE_FILE, 'utf8' ) ).settings;
	return coreCache;
}

/**
 * @param {object} json Parsed theme.json (or a style variation).
 * @param {{ coreDefaults?: boolean }} [options] coreDefaults: false leaves WordPress core's default presets out.
 * @return {{ presets: Set<string>, custom: Set<string>, breakpoints: Map<string,string>, containers: Map<string,string>, spacing: Map<string,string>, defaultsOff: Map<string,string> }}
 */
export function resolveThemeJson( json, { coreDefaults = true } = {} ) {
	const settings = json?.settings ?? {};
	const presets = new Set();
	const defaultsOff = new Map(); // core default name -> the flag that turned it off
	const add = ( type, slug ) => presets.add( `--wp--preset--${ type }--${ wpKebabCase( slug ) }` );

	for ( const def of PRESET_TYPES ) {
		const scopes = [ settings, ...Object.values( settings.blocks ?? {} ) ];
		for ( const scope of scopes ) {
			presetSlugs( scope, def ).forEach( ( slug ) => add( def.type, slug ) );
		}
		if ( ! coreDefaults ) {
			continue;
		}
		// Core's defaults count only while the theme leaves them on.
		if ( def.defaultsFlag && get( settings, def.defaultsFlag ) === false ) {
			const flag = 'settings.' + def.defaultsFlag.join( '.' );
			for ( const slug of presetSlugs( coreSettings(), def ) ) {
				defaultsOff.set( `--wp--preset--${ def.type }--${ wpKebabCase( slug ) }`, flag );
			}
		} else {
			presetSlugs( coreSettings(), def ).forEach( ( slug ) => add( def.type, slug ) );
		}
	}

	// Spacing presets with their sizes (core's first, so the theme's win), for factory/strict-spacing.
	const spacing = new Map();
	if ( coreDefaults && get( settings, [ 'spacing', 'defaultSpacingSizes' ] ) !== false ) {
		spacingPresets( coreSettings(), spacing );
	}
	spacingPresets( settings, spacing );

	const custom = flattenCustom( settings.custom, '--wp--custom--', new Set() );
	for ( const block of Object.values( settings.blocks ?? {} ) ) {
		flattenCustom( block?.custom, '--wp--custom--', custom );
	}

	const sizes = ( value ) => new Map(
		Object.entries( value && typeof value === 'object' && ! Array.isArray( value ) ? value : {} )
			.filter( ( [ , v ] ) => typeof v === 'string' || typeof v === 'number' )
			.map( ( [ k, v ] ) => [ k, String( v ).trim() ] )
	);

	return {
		presets,
		custom,
		spacing,
		breakpoints: sizes( settings.custom?.breakpoint ),
		containers: sizes( settings.custom?.container ),
		defaultsOff,
	};
}

/** Nearest theme.json at or above a directory, or null. */
export function findThemeJson( fromDir ) {
	let dir = path.resolve( fromDir );
	for ( ;; ) {
		const candidate = path.join( dir, 'theme.json' );
		if ( fs.existsSync( candidate ) ) {
			return candidate;
		}
		const parent = path.dirname( dir );
		if ( parent === dir ) {
			return null;
		}
		dir = parent;
	}
}

const cache = new Map();

const readJson = ( file ) => {
	const text = fs.readFileSync( file, 'utf8' );
	return JSON.parse( text.charCodeAt( 0 ) === 0xfeff ? text.slice( 1 ) : text );
};

/** Style variations of a theme: every .json under styles/ next to its theme.json. */
export function styleVariationFiles( themeJsonFile ) {
	const dir = path.join( path.dirname( themeJsonFile ), 'styles' );
	if ( ! fs.existsSync( dir ) ) {
		return [];
	}
	return fs
		.readdirSync( dir, { recursive: true, withFileTypes: true } )
		.filter( ( entry ) => entry.isFile() && entry.name.endsWith( '.json' ) )
		.map( ( entry ) => path.join( entry.parentPath, entry.name ) )
		.sort();
}

/**
 * Load and resolve a theme.json plus its style variations (styles/*.json), cached by path and modified times.
 * A variation's presets and custom values count as known: they exist while that variation is active.
 * Breakpoints, container sizes and the default-preset flags come from theme.json alone.
 * @return {{ file: string, error?: string, variations?: string[] } & Partial<ReturnType<typeof resolveThemeJson>>}
 */
export function loadThemeJson( file ) {
	let stamp;
	let variations;
	try {
		variations = styleVariationFiles( file );
		stamp = [ file, ...variations ].map( ( f ) => `${ f }:${ fs.statSync( f ).mtimeMs }` ).join( '|' );
	} catch {
		return { file, error: `theme.json not found at ${ file }` };
	}
	const hit = cache.get( file );
	if ( hit && hit.stamp === stamp ) {
		return hit.data;
	}
	let data;
	let reading = file;
	try {
		const theme = readJson( file );
		data = { file, variations, ...resolveThemeJson( theme ) };
		for ( reading of variations ) {
			const merged = resolveThemeJson( readJson( reading ), { coreDefaults: false } );
			merged.presets.forEach( ( name ) => data.presets.add( name ) );
			merged.custom.forEach( ( name ) => data.custom.add( name ) );
		}
	} catch ( e ) {
		data = { file, error: `could not read ${ reading }: ${ e.message }` };
	}
	cache.set( file, { stamp, data } );
	return data;
}

/**
 * The theme.json for a CSS file: the rule's `themeJson` option (relative to the working directory)
 * or the nearest theme.json above the CSS file.
 */
export function themeFor( cssFile, option ) {
	if ( option ) {
		return loadThemeJson( path.resolve( option ) );
	}
	if ( ! cssFile ) {
		return { file: null, error: 'no theme.json: the CSS has no file path, so set the rule\'s "themeJson" option' };
	}
	const found = findThemeJson( path.dirname( cssFile ) );
	return found ? loadThemeJson( found ) : { file: null, error: `no theme.json found above ${ cssFile }; set the rule's "themeJson" option` };
}

/**
 * Closest name for a "did you mean" hint: at most two edits away, so a hint is a likely typo fix and
 * never just the nearest thing in a short list ("primery" must not suggest "red").
 */
export function closest( name, candidates ) {
	let best = null;
	let bestDistance = 3;
	for ( const candidate of candidates ) {
		const d = distance( name, candidate, bestDistance );
		if ( d < bestDistance ) {
			best = candidate;
			bestDistance = d;
		}
	}
	return best;
}

function distance( a, b, limit ) {
	if ( Math.abs( a.length - b.length ) >= limit ) {
		return limit;
	}
	let prev = Array.from( { length: b.length + 1 }, ( _, i ) => i );
	for ( let i = 1; i <= a.length; i++ ) {
		const row = [ i ];
		for ( let j = 1; j <= b.length; j++ ) {
			row[ j ] = Math.min( prev[ j ] + 1, row[ j - 1 ] + 1, prev[ j - 1 ] + ( a[ i - 1 ] === b[ j - 1 ] ? 0 : 1 ) );
		}
		prev = row;
	}
	return prev[ b.length ];
}
