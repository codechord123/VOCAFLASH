// 화면 테스트의 장면들. 각 장면은 저장본을 심어 필요한 화면을 바로 연다.
module.exports = {
  async '오늘 화면과 탭'({ open, ok, shot }) {
    const { ctx, page } = await open({ plan: { day: 2, checks: {}, history: { 1: Date.now() } } })
    const tabs = (await page.locator('.topbar .tabs .tab').allTextContents()).map((t) => t.replace(/\d+/g, ''))
    ok(tabs.join('|') === '오늘|단어|읽기|자료실', `상단 탭: ${tabs.join(' | ')}`)
    ok((await page.locator('.today-steps').innerText()).includes('써먹기'), '2일차 차례표에 써먹기')
    await shot(page, 'today')
    await ctx.close()
  },

  async '수업 머리줄 — 남은 시간과 이전'({ open, ok }) {
    const { ctx, page } = await open({ plan: { day: 1, checks: {}, history: {} } })
    await page.locator('button', { hasText: '수업 시작' }).click()
    await page.waitForTimeout(1200)
    const hint = () => page.evaluate(() => document.querySelector('header .hint')?.textContent)
    const h0 = await hint()
    ok(/약 \d+분 남음/.test(h0), `머리줄: ${h0}`)
    ok((await page.locator('button', { hasText: '← 이전' }).count()) === 0, '첫 화면에는 이전 없음')
    await page.locator('.btn--primary.btn--block').last().click()
    await page.waitForTimeout(300)
    await page.locator('button', { hasText: '← 이전' }).click()
    await page.waitForTimeout(300)
    ok((await hint()) === h0, '이전으로 돌아옴')
    await ctx.close()
  },

  async '보기 순서가 섞인다'({ openAt, ok }) {
    // 1일차의 문법 고르기 화면들에서 정답이 늘 첫 버튼이면 안 된다
    let first = 0
    let n = 0
    for (let idx = 2; idx < 22 && n < 8; idx += 1) {
      const { ctx, page } = await openAt(1, idx)
      const bank = page.locator('.quiz__bank .quiz__piece')
      if ((await bank.count()) === 2 && !(await page.locator('.quiz__slot').count())) {
        n += 1
        await bank.first().click()
        await page.waitForTimeout(150)
        if (await page.locator('.quiz__verdict.is-right').count()) first += 1
      }
      await ctx.close()
    }
    ok(n >= 6 && first > 0 && first < n, `첫 버튼이 정답인 문항 ${first}/${n}`)
  },

  async '2일차 — 떠올리기 · 틀린 곳 찾기'({ openAt, ok, title, shot }) {
    let recall = false
    let spot = false
    for (let idx = 1; idx < 9 && !(recall && spot); idx += 1) {
      const { ctx, page } = await openAt(2, idx)
      const t = await title(page)
      if (t === '어제 규칙 떠올리기') {
        recall = true
        await page.locator('button', { hasText: '떠올려 봤어요' }).click()
        await page.waitForTimeout(200)
        ok((await page.locator('main').innerText()).includes('규칙'), '떠올린 뒤 규칙이 펼쳐짐')
      } else if (await page.locator('.spot__word').count()) {
        spot = true
        const before = await page.locator('main').innerText()
        ok(!/상태를 말하는 동사|지금 이 순간|늘 그런 일|습관을 말할 때|지금 통화 중/.test(before), '답하기 전에는 꼬리표가 없음')
        await shot(page, 'spot')
        await page.locator('button', { hasText: '틀린 곳 없음' }).click()
        await page.waitForTimeout(200)
        ok((await page.locator('.quiz__verdict').count()) === 1, '판정이 나옴')
      }
      await ctx.close()
    }
    ok(recall && spot, '떠올리기와 틀린 곳 찾기 화면에 도달')
  },

  async '익숙해진 영화 표현은 뒤집힌다'({ openAt, ok, title }) {
    const past = Date.now() - 86400000
    const progress = { 'card:me-comedy-001': { box: 3, dueAt: past + 5 * 86400000, reviewCount: 3, lapseCount: 0, lastReviewedAt: past } }
    let flipped = false
    for (let idx = 16; idx < 30 && !flipped; idx += 1) {
      const { ctx, page } = await openAt(1, idx, { state: { progress } })
      if ((await title(page)).includes('뜻 보고 말하기')) {
        flipped = true
        const txt = await page.locator('.panel').first().innerText()
        ok(/[가-힣]/.test(txt.split('\n')[0]) && /_/.test(txt), `앞면이 뜻 + 뼈대: ${txt.replace(/\n+/g, ' / ').slice(0, 50)}`)
      }
      await ctx.close()
    }
    ok(flipped, '뒤집힌 표현 화면에 도달')
  },

  async '듣고 조립하기'({ openAt, ok, title, shot }) {
    // 2일차 — 어제(1일차) 표현의 예문이 소리로만 나온다
    let seen = false
    for (let idx = 12; idx < 26 && !seen; idx += 1) {
      const { ctx, page } = await openAt(2, idx)
      if ((await title(page)) !== '듣고 조립하기') { await ctx.close(); continue }
      seen = true
      const spoken = await page.evaluate(() => window.__spoken)
      ok(spoken.length === 1 && spoken[0].split(' ').length >= 4, `들어서자마자 읽음: ${spoken[0]}`)
      const before = await page.locator('main').innerText()
      ok(!before.includes(spoken[0]), '답하기 전에는 문장이 화면에 없음')
      const want = spoken[0].replace(/[^A-Za-z' -]/g, '').split(/\s+/).filter(Boolean)
      const tiles = await page.locator('.quiz__bank .quiz__piece').allTextContents()
      ok(tiles.length === want.length + 3, `조각 ${tiles.length}개 = 낱말 ${want.length} + 가짜 3`)
      await shot(page, 'dictation')
      for (const w of want) {
        await page.locator('.quiz__bank .quiz__piece').filter({ hasText: new RegExp(`^${w}$`, 'i') }).first().click()
      }
      await page.locator('button', { hasText: '확인' }).click()
      await page.waitForTimeout(200)
      ok((await page.locator('.quiz__verdict.is-right').count()) === 1, '들은 대로 누르면 정답')
      ok((await page.locator('main').innerText()).includes(spoken[0]), '답한 뒤 문장과 뜻이 보임')
      await shot(page, 'dictation-done')
      await ctx.close()

      // 가짜 조각을 끼우면 틀리고, 수업 뒤쪽에 다시 나온다
      const again = await openAt(2, idx)
      const fake = tiles.find((t) => !want.some((w) => w.toLowerCase() === t.toLowerCase()))
      await again.page.locator('.quiz__bank .quiz__piece').filter({ hasText: new RegExp(`^${fake}$`) }).first().click()
      for (const w of want.slice(1)) {
        await again.page.locator('.quiz__bank .quiz__piece').filter({ hasText: new RegExp(`^${w}$`, 'i') }).first().click()
      }
      await again.page.locator('button', { hasText: '확인' }).click()
      await again.page.waitForTimeout(200)
      ok((await again.page.locator('.quiz__verdict.is-wrong').count()) === 1, `가짜 조각(${fake})을 끼우면 오답`)
      await again.page.locator('button', { hasText: '다음' }).click()
      await again.page.waitForTimeout(300)
      const saved = await again.page.evaluate(() => JSON.parse(localStorage.getItem('script-study.v1')).plan.session)
      ok(saved.retries.length === 1, '틀린 문항이 다시 풀기 줄에 들어감')
      await again.ctx.close()
    }
    ok(seen, '듣고 조립하기 화면에 도달')
  },

  async '매일 한 번은 입 열기'({ openAt, ok, title, shot }) {
    // 1일차 — 문항이 끝난 뒤 오늘의 한 문장을 듣고 따라 말한다
    let echo = false
    for (let idx = 14; idx < 24 && !echo; idx += 1) {
      const { ctx, page } = await openAt(1, idx)
      if ((await title(page)).startsWith('오늘의 한 문장')) {
        echo = true
        ok((await page.evaluate(() => window.__spoken.length)) === 1, '들어서자마자 문장을 읽어 줌')
        await shot(page, 'echo')
        await page.locator('button', { hasText: '따라 말했어요' }).click()
        await page.waitForTimeout(200)
        ok((await title(page)).includes('안 보고 말하기'), '다음은 안 보고 말하기')
        ok((await page.locator('.panel .read').count()) === 0, '영어 문장이 가려짐')
        await page.locator('button', { hasText: '원문 대조' }).click()
        await page.waitForTimeout(200)
        ok((await page.locator('.panel .read').count()) === 1, '말한 뒤 원문이 보임')
      }
      await ctx.close()
    }
    ok(echo, '1일차에 따라 말하기 화면에 도달')

    // 10일차 — 이번 사이클에 막혔던 문장이 먼저 돌아온다
    const speakLog = [{ kind: 'produce', en: 'I have lived here for a year.', ko: '여기 산 지 일 년 됐어요.', grade: 'red', day: 4, at: 5 }]
    const head = await openAt(10, 1, { state: { speakLog } })
    ok((await head.page.locator('main').innerText()).includes('막힌 문장 1개'), '마무리 안내에 막힌 문장 수')
    await head.ctx.close()
    const re = await openAt(10, 2, { state: { speakLog } })
    ok((await title(re.page)).startsWith('다시 말하기'), `마무리 날 첫 말하기: ${await title(re.page)}`)
    ok((await re.page.locator('main').innerText()).includes('여기 산 지 일 년 됐어요'), '뜻만 보이고 영어는 가려짐')
    await shot(re.page, 'respeak')
    await re.ctx.close()
  },

  async '빈칸 직접 채우기 (시험)'({ openAt, ok, title, shot }) {
    // 7일차 관문 시험 — 문법 1의 빈칸 문항은 조각으로 채운다
    let seen = false
    for (let idx = 2; idx < 10 && !seen; idx += 1) {
      const { ctx, page } = await openAt(7, idx)
      if ((await title(page)) !== '빈칸을 직접 채우세요') { await ctx.close(); continue }
      seen = true
      const tiles = await page.locator('.quiz__bank .quiz__piece').allTextContents()
      ok(tiles.length >= 4, `조각 ${tiles.length}개: ${tiles.join(', ')}`)
      ok((await page.locator('.chip', { hasText: '복습' }).count()) === 0, '시험 문항에는 유닛 꼬리표가 없음')
      ok((await page.locator('button', { hasText: '확인' }).isDisabled()), '조각을 올리기 전에는 확인할 수 없음')
      await shot(page, 'fill')
      // 형태가 틀린 조합을 올리면 오답이고, 원래 문항이 오답으로 남는다
      const sentence = await page.locator('p.read').innerText()
      const fake = tiles.find((t) => ['needs', 'is', 'uses', 'was'].includes(t))
      await page.locator('.quiz__bank .quiz__piece', { hasText: new RegExp(`^${fake}$`) }).click()
      await page.locator('button', { hasText: '확인' }).click()
      await page.waitForTimeout(200)
      ok((await page.locator('.quiz__verdict.is-wrong').count()) === 1, `틀린 조합은 오답: ${sentence.replace(/\n/g, ' ')}`)
      ok((await title(page)) !== '빈칸을 직접 채우세요', `답한 뒤에 꼬리표가 보임: ${await title(page)}`)
      await page.locator('button', { hasText: '다음' }).click()
      await page.waitForTimeout(300)
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('script-study.v1')).plan.session)
      ok(saved.wrong.length === 1 && saved.wrong[0].unitId === 'g-01' && /^gt-g01-/.test(saved.wrong[0].gateId), '오답이 원래 문항을 가리킴')
      await ctx.close()
    }
    ok(seen, '빈칸 직접 채우기 화면에 도달')
  },

  async '오프라인에서도 열린다'({ open, ok, title }) {
    const { ctx, page } = await open({ plan: { day: 1, checks: {}, history: {} } })
    // 서비스 워커가 앱 파일을 전부 받아 둘 때까지 기다린다
    const saved = await page.evaluate(async () => {
      await navigator.serviceWorker.ready
      for (let i = 0; i < 100; i += 1) {
        const keys = await caches.keys()
        const n = keys.length ? (await (await caches.open(keys[0])).keys()).length : 0
        if (n >= 20 && navigator.serviceWorker.controller) return n
        await new Promise((r) => setTimeout(r, 100))
      }
      return 0
    })
    ok(saved >= 20, `앱 파일 ${saved}개를 기기에 받아 둠`)
    ok((await page.locator('link[rel="manifest"]').count()) === 1, '홈 화면 설치 정보가 있음')

    await ctx.setOffline(true)
    await page.reload({ waitUntil: 'load' })
    await page.waitForTimeout(800)
    ok((await page.locator('.topbar .tabs .tab').count()) === 4, '인터넷이 끊겨도 앱이 열림')
    // 끊긴 채로 수업을 시작하고, 한 번도 안 연 화면(자료실 → 문법)도 연다
    await page.locator('button', { hasText: '수업 시작' }).click()
    await page.waitForTimeout(1200)
    ok(/약 \d+분 남음/.test(await page.locator('header .hint').first().innerText()), '끊긴 채로 수업이 시작됨')
    await page.locator('.topbar .tab', { hasText: '자료실' }).click()
    await page.waitForTimeout(800)
    await page.locator('.subtabs[aria-label="자료실"] .tab', { hasText: '문법' }).click()
    await page.waitForTimeout(1000)
    ok((await page.locator('main').innerText()).length > 100, '끊긴 채로 처음 여는 화면도 열림')
    await ctx.close()
  },

  async '자료실'({ open, ok }) {
    const { ctx, page } = await open({ plan: { day: 3, checks: {}, history: {} } })
    await page.locator('.topbar .tab', { hasText: '자료실' }).click()
    await page.waitForTimeout(1000)
    ok((await page.locator('.subtabs[aria-label="자료실"] .tab[aria-selected="true"]').textContent()) === '구문독해', '기본 칸은 구문독해')
    await page.locator('.subtabs[aria-label="자료실"] .tab', { hasText: '문법' }).click()
    await page.waitForTimeout(1000)
    ok((await page.locator('main').innerText()).length > 100, '문법 칸이 그려짐')
    await ctx.close()
  },
}
