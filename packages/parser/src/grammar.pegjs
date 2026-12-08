// NSIS Script Grammar
// Produces: CSTNode[] — a flat list of parsed lines

{{
// Makes a block comment's inner lines relative to the indentation of its opening `/*` (spec §11).
// A line that does not start with that exact indentation is dedented fully instead.
function rebaseBlockComment(value, indent) {
  return value
    .split(/\r\n?|\n/)
    .map((line, i) => (i === 0 ? line : line.startsWith(indent) ? line.slice(indent.length) : line.trimStart()))
    .join('\n');
}
}}

Script
  = lines:Line* { return lines.flat(); }

Line
  = BlockComment
  / BlankLine
  / CommentLine
  / LabelWithInstruction
  / QuotedLabelLine
  / LabelLine
  / InstructionLine

BlankLine
  = _ EOL { return { type: 'blank' }; }
  / [ \t]+ EOF { return { type: 'blank' }; }

CommentLine
  = _ style:("#" / ";") value:$[^\r\n]* LineEnd
  { return { type: 'comment', style: style === '#' ? 'hash' : 'semicolon', value: value.trim() }; }

BlockComment
  = indent:$_ "/*" value:$(!"*/" (. / [\r\n]))* "*/" _ LineEnd?
  { return { type: 'comment', style: 'block', value: rebaseBlockComment(value, indent) }; }

QuotedLabelLine
  = _ "\"" label:$((!(":\"") [^"])*) ":\"" !":" trailing:LabelComment? _ LineEnd
  { return { type: 'label', name: label, comment: trailing ?? undefined }; }

LabelLine
  = _ label:$(LabelSegment+) ":" !":" trailing:LabelComment? _ LineEnd
  { return { type: 'label', name: label, comment: trailing ?? undefined }; }

LabelWithInstruction
  = _ label:$(LabelSegment+) ":" !":" _ keyword:Keyword args:Arguments trailing:TrailingComment? _ LineEnd
  { return [
      { type: 'label', name: label },
      { type: 'instruction', keyword, args, ...(trailing ? { comment: trailing } : {}) },
    ];
  }

LabelSegment
  = "${" LabelBraceInner* "}"
  / [a-zA-Z0-9_.\-/]

LabelBraceInner
  = "${" LabelBraceInner* "}"
  / (!"}" .)

InstructionLine
  = _ keyword:Keyword args:Arguments trailing:TrailingComment? _ LineEnd
  {
    const node = { type: 'instruction', keyword, args };
    if (trailing) node.comment = trailing;
    return node;
  }

// --- Keywords ---

Keyword "keyword"
  = MacroKeyword
  / PluginCallKeyword
  / WordKeyword

MacroKeyword
  = $("${" MacroKeywordInner+ "}")

MacroKeywordInner
  = "${" MacroKeywordInner+ "}"
  / !("${" / "}") [^ \t\r\n]

PluginCallKeyword
  = $([a-zA-Z][a-zA-Z0-9_]* "::" [a-zA-Z_][a-zA-Z0-9_]*)

// The whole word is the keyword; the printer's generated tables decide its casing, and a
// word in none of them is kept as written (spec §6.4), compiler commands included.
WordKeyword
  = $("!"? [a-zA-Z_][a-zA-Z0-9_]*)

// --- Arguments ---

Arguments
  = args:(_ @Argument)* { return args; }

Argument "argument"
  = QuotedString
  / BareToken

QuotedString
  = $( '"' ('$\\"' / [^"\r\n])* '"' )
  / $( "'" ("$\\'" / [^'\r\n])* "'" )
  / $( '`' ('$\\`' / [^`\r\n])* '`' )

BareToken
  // An unmatched opening quote is an unterminated string, not a bare token (spec §2).
  // `;` and `#` only start a comment at the beginning of a token, as in makensis (spec §11.1).
  = !["'`;#] @$[^ \t\r\n]+

// --- Comments ---

TrailingComment
  = _ style:("#" / ";") value:$[^\r\n]*
  { return { style: style === '#' ? 'hash' : 'semicolon', value: value.trim() }; }

// A label may also end in a one-line block comment; it is kept verbatim (spec §11.2).
LabelComment
  = TrailingComment
  / _ "/*" value:$(!"*/" [^\r\n])* "*/"
  { return { style: 'block', value }; }

// --- Primitives ---

_ "whitespace"
  = [ \t]*

EOL "end of line"
  = "\r\n" / "\n" / "\r"

LineEnd
  = EOL / EOF

EOF
  = !.
