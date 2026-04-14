const str = `{"name":"Write","input":{"file_path":"hudayi/permutasyon.c","content":"#include <stdio.h>\\n#include <string.h>\\n\\nvoid swap(char *a, char *b) {\\n    char temp = *a;\\n    *a = *b;\\n    *b = temp;\\n}\\n\\nvoid permute(char *str, int start, int end) {\\n    if (start == end) {\\n        printf(\\"%s\\\\n\\", str);\\n        return;\\n    }\\n    for (int i = start; i <= end; i++) {\\n        swap(&str[start], &str[i]);\\n        permute(str, start + 1, end);\\n        swap(&str[start], &str[i]);\\n    }\\n}\\n\\nint main() {\\n    char str[100];\\n    printf(\\"Permütasyon yapılacak stringi girin: \\");\\n    scanf(\\"%s\\", str);\\n\\n    int n = strlen(str);\\n    printf(\\"\\\\n'%s' stringinin tüm permütasyonlari:\\\\n\\", str);\\n    permute(str, 0, n - 1);\\n\\n    return 0;\\n}\\n"}}`;

try {
  let doc = JSON.parse(str);
  console.log("JSON.PARSE OK!");
  console.log(doc.input.content);
} catch(e) {
  console.log("ERR:", e.message);
}
