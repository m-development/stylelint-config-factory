#!/usr/bin/env node
/**
 * Refresh data/core-theme.json: WordPress core's own theme.json, the source of the default presets
 * (palette, gradients, font sizes, spacing scale, shadows, aspect ratios) that factory/known-preset allows
 * while a site's theme.json leaves them on.
 *
 *   node tools/update-core-defaults.mjs [ref]      ref = a wordpress-develop tag or branch (default: the pinned tag below)
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

// The WordPress version the kit builds for (07-STANDARDS: WordPress 7.1+).
const PINNED = '7.1.0';

const ref = process.argv[ 2 ] ?? PINNED;
const url = `https://raw.githubusercontent.com/WordPress/wordpress-develop/${ ref }/src/wp-includes/theme.json`;
const response = await fetch( url );
if ( ! response.ok ) {
	console.error( `✗ ${ response.status } for ${ url }` );
	process.exit( 1 );
}
const text = await response.text();
JSON.parse( text ); // fail before writing if it isn't JSON
fs.writeFileSync( fileURLToPath( new URL( '../data/core-theme.json', import.meta.url ) ), text );
fs.writeFileSync( fileURLToPath( new URL( '../data/core-theme.ref', import.meta.url ) ), `${ ref }\n` );
console.log( `✓ data/core-theme.json updated from wordpress-develop@${ ref }` );
