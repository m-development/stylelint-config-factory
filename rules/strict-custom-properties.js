import stylelint from 'stylelint';
import { report, ruleMessages, validateOptions } from './shared.js';

export const ruleName = 'factory/strict-custom-properties';

export const messages = ruleMessages( ruleName, {
	color: ( value, prop ) => `Raw colour "${ value }" in "${ prop }": use a colour preset, var(--wp--preset--color--...)`,
	fontSize: ( value, prop ) => `Raw font size "${ value }" in "${ prop }": use a font-size preset, var(--wp--preset--font-size--...)`,
} );

const meta = { url: 'https://github.com/m-development/stylelint-config-factory#factorystrict-custom-properties' };

const HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![0-9a-z_-])/i;
const COLOR_FUNCTION = /(?:^|[\s,(/])((?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*(?:\([^()]*\)[^()]*)*\))/i;
// prettier-ignore
const NAMED = new Set( 'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen'.split( ' ' ) );

// A property that holds a font size, going by its name: --fs-title, --title-font-size, --text-size-lg, --size-h1 ...
const FONT_SIZE_NAME = /(?:^|-)(?:fs|font-?size|text-?size|type-?size)(?:-|$)/i;
const RAW_SIZE = /^(?:[+-]?(?:\d+\.?\d*|\.\d+)(?:[a-z]+|%)|(?:clamp|min|max|calc)\(.*\))$/i;

const usesVariable = ( value ) => /var\(\s*--/i.test( value );

/*
 * The colour and font-size checks, for local custom properties (every --name that is not --wp--...):
 *  - a raw colour anywhere in the value (hex, rgb(), hsl(), a named colour...) fails;
 *  - a raw size fails when the property holds a font size: its name says so, or font-size / font uses it in this file.
 * A value built from another custom property passes, so calc(var(--u) * 3.125) and var(--wp--preset--color--x) are fine.
 */
const rule = ( primary ) => ( root, result ) => {
	if ( ! validateOptions( result, ruleName, { actual: primary } ) ) {
		return;
	}
	const usedAsFontSize = new Set();
	root.walkDecls( /^font(?:-size)?$/i, ( decl ) => {
		for ( const m of decl.value.matchAll( /var\(\s*(--[^\s,)]+)/g ) ) {
			usedAsFontSize.add( m[ 1 ] );
		}
	} );

	root.walkDecls( /^--/, ( decl ) => {
		if ( /^--wp--/i.test( decl.prop ) ) {
			return;
		}
		const value = decl.value.replace( /\/\*[\s\S]*?\*\//g, ' ' ).replace( /\s*!important\s*$/i, '' ).trim();
		if ( ! value ) {
			return;
		}

		// Colours: looked for outside url(), where a # is a fragment and not a colour.
		const searchable = value.replace( /url\([^)]*\)/gi, ( m ) => ' '.repeat( m.length ) );
		const raw = HEX.exec( searchable )?.[ 0 ] ?? COLOR_FUNCTION.exec( searchable )?.[ 1 ] ?? ( NAMED.has( value.toLowerCase() ) ? value : null );
		// A colour function built from a custom property (rgb(from var(--x) r g b / 50%), color-mix(...)) is derived, not raw.
		if ( raw && ! usesVariable( raw ) ) {
			report( { ruleName, result, node: decl, word: raw, message: messages.color( raw, decl.prop ) } );
			return;
		}

		const isFontSize = FONT_SIZE_NAME.test( decl.prop.slice( 2 ) ) || usedAsFontSize.has( decl.prop );
		if ( isFontSize && ! usesVariable( value ) && RAW_SIZE.test( value ) ) {
			report( { ruleName, result, node: decl, word: value, message: messages.fontSize( value, decl.prop ) } );
		}
	} );
};

rule.ruleName = ruleName;
rule.messages = messages;
rule.meta = meta;

export default stylelint.createPlugin( ruleName, rule );
