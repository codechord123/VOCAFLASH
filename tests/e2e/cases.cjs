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
