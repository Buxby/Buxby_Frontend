import { addMinutes, toLocalDateTime } from './time'
import { remainingSeconds } from './busApproach'
import { ackAlarmSync, postponeReservation } from '../api/alarm'

// 버스가 늦으면 기상 알람을 미룬다 (알람 설정 '버스 따라 알람 자동 조정')
// 기기 알람을 먼저 미루고 서버 예약에도 맞춘다 (syncPostpone). 서버 자동 점검은 앞당기기만 한다.
export const DELAY_LOOKAHEAD_MIN = 30 // 기상 30분 전부터 버스 접근을 조회
export const DELAY_THRESHOLD_MIN = 3 // 3분 이상 늦을 때만 미룬다
export const MAX_POSTPONE_MIN = 30 // 한 번에 최대 30분까지
const SAFETY_MIN = 1 // 버스 도착 1분 전에는 정류장에 있도록

// 이 예약에 대해 미뤄 둔 정보 (다른 예약의 기록은 무시)
export function activePostpone(state) {
  const { postpone, plan } = state
  return postpone && plan && postpone.reservationId === plan.reservationId ? postpone : null
}

// 미루기 전 원래 계획
export function originalPlan(state) {
  const postpone = activePostpone(state)
  return postpone ? { ...state.plan, ...postpone.original } : state.plan
}

// 원래 승차 시각에 정류장에 가도 탈 수 있는 첫 버스. 실시간 정보에 없으면 null (늦는지 알 수 없음)
export function firstBusAfter(approach, boardingTime, now = Date.now()) {
  if (approach?.status !== 'FOUND') return null
  const boarding = new Date(boardingTime).getTime()
  return (approach.arrivals ?? [])
    .map((a) => ({ ...a, at: now + remainingSeconds(a, approach.receivedAt, now) * 1000 }))
    .filter((a) => a.at >= boarding)
    .sort((a, b) => a.at - b.at)[0] ?? null
}

// 원래 승차 시각보다 버스가 늦게 오는 만큼 미룰 분 (기준 미만이면 0)
export function postponeMinutes(bus, boardingTime) {
  const late = Math.floor((bus.at - new Date(boardingTime).getTime()) / 60000) - SAFETY_MIN
  if (late < DELAY_THRESHOLD_MIN) return 0
  return Math.min(late, MAX_POSTPONE_MIN)
}

// 원래 계획의 기상·출발·승차 시각을 minutes만큼 미룬 계획
export function shiftPlan(original, minutes) {
  const shift = (value) => toLocalDateTime(addMinutes(new Date(value), minutes))
  return {
    ...original,
    wakeTime: shift(original.wakeTime),
    leaveHomeTime: shift(original.leaveHomeTime),
    boardingTime: shift(original.boardingTime),
  }
}

// 서버 예약도 같은 만큼 미룬다 (원래 시각 기준이라 여러 번 보내도 같다).
// 서버 기상 시각은 이전에 미룬 시각이거나(전에 맞췄으면) 원래 시각이다(전에 실패했으면).
// 맞춘 뒤 ack로 '기기 알람도 맞췄음'을 알린다. 실패해도 기기 알람은 그대로 울린다
export async function syncPostpone(reservationId, minutes, previousWakeTime, original, reason) {
  const candidates = [...new Set([previousWakeTime, original.wakeTime])]
  for (const expected of candidates) {
    try {
      const result = await postponeReservation(reservationId, minutes, expected, reason)
      await ackAlarmSync(reservationId, result.wakeTime).catch(() => null)
      return result
    } catch (err) {
      if (err.status !== 409) return null
    }
  }
  return null
}
