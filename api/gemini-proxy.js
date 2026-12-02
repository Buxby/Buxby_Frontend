import { timingSafeEqual } from 'node:crypto'

// Gemini 중계 (Vercel 함수, 미국 iad1에서 실행 — vercel.json)
// Google이 Render 싱가포르 서버 요청을 "지원하지 않는 위치"로 거부해서,
// 백엔드(GeminiClient)가 Gemini 요청을 여기로 보내면 그대로 Google에 넘기고 응답을 돌려준다.
// 백엔드와 나눠 가진 비밀 값(GEMINI_PROXY_SECRET)이 맞는 요청만 받는다.
// 환경 변수: GEMINI_API_KEY, GEMINI_PROXY_SECRET
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models'
const MODEL_PATTERN = /^[A-Za-z0-9._-]{1,64}$/

function sameSecret(given, expected) {
  if (typeof given !== 'string' || !expected) return false
  const a = Buffer.from(given)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: { message: 'POST만 받습니다.' } })
  }
  const { GEMINI_API_KEY: key, GEMINI_PROXY_SECRET: secret } = process.env
  if (!key || !secret) {
    return res.status(500).json({ error: { message: '중계 서버 환경 변수가 설정되지 않았습니다.' } })
  }
  if (!sameSecret(req.headers['x-buxby-proxy-secret'], secret)) {
    return res.status(401).json({ error: { message: '인증되지 않은 요청입니다.' } })
  }
  const model = String(req.query.model ?? '')
  if (!MODEL_PATTERN.test(model)) {
    return res.status(400).json({ error: { message: '모델 이름이 올바르지 않습니다.' } })
  }
  if (!req.body || typeof req.body !== 'object') {
    return res.status(400).json({ error: { message: '요청 본문이 JSON이 아닙니다.' } })
  }

  try {
    const upstream = await fetch(`${GEMINI_URL}/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(req.body),
    })
    // 상태 코드와 본문을 그대로 넘긴다 (백엔드가 오류 사유를 읽어 대체 모델로 넘어갈지 정한다)
    res.status(upstream.status)
    res.setHeader('Content-Type', upstream.headers.get('content-type') ?? 'application/json')
    return res.send(await upstream.text())
  } catch {
    return res.status(502).json({ error: { message: 'Gemini 서버에 연결하지 못했습니다.' } })
  }
}
