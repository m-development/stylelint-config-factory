import stylelint from 'stylelint';
import { themeFor } from '../lib/theme-json.js';

export const { report, ruleMessages, validateOptions } = stylelint.utils;

/**
 * Validate options and load the theme.json for the file being linted.
 * Reports once on the file and returns null when there is nothing to check against.
 */
export function setup( { ruleName, root, result, primary, secondary, missing } ) {
	const ok = validateOptions(
		result,
		ruleName,
		{ actual: primary },
		{ actual: secondary, possible: { themeJson: [ ( v ) => typeof v === 'string' ] }, optional: true }
	);
	if ( ! ok ) {
		return null;
	}
	const theme = themeFor( root.source?.input?.file, secondary?.themeJson );
	if ( theme.error ) {
		report( { ruleName, result, node: root, message: missing( theme.error ) } );
		return null;
	}
	return theme;
}

/** Blank out CSS comments, keeping the length so reported positions stay right. */
export const stripComments = ( text ) => text.replace( /\/\*[\s\S]*?\*\//g, ( m ) => ' '.repeat( m.length ) );
