import stylelint from 'stylelint';
import { closest } from '../lib/theme-json.js';
import { report, ruleMessages, setup, stripComments } from './shared.js';

export const ruleName = 'factory/known-custom-media';

export const messages = ruleMessages( ruleName, {
	unknown: ( name, hint ) => `Unknown custom media "${ name }": not in settings.custom.breakpoint${ hint ? ` (${ hint })` : '' }`,
	missing: ( why ) => `Cannot check custom media: ${ why }`,
} );

const meta = { url: 'https://github.com/m-development/stylelint-config-factory#factoryknown-custom-media' };

// (--name) used as a media feature.
const REFERENCE = /\(\s*(--[^\s():]+)\s*\)/g;

const rule = ( primary, secondary ) => ( root, result ) => {
	const theme = setup( { ruleName, root, result, primary, secondary, missing: messages.missing } );
	if ( ! theme ) {
		return;
	}
	const names = [ ...theme.breakpoints.keys() ].map( ( key ) => `--${ key }` );
	const known = new Set( names );
	root.walkAtRules( /^media$/i, ( atRule ) => {
		for ( const match of stripComments( atRule.params ).matchAll( REFERENCE ) ) {
			const name = match[ 1 ];
			if ( known.has( name ) ) {
				continue;
			}
			const near = closest( name, names );
			let hint = 'none are defined';
			if ( near ) {
				hint = `did you mean "${ near }"?`;
			} else if ( names.length ) {
				hint = `defined: ${ names.join( ', ' ) }`;
			}
			report( { ruleName, result, node: atRule, word: name, message: messages.unknown( name, hint ) } );
		}
	} );
};

rule.ruleName = ruleName;
rule.messages = messages;
rule.meta = meta;

export default stylelint.createPlugin( ruleName, rule );
