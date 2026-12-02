import { Fragment, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AlarmClock, DoorOpen, Info, Pencil, Settings } from 'lucide-react'
import { BottomNav, Content, Footer, Screen, TopBar } from '../../components/layout'
import { Button } from '../../components/controls'
import { Badge, Card, Divider, PrepRow } from '../../components/display'
import { LEARNING, PREP_BY_DAY } from '../../data/mock'
import { predictPreparation } from '../../api/alarm'
import { DAYS, useAppState } from '../../store/context'
import { prepIcon } from './prepIcons'

function SettingsLink() {
  return (
    <Link to="/alarm/settings" className="icon-button" aria-label="알람 설정">
      <Settings size={22} color="var(--icon-default)" />
    </Link>
  )
}

const WEEKDAYS = '일월화수목금토'
const RECENT_DAYS = 14

// 이 기기에 남긴 최근 2주 준비 시간 기록의 요일별 평균 (기록이 있는 요일만). 알람 요일은 강조한다
function prepByDay(prepLog, days, now = Date.now()) {
  const recent = (prepLog ?? []).filter((r) => now - new Date(r.at).getTime() <= RECENT_DAYS * 86400000)
  return DAYS.map((day) => {
    const list = recent.filter((r) => WEEKDAYS[new Date(r.at).getDay()] === day)
    if (list.length === 0) return null
    const minutes = Math.round(list.reduce((sum, r) => sum + r.minutes, 0) / list.length)
    return { day, minutes, highlight: days.includes(day) }
  }).filter(Boolean)
}

// D1 준비 시간 학습 (시안②). byDay가 비어 있으면 그래프를 숨긴다
function Learned({ prep, prediction, byDay }) {
  const max = Math.max(...byDay.map((d) => d.minutes))
  return (
    <>
      <Card padded>
        <span className="t-body-m-medium c-secondary">평균 준비 시간</span>
        <span className="big-number">
          <strong className="t-display-l">{prediction ? prediction.predictedMinutes : LEARNING.averageMinutes}분</strong>
          <Info size={18} color="var(--icon-default)" aria-label={prediction ? '최근 기록 평균으로 계산' : '요일별 평균으로 계산'} />
        </span>
        {byDay.length > 0 && (
          <div className="bar-chart" role="img" aria-label="요일별 평균 준비 시간">
            {byDay.map((d) => (
              <span key={d.day} className="bar-chart__col">
                <span className={`bar-chart__bar ${d.highlight ? '' : 'bar-chart__bar--muted'}`} style={{ height: Math.round((d.minutes / max) * 64) }} />
                <span className="t-caption c-secondary">{d.day}</span>
              </span>
            ))}
          </div>
        )}
        <p className="t-caption c-tertiary">
          {prediction
            ? `최근 ${prediction.samples}회 기록의 평균이에요.${byDay.length > 0 ? ' 그래프는 이 기기의 최근 2주 요일별 평균이에요.' : ''}`
            : '최근 2주간의 기록을 기반으로 계산했어요. 요일별 차이도 반영해요.'}
        </p>
      </Card>
      <Card>
        {prep.map((p, i) => (
          <Fragment key={p.id}>
            {i > 0 && <Divider />}
            <PrepRow icon={prepIcon(p.icon)} name={p.name} sub={prediction ? `${p.minutes}분` : `평균 ${p.minutes}분`} />
          </Fragment>
        ))}
      </Card>
    </>
  )
}

// D2 기록 부족 (직접 입력값으로 계산)
function Learning({ records, manualMinutes }) {
  const count = Math.min(records, LEARNING.requiredDays)
  return (
    <>
      <Card padded>
        <div className="card-head">
          <span className="t-title-s">기록이 더 필요해요</span>
          <span className="spacer" />
          <Badge tone="neutral">직접 입력값 사용 중</Badge>
        </div>
        <span className="big-number">
          <strong className="t-display-l">{manualMinutes}분</strong>
          <span className="t-body-s c-secondary">직접 입력</span>
        </span>
        <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={LEARNING.requiredDays} aria-valuenow={count}>
          <span className="progress__bar" style={{ width: `${(count / LEARNING.requiredDays) * 100}%` }} />
        </div>
        <span className="t-caption-medium c-brand">
          {LEARNING.requiredDays}회 중 {count}회 기록됨
        </span>
        <p className="t-body-s c-secondary">기록이 {LEARNING.requiredDays}회 쌓이면 최근 기록의 평균 준비 시간으로 바꿔 계산해요.</p>
      </Card>
      <section className="how-box">
        <p className="t-body-m-medium c-brand">이렇게 기록해요</p>
        {[
          [AlarmClock, '알람을 끈 시각을 기상 시각으로'],
          [DoorOpen, '‘출발했어요’를 누른 시각(또는 집을 벗어난 시각)을 출발 시각으로'],
          [Pencil, '처음에는 항목별 시간을 직접 입력하고, 기록으로 보정해요'],
        ].map(([HowIcon, text]) => (
          <p key={text} className="how-box__row t-body-s">
            <HowIcon size={18} color="var(--icon-brand)" />
            {text}
          </p>
        ))}
      </section>
    </>
  )
}

export default function PrepLearningPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { state } = useAppState()
  const forced = params.get('state') // learned | learning 은 예시 데이터로 보는 검수용
  // undefined: 불러오는 중, null: 불러오기 실패
  const [prediction, setPrediction] = useState(undefined)

  useEffect(() => {
    if (forced) return undefined
    let cancelled = false
    predictPreparation()
      .then((result) => !cancelled && setPrediction(result))
      .catch(() => !cancelled && setPrediction(null))
    return () => {
      cancelled = true
    }
  }, [forced])

  const samples = prediction?.samples ?? 0
  const learning = forced ? forced === 'learning' : samples < LEARNING.requiredDays
  const manualMinutes = state.prepMode === 'total' && state.prepTotal != null ? state.prepTotal : state.prep.reduce((s, p) => s + p.minutes, 0)
  const loading = !forced && prediction === undefined

  return (
    <Screen>
      <TopBar title="준비 시간 학습" right={<SettingsLink />} back={false} />
      <Content gap={12}>
        {!loading && (learning
          ? <Learning records={forced ? 3 : samples} manualMinutes={manualMinutes} />
          : <Learned prep={state.prep} prediction={forced ? null : prediction} byDay={forced ? PREP_BY_DAY : prepByDay(state.prepLog, state.days)} />)}
      </Content>
      <Footer>
        <Button variant="secondary" onClick={() => navigate('/alarm/prep')}>
          {learning ? '준비 항목 직접 입력하기' : '준비 시간 다시 설정하기'}
        </Button>
      </Footer>
      <BottomNav />
    </Screen>
  )
}
