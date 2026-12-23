// 보드 없이도 컴퓨터에서 시험할 수 있는 계산 부분 (kit/test/core_test.cpp)
#pragma once
#include <stdint.h>
#include <stddef.h>
#include <stdio.h>

namespace paper {

constexpr uint8_t VERSION = 1;
constexpr size_t PACKET_SIZE = 16;
constexpr uint16_t LOW_MV = 50;     // 이보다 낮으면 센서가 합선됐거나 3V3 쪽이 끊김
constexpr uint16_t HIGH_MV = 3000;  // 이보다 높으면 센서나 GND 쪽이 끊김

struct Sample {
  uint16_t seq;
  uint32_t ms;     // 잰 시각
  uint16_t mv[3];  // S1, S2, S3 전압
  uint16_t echo;   // 화면이 마지막으로 보낸 번호 (왕복 시간 재기용)
};

// 가장 작은 쪽과 큰 쪽을 1/4씩 버리고 평균 낸다. 튀는 값이 섞여도 흔들리지 않는다.
inline uint16_t trimmedMean(uint16_t* v, size_t n) {
  for (size_t i = 1; i < n; i++) {
    uint16_t x = v[i];
    size_t j = i;
    for (; j > 0 && v[j - 1] > x; j--) v[j] = v[j - 1];
    v[j] = x;
  }
  const size_t cut = n / 4;
  uint32_t sum = 0;
  for (size_t i = cut; i < n - cut; i++) sum += v[i];
  const uint32_t count = n - 2 * cut;
  return (uint16_t)((sum + count / 2) / count);
}

// 센서마다 1비트: 범위를 벗어나면 켜진다
inline uint8_t faults(const Sample& s) {
  uint8_t f = 0;
  for (int i = 0; i < 3; i++)
    if (s.mv[i] < LOW_MV || s.mv[i] > HIGH_MV) f |= 1 << i;
  return f;
}

inline void put16(uint8_t* p, uint16_t v) { p[0] = v & 255; p[1] = v >> 8; }

// [버전][오류][번호 2][시각 4][전압 2x3][메아리 2], 작은 자리부터
inline void encode(const Sample& s, uint8_t out[PACKET_SIZE]) {
  out[0] = VERSION;
  out[1] = faults(s);
  put16(out + 2, s.seq);
  put16(out + 4, s.ms & 0xFFFF);
  put16(out + 6, s.ms >> 16);
  for (int i = 0; i < 3; i++) put16(out + 8 + 2 * i, s.mv[i]);
  put16(out + 14, s.echo);
}

// USB로 보낼 때 쓰는 한 줄
inline int formatLine(const Sample& s, char* out, size_t n) {
  return snprintf(out, n, "SMP,%u,%u,%u,%lu,%u,%u,%u,%u", VERSION, faults(s), s.seq, (unsigned long)s.ms, s.mv[0], s.mv[1], s.mv[2], s.echo);
}

}  // namespace paper
