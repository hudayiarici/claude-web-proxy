function fixCStringNewlines(code) {
  let inString = false;
  let escape = false;
  let result = '';
  // basic check to handle single quotes too if needed, but " is the main issue
  for (let i = 0; i < code.length; i++) {
    const char = code[i];
    if (escape) {
      result += char;
      escape = false;
      continue;
    }
    if (char === '\\') {
      result += '\\';
      escape = true;
      continue;
    }
    if (char === '"') {
      inString = !inString;
      result += '"';
      continue;
    }
    if (inString && char === '\n') {
      result += '\\n'; // Replace physical newline inside string with literal \n
    } else {
      result += char;
    }
  }
  return result;
}

const badC = `
int main() {
    printf("%s
", str);
    return 0;
}
`;

console.log("FIXED:\n" + fixCStringNewlines(badC));
