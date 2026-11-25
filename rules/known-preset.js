import stylelint from 'stylelint';
import { closest } from '../lib/theme-json.js';
import { report, ruleMessages, setup } from './shared.js';

export const ruleName = 'factory/known-preset';

export const messages = ruleMessages( ruleName, {
	unknown: ( name, hint ) => `Unknown "${ name }": theme.json does not generate it${ hint ? ` (${ hint })` : '' }`,
	missing: ( why ) => `Cannot check presets: ${ why }`,
} );

const meta = { url: 'https://github.com/m-development/stylelint-config-factory#factoryknown-preset' };

// var(--wp--preset--<type>--<slug>) and var(--wp--custom--...). --wp--style--* and anything else is left alone.
const REFERENCE = /var\(\s*(--wp--(preset|custom)--[^\s,)]*)/gi;

const rule = ( primary, secondary ) => ( root, result ) => {
	const theme = setup( { ruleName, root, result, primary, secondary, missing: messages.missing } );
	if ( ! theme ) {
		return;
	}
	const check = ( node, text ) => {
		if ( ! text.includes( '--wp--' ) ) {
			return;
		}
		for ( const match of text.matchAll( REFERENCE ) ) {
			const name = match[ 1 ];
			const known = match[ 2 ].toLowerCase() === 'preset' ? theme.presets : theme.custom;
			if ( known.has( name ) ) {
				continue;
			}
			let hint = '';
			if ( theme.defaultsOff.has( name ) ) {
				hint = `a core default, turned off by ${ theme.defaultsOff.get( name ) }: false`;
			} else {
				const near = closest( name, known );
				hint = near ? `did you mean "${ near }"?` : '';
			}
			report( { ruleName, result, node, word: name, message: messages.unknown( name, hint ) } );
		}
	};
	root.walkDecls( ( decl ) => check( decl, decl.value ) );
	root.walkAtRules( ( atRule ) => check( atRule, atRule.params ) );
};

rule.ruleName = ruleName;
rule.messages = messages;
rule.meta = meta;

export default stylelint.createPlugin( ruleName, rule );
