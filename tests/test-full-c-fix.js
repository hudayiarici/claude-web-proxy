const fixCStringNewlines = (code) => {
  if (typeof code !== 'string') return code;
  let inString = false;
  let escape = false;
  let result = '';
  for (let i = 0; i < code.length; i++) {
    const char = code[i];
    if (escape) { result += char; escape = false; continue; }
    // Wait! In the fallback, `escape` was handled for backslashes...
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

const cCode = `#include <stdio.h>\n#include <string.h>\n\nvoid swap(char *a, char *b) {\n    char tmp = *a;\n    *a = *b;\n    *b = tmp;\n}\n\nvoid permute(char *str, int l, int r) {\n    if (l == r) {\n        printf("%s\n", str);\n        return;\n    }\n    for (int i = l; i <= r; i++) {\n        swap(&str[l], &str[i]);\n        permute(str, l + 1, r);\n        swap(&str[l], &str[i]); // geri al (backtrack)\n    }\n}\n\nint main() {\n    char str[100];\n    printf("Permutasyonu hesaplanacak stringi girin: ");\n    scanf("%s", str);\n    int n = strlen(str);\n    printf("\nTum permutasyonlar:\n");\n    permute(str, 0, n - 1);\n    return 0;\n}`;

console.log(fixCStringNewlines(cCode));

