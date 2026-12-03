// 서버 시각 − 기기 시각. 처음엔 왕복 중간값, 이후엔 이전 값과 0.8 : 0.2 로 섞는다.
export function updateOffset(prev: number | null, serverNow: number, sentAt: number, recvAt: number): number {
  const sample = serverNow - (sentAt + recvAt) / 2;
  return prev === null ? sample : prev * 0.8 + sample * 0.2;
}
