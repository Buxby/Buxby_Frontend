import { useNavigate } from 'react-router'
import { Lock, Route } from 'lucide-react'
import { Content, Screen } from '../../components/layout'
import { NotificationCard } from '../../components/display'
import { ALARM, DELAY } from '../../data/mock'
import { activePostpone } from '../../lib/delay'
import { snoozeLimitAt } from '../../lib/snooze'
import { alarmView, clock, clockLabel } from '../../lib/time'
import { useAppState } from '../../store/context'

const WEEKDAYS = '일월화수목금토'

// 대안 안내 문구: 선택하지 않은 다른 경로 → 같은 정류장의 다음 버스 순
function alternativeText(state, postpone) {
  const other = (state.routeOptions ?? []).find((o) => o.no && o.id !== state.routeDetail?.id)
  if (other) return `${other.name}(${other.stop} 승차)으로도 갈 수 있어요. 눌러서 대안 경로 보기`
  const later = postpone.later?.[0]
  if (later) return `다음 ${later.routeNo}번은 ${clockLabel(new Date(later.at))}에 와요. 눌러서 대안 경로 보기`
  return null
}

// D7 알람 자동 연기 · 푸시 알림 (잠금화면). 버스 지연으로 미룬 알람이 없으면 예시 화면
export default function PostponedPage() {
  const navigate = useNavigate()
  const { state } = useAppState()
  const postpone = state.plan ? activePostpone(state) : null

  let now = ALARM.postponedNow
  let date = ALARM.date
  let title = `알람이 ${ALARM.postponedTo}으로 미뤄졌어요`
  let body = `160번이 ${DELAY.minutes}분 늦게 와요. ${DELAY.minutes}분 더 주무셔도 돼요. (미루기 상한 ${ALARM.snoozeLimit})`
  let altBody = '503번(7:36)을 타면 비슷하게 도착해요. 눌러서 대안 경로 보기'

  if (postpone) {
    const today = new Date()
    const view = alarmView(state.plan)
    const limit = clock(snoozeLimitAt(state.plan, state.settings))
    now = clock(today)
    date = `${today.getMonth() + 1}월 ${today.getDate()}일 (${WEEKDAYS[today.getDay()]})`
    title = `알람이 ${view.wake}으로 미뤄졌어요`
    body = `${postpone.routeNo}번이 ${postpone.minutes}분 늦게 와요. ${postpone.minutes}분 더 주무셔도 돼요. (미루기 상한 ${limit})`
    altBody = alternativeText(state, postpone)
  }

  return (
    <Screen bg="alarm" className="alarm-screen">
      <Content gap={8} className="alarm-screen__content">
        <Lock size={22} color="var(--icon-inverse)" aria-hidden="true" />
        <p className="t-display-time">{now}</p>
        <p className="t-body-l">{date}</p>
        <div className="noti-stack">
          <NotificationCard title={title} body={body} onClick={() => navigate('/route/delay')} />
          {altBody && (
            <NotificationCard icon={Route} title="다른 방법도 있어요" body={altBody} onClick={() => navigate('/route/delay')} />
          )}
        </div>
      </Content>
    </Screen>
  )
}
