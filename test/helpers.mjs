import path from 'node:path';
import { fileURLToPath } from 'node:url';
import stylelint from 'stylelint';
import plugins from '../plugin.js';

export const ROOT = fileURLToPath( new URL( '..', import.meta.url ) );
export const SITE = path.join( ROOT, 'test', 'fixtures', 'site' );
export const THEME = path.join( SITE, 'theme', 'acme' );

/** A CSS file path inside the fixture theme, so the rules find its theme.json. */
export const inTheme = ( name = 'test.css' ) => path.join( THEME, 'src', 'css', name );

/**
 * Lint a string with only the given rules switched on.
 * @return {Promise<{ rule: string, text: string, severity: string, line: number, column: number }[]>}
 */
export async function lint( code, rules, { file = inTheme() } = {} ) {
	const { results } = await stylelint.lint( {
		code,
		codeFilename: file ?? undefined,
		config: { plugins, rules },
	} );
	const [ result ] = results;
	if ( result.invalidOptionWarnings.length || result.parseErrors.length ) {
		throw new Error( JSON.stringify( [ ...result.invalidOptionWarnings, ...result.parseErrors ] ) );
	}
	return result.warnings;
}
