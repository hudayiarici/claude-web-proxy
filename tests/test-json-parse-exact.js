const str = `{"name":"Write","input":{"file_path":"hudayi/permutasyon.c","content":"#include <stdio.h>\n#include <string.h>\n\nvoid swap(char *a, char *b) {\n    char temp = *a;\n    *a = *b;\n    *b = temp;\n}\n\nvoid permute(char *str, int left, int right) {\n    if (left == right) {\n        printf(\"%s\\n\", str);\n        return;\n    }\n    for (int i = left; i <= right; i++) {\n        swap(&str[left], &str[i]);\n        permute(str, left + 1, right);\n        swap(&str[left], &str[i]); // geri al (backtrack)\n    }\n}\n\nint main() {\n    char str[100];\n    printf(\"Permutasyonu hesaplanacak stringi girin: \");\n    scanf(\"%s\", str);\n\n    int n = strlen(str);\n    printf(\"\\n'%s' stringinin tum permutasyonlari:\\n\", str);\n    permute(str, 0, n - 1);\n\n    return 0;\n}\n"}}`;

try {
  JSON.parse(str);
  console.log("SUCCESS!");
} catch (e) {
  console.log("FAIL:", e.message);
}
