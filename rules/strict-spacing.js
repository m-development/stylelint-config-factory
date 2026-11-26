import stylelint from 'stylelint';
import { lengthInPx } from '../lib/theme-json.js';
import { report, ruleMessages, setup } from './shared.js';

export const ruleName = 'factory/strict-spacing';

export const messages = ruleMessages( ruleName, {
	preset: ( value, prop, name, size ) =>
		`Raw spacing "${ value }" in "${ prop }": a preset covers it, use var(${ name })${ size === value ? '' : ` (${ size })` }`,
	missing: ( why ) => `Cannot check spacing: ${ why }`,
} );

const meta = { url: 'https://github.com/m-development/stylelint-config-factory#factorystrict-spacing' };

const PROPERTY = /^(?:(?:row-|column-)?gap|(?:margin|padding)(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?)$/i;
const TOLERANCE = 1; // px: 07 merges values a pixel apart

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

/*
 * A raw px or rem length in gap, margin or padding is reported only when one of the site's spacing presets is the
 * same size, to within a pixel: then the preset should have been used. Any other raw spacing passes, and so do 0,
 * auto, keywords, negative values and anything built from a custom property.
 */
const rule = ( primary, secondary ) => ( root, result ) => {
	const theme = setup( { ruleName, root, result, primary, secondary, missing: messages.missing } );
	if ( ! theme ) {
		return;
	}
	const presets = [ ...theme.spacing ]
		.map( ( [ name, size ] ) => ( { name, size, px: lengthInPx( size ) } ) )
		.filter( ( preset ) => preset.px !== null && preset.px > 0 );
	if ( ! presets.length ) {
		return;
	}
	root.walkDecls( PROPERTY, ( decl ) => {
		const value = decl.value.replace( /\/\*[\s\S]*?\*\//g, ' ' ).replace( /\s*!important\s*$/i, '' );
		for ( const part of parts( value ) ) {
			const px = lengthInPx( part );
			if ( px === null || px <= 0 ) {
				continue;
			}
			let nearest = null;
			for ( const preset of presets ) {
				const off = Math.abs( preset.px - px );
				if ( off <= TOLERANCE + 1e-9 && ( ! nearest || off < nearest.off ) ) {
					nearest = { ...preset, off };
				}
			}
			if ( nearest ) {
				report( { ruleName, result, node: decl, word: part, message: messages.preset( part, decl.prop, nearest.name, nearest.size ) } );
			}
		}
	} );
};

rule.ruleName = ruleName;
rule.messages = messages;
rule.meta = meta;

export default stylelint.createPlugin( ruleName, rule );
