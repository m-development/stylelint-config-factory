import stylelint from 'stylelint';
import { report, ruleMessages, setup, stripComments } from './shared.js';

export const ruleName = 'factory/container-sizes';

export const messages = ruleMessages( ruleName, {
	unnamed: () => 'Name the container: "@container <name> (width >= ...)"',
	size: ( value, allowed ) => `Container width "${ value }" is not in settings.custom.container (${ allowed || 'none are defined' })`,
	missing: ( why ) => `Cannot check container sizes: ${ why }`,
} );

const meta = { url: 'https://github.com/m-development/stylelint-config-factory#factorycontainer-sizes' };

const WIDTH_FEATURE = /(^|[^\w-])(min-|max-)?(width|inline-size)(?![\w-])/i;
const NUMBER = '[+-]?(?:\\d+\\.?\\d*|\\.\\d+)(?:e[+-]?\\d+)?';
const DIMENSION = new RegExp( `(?<![\\w.#-])${ NUMBER }(?:[a-z]+|%)?`, 'gi' );
const PARTS = new RegExp( `^(${ NUMBER })([a-z%]*)$`, 'i' );
const NOT_A_NAME = new Set( [ 'not', 'and', 'or', 'none', 'style', 'scroll-state' ] );

/* "720px", "720.0PX" and "+720px" are the same size; 0 needs no unit. */
function normalize( value ) {
	const text = String( value ).trim();
	const m = PARTS.exec( text );
	if ( ! m ) {
		return text.toLowerCase();
	}
	const n = Number( m[ 1 ] );
	return n === 0 ? '0' : `${ n }${ m[ 2 ].toLowerCase() }`;
}

const rule = ( primary, secondary ) => ( root, result ) => {
	const theme = setup( { ruleName, root, result, primary, secondary, missing: messages.missing } );
	if ( ! theme ) {
		return;
	}
	const allowed = new Set( [ ...theme.containers.values() ].map( normalize ) );
	const allowedText = [ ...theme.containers ].map( ( [ key, value ] ) => `${ key }: ${ value }` ).join( ', ' );

	root.walkAtRules( /^container$/i, ( atRule ) => {
		const params = stripComments( atRule.params );
		const paramsStart = `@${ atRule.name }${ atRule.raws.afterName ?? ' ' }`.length;

		// The name is an identifier before the first condition.
		const first = /^\s*([^\s(]+)/.exec( params )?.[ 1 ];
		if ( ! first || NOT_A_NAME.has( first.toLowerCase() ) ) {
			report( { ruleName, result, node: atRule, index: 0, endIndex: paramsStart + params.length, message: messages.unnamed() } );
		}

		// Every innermost (...) that queries the width: each size in it must be one of the site's sizes.
		for ( const group of params.matchAll( /\(([^()]*)\)/g ) ) {
			if ( ! WIDTH_FEATURE.test( group[ 1 ] ) ) {
				continue;
			}
			for ( const m of group[ 1 ].matchAll( DIMENSION ) ) {
				if ( allowed.has( normalize( m[ 0 ] ) ) ) {
					continue;
				}
				const index = paramsStart + group.index + 1 + m.index;
				report( { ruleName, result, node: atRule, index, endIndex: index + m[ 0 ].length, message: messages.size( m[ 0 ], allowedText ) } );
			}
		}
	} );
};

rule.ruleName = ruleName;
rule.messages = messages;
rule.meta = meta;

export default stylelint.createPlugin( ruleName, rule );
