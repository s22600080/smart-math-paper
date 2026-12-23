// 보드 프로그램의 계산 부분 시험. 마지막 줄은 화면 쪽 시험이 읽는다.
#include <cassert>
#include <cstring>
#include "../firmware/smart-paper/paper_core.h"
int main() {
  uint16_t a[16] = {1500, 1501, 1499, 1500, 0, 4095, 1500, 1502, 1498, 1500, 1500, 1501, 1499, 1500, 4095, 1500};
  assert(paper::trimmedMean(a, 16) == 1500);
  uint16_t one[1] = {7};
  assert(paper::trimmedMean(one, 1) == 7);
  uint16_t top[16];
  for (auto& x : top) x = 65535;
  assert(paper::trimmedMean(top, 16) == 65535);
  paper::Sample s{65535, 4000000000u, {1234, 20, 3300}, 513};
  assert(paper::faults(s) == 0b110);
  uint8_t p[paper::PACKET_SIZE];
  paper::encode(s, p);
  for (uint8_t b : p) printf("%02x", b);
  char line[64];
  int n = paper::formatLine(s, line, sizeof line);
  assert(n > 0 && n < (int)sizeof line);
  printf("\n%s\n", line);
}
