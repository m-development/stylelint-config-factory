import stylelint from 'stylelint';
import { report, ruleMessages, validateOptions } from './shared.js';

export const ruleName = 'factory/strict-spacing';

export const messages = ruleMessages( ruleName, {
	raw: ( value, prop ) => `Raw spacing "${ value }" in "${ prop }": use a spacing preset (0 and auto are allowed)`,
} );

const meta = { url: 'https://github.com/m-development/stylelint-config-factory#factorystrict-spacing' };

const PROPERTY = /^(?:(?:row-|column-)?gap|(?:margin|padding)(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?)$/i;
const KEYWORDS = new Set( [ 'auto', 'normal', 'inherit', 'initial', 'unset', 'revert', 'revert-layer' ] );
const ZERO = /^[+-]?0+(?:\.0+)?(?:[a-z]+|%)?$/i;

/* Split a value on top-level spaces: "0 calc(1px + 2px)" -> ["0", "calc(1px + 2px)"]. */
function parts( value ) {
	const out = [];
	let depth = 0;
	let current = '';
	for ( const ch of value ) {
		if ( ch === '(' ) {
			depth++;
		} else if ( ch === ')' ) {
			depth--;
		}
		if ( depth === 0 && /\s/.test( ch ) ) {
			if ( current ) {
				out.push( current );
			}
			current = '';
		} else {
			current += ch;
		}
	}
	if ( current ) {
		out.push( current );
	}
	return out;
}

/* Allowed: 0, auto, CSS-wide keywords, and anything built from a custom property (var(), calc(var() * 2), ...). */
const allowed = ( part ) => ZERO.test( part ) || KEYWORDS.has( part.toLowerCase() ) || /var\(\s*--/i.test( part );

const rule = ( primary ) => ( root, result ) => {
	if ( ! validateOptions( result, ruleName, { actual: primary } ) ) {
		return;
	}
	root.walkDecls( PROPERTY, ( decl ) => {
		const value = decl.value.replace( /\/\*[\s\S]*?\*\//g, ' ' ).replace( /\s*!important\s*$/i, '' );
		for ( const part of parts( value ) ) {
			if ( ! allowed( part ) ) {
				report( { ruleName, result, node: decl, word: part, message: messages.raw( part, decl.prop ) } );
			}
		}
	} );
};

rule.ruleName = ruleName;
rule.messages = messages;
rule.meta = meta;

export default stylelint.createPlugin( ruleName, rule );
