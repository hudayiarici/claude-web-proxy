const text = `{"name":"Write","input":{"file_path":"hudayi/permutasyon.c","content":"#include <stdio.h>\\n#include <string.h>\\n\\nvoid swap(char *a, char *b) {\\n    char temp = *a;\\n    *a = *b;\\n    *b = temp;\\n}\\n\\nvoid permute(char *str, int start, int end) {\\n    if (start == end) {\\n        printf(\\"%s\\\\n\\", str);\\n        return;\\n    }\\n    for (int i = start; i <= end; i++) {\\n        swap(&str[start], &str[i]);\\n        permute(str, start + 1, end);\\n        swap(&str[start], &str[i]); // geri al (backtrack)\\n    }\\n}\\n\\nint main() {\\n    char str[100];\\n    printf(\\"Permütasyon yapılacak stringi girin: \\");\\n    scanf(\\"%s\\", str);\\n\\n    int n = strlen(str);\\n    printf(\\"\\\\n'%s' stringinin tüm permütasyonları:\\\\n\\", str);\\n    permute(str, 0, n - 1);\\n\\n    return 0;\\n}\\n"}}`;

// 1. the fallback loop parses this:
let safeStr = text.replace(/\n/g, '\\n');
let data = JSON.parse(safeStr);

console.log("JSON.PARSE Output content literal:", JSON.stringify(data.input.content));

// 2. what if it failed and emergency extract ran?
const match = text.match(/"name"\s*:\s*"Write"\s*,\s*"input"\s*:\s*\{\s*"file_path"\s*:\s*"([^"]+)"\s*,\s*"content"\s*:\s*"([\s\S]*?)"\s*}\s*}/);
console.log("EMERGENCY Extract literal:", JSON.stringify(match[2]));

