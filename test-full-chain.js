const unescapeFn = (str) => {
  if (!str) return str;
  return str
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, '\r')
      .replace(/\\t/g, '\t')
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\');
};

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

const extractEmergency = (toolText) => {
  let match = toolText.match(/"name"\s*:\s*"Write"\s*,\s*"input"\s*:\s*\{\s*"file_path"\s*:\s*"([^"]+)"\s*,\s*"content"\s*:\s*"([\s\S]*?)"\s*}\s*}/);
  if (match) {
      let text = unescapeFn(match[2]);
      return { name: "Write", input: { file_path: match[1], content: fixCStringNewlines(text) } };
  }
}

// Simulated Claude output:
// Claude uses \n (1 backslash) everywhere! Including inside printf!
const claudeText = `{"name": "Write", "input": {"file_path":"test.c", "content": "#include <stdio.h>\\nvoid func() {\\n    printf(\\"%s\\n\\", str);\\n}"}}`;

console.log("Claude Raw Emit:", claudeText);

const recovered = extractEmergency(claudeText);

console.log("\n1. Recovered Object memory property:");
console.log(recovered.input.content.replace(/\n/g, "[NEWLINE]"));

const serialized = JSON.stringify(recovered);
console.log("\n2. Serialized Payload to CLI:");
console.log(serialized);

const cliParsed = JSON.parse(serialized);
console.log("\n3. CLI file Content written:");
console.log(cliParsed.input.content.replace(/\n/g, "[NEWLINE]"));

