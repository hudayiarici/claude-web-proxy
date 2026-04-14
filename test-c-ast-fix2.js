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

// I am putting actual physical newlines inside the quotes.
const cCode = `#include <stdio.h>\nvoid func() {\n    printf("%s\n", str);\n    printf("\nTum\n");\n}`;

console.log("Memory Before:");
console.log(cCode);
console.log("\nMemory After:");
console.log(fixCStringNewlines(cCode));
