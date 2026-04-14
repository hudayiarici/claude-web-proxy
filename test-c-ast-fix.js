const fixCStringNewlines = (code) => {
  if (typeof code !== 'string') return code;
  let inString = false;
  let escape = false;
  let result = '';
  for (let i = 0; i < code.length; i++) {
    const char = code[i];
    if (escape) { result += char; escape = false; continue; }
    if (char === '\\') { result += '\\'; escape = true; continue; }
    if (char === '"') { inString = !inString; result += '"'; continue; }
    if (inString && char === '\n') {
      result += '\\n'; // Hatalı C string'ini onar
    } else {
      result += char;
    }
  }
  return result;
};

// Simulated JSON output from Claude (single escape \n)
let claudeGen = `{"name": "Write", "input": {"content": "printf(\\"%s\\n\\");"}}`;
let parsedDoc = JSON.parse(claudeGen);

let badCStr = parsedDoc.input.content; // Has physical newline
console.log("Memory before fix:", badCStr.replace(/\n/g, "[NEWLINE]"));

let fixedCTstr = fixCStringNewlines(badCStr);
console.log("Memory after fix:", fixedCTstr.replace(/\n/g, "[NEWLINE]"));
parsedDoc.input.content = fixedCTstr;

console.log("Re-serialized JSON for CLI:", JSON.stringify(parsedDoc));

