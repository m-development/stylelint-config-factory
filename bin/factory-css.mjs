#!/usr/bin/env node
/**
 * factory-css build <theme folder> [--plugins <plugins folder>]
 * factory-css dev   <theme folder> [--plugins <plugins folder>]     build, then rebuild on every change
 */
import { buildCss, watchCss } from '../lib/build-css.js';

const USAGE = `Usage:
  factory-css build <theme folder> [--plugins <plugins folder>]
  factory-css dev   <theme folder> [--plugins <plugins folder>]

Writes <theme>/src/css/custom-media.css from settings.custom.breakpoint in theme.json, then compiles
<theme>/src/**/*.css to <theme>/assets/build/ and, with --plugins, each <plugins>/<plugin>/src/**/*.css
to <plugins>/<plugin>/build/. "dev" keeps watching and rebuilds on every change.`;

const args = process.argv.slice( 2 );
const options = {};
const at = args.indexOf( '--plugins' );
if ( at >= 0 ) {
	[ , options.plugins ] = args.splice( at, 2 );
	if ( ! options.plugins ) {
		console.error( '--plugins needs a folder\n\n' + USAGE );
		process.exit( 1 );
	}
}
const [ command, themeDir ] = args;

function print( result ) {
	if ( result.error ) {
		console.error( `✗ ${ result.error.message }` );
		return false;
	}
	const { files, errors, breakpoints, ms } = result;
	const count = ( n, word ) => `${ n } ${ word }${ n === 1 ? '' : 's' }`;
	console.log( `custom-media.css: ${ count( breakpoints, 'breakpoint' ) }` );
	for ( const file of files ) {
		console.log( `  ${ file.source } -> ${ file.output } (${ file.bytes } B)` );
	}
	for ( const error of errors ) {
		console.error( `✗ ${ error }` );
	}
	console.log( `${ errors.length ? '✗' : '✓' } ${ count( files.length, 'file' ) } compiled in ${ ms.toFixed( 0 ) } ms${ errors.length ? `, ${ count( errors.length, 'error' ) }` : '' }` );
	return errors.length === 0;
}

if ( ( command !== 'build' && command !== 'dev' ) || ! themeDir || args.length > 2 ) {
	console.error( USAGE );
	process.exit( 1 );
}

if ( command === 'build' ) {
	let ok;
	try {
		ok = print( await buildCss( themeDir, options ) );
	} catch ( error ) {
		ok = print( { error } );
	}
	process.exit( ok ? 0 : 1 );
} else {
	await watchCss( themeDir, {
		...options,
		onBuild: ( result ) => {
			print( result );
			console.log( 'Watching for changes (Ctrl+C to stop)…' );
		},
	} );
}
