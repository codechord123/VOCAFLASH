// 화면 테스트의 장면들. 각 장면은 저장본을 심어 필요한 화면을 바로 연다.
module.exports = {
  async '홈과 아래 탭'({ open, ok, shot }) {
    const day = 86400000
    const { ctx, page } = await open({ plan: { day: 4, checks: {}, history: { 1: Date.now() - 3 * day, 2: Date.now() - 2 * day, 3: Date.now() - day } } })
    const tabs = await page.locator('.tabbar__tab > span:not(.tabbar__badge)').allTextContents()
    ok(tabs.join('|') === '홈|단어|읽기|전체', `아래 탭: ${tabs.join(' | ')}`)
    ok((await page.locator('.home__hello').innerText()).includes('4일차'), '몇 일차인지')
    await page.waitForFunction(() => /약 \d+분/.test(document.querySelector('.card__top')?.textContent ?? ''), null, { timeout: 5000 }).catch(() => {})
    ok(/약 \d+분/.test(await page.locator('.card__top').first().innerText()), `수업 카드에 걸리는 시간: ${(await page.locator('.card__top').first().innerText()).replace(/\n+/g, ' ')}`)
    ok((await page.locator('.parts__one').count()) >= 4, '수업의 마디가 보임')
    ok((await page.locator('.card__top').nth(1).innerText()).includes('3일 연속'), '사흘을 이어 왔으면 3일 연속')
    ok((await page.locator('.week .is-done').count()) === 3, '최근 7일에 사흘이 칠해짐')
    await shot(page, 'today')
    // 덧여는 화면 — 열고, 뒤로 오면 홈
    for (const name of ['오답 노트', '100일 커리큘럼']) {
      await page.locator('.rows__row', { hasText: name }).click()
      await page.waitForTimeout(150)
      ok((await page.locator('.topbar__title').innerText()) === name, `${name} 열림`)
      await page.locator('button[aria-label="뒤로"]').click()
      await page.waitForTimeout(150)
    }
    ok((await page.locator('.home__hello').count()) === 1, '뒤로 오면 홈')
    await ctx.close()
  },

  async '수업 머리줄 — 남은 시간 · 이전 · 나가기'({ open, ok }) {
    const { ctx, page } = await open({ plan: { day: 1, checks: {}, history: {} } })
    await page.locator('button', { hasText: '수업 시작하기' }).click()
    await page.waitForTimeout(1200)
    const left = () => page.locator('.lesson__left').getAttribute('aria-label')
    const h0 = await left()
    ok(/약 \d+분 남음/.test(h0), `머리줄: ${h0}`)
    ok(!(await page.locator('.tabbar').isVisible()), '수업 중에는 아래 탭이 없음')
    ok((await page.locator('button[aria-label="이전 화면"]').count()) === 0, '첫 화면에는 이전 없음')
    await page.locator('.btn--primary.btn--block').last().click()
    await page.waitForTimeout(300)
    await page.locator('button[aria-label="이전 화면"]').click()
    await page.waitForTimeout(300)
    ok((await left()) === h0, '이전으로 돌아옴')
    await page.locator('.btn--primary.btn--block').last().click()
    await page.waitForTimeout(300)
    await page.locator('button[aria-label^="나가기"]').click()
    await page.waitForTimeout(300)
    ok(await page.locator('.tabbar').isVisible(), '나가면 아래 탭이 돌아옴')
    ok((await page.locator('button', { hasText: '이어서 하기' }).count()) === 1, '하던 수업은 이어서 할 수 있음')
    await ctx.close()
  },

  async '수업 끝 — 결과와 다음 날'({ open, ok, shot, title }) {
    const now = Date.now()
    const { ctx, page } = await open({ plan: { day: 2, checks: {}, history: { 1: now - 86400000 }, session: { day: 2, idx: 999, right: 9, total: 10, wrong: [], review: {}, speak: [{ kind: 'shadow', en: 'a', ko: 'b', grade: 'green' }], combo: 0, bestCombo: 4, retries: [], warmupIds: [], secs: 600 } } })
    await page.waitForTimeout(500)
    ok((await title(page)) === '수업 끝', '마지막 화면은 결과')
    const txt = (await page.locator('main').innerText()).replace(/\n+/g, ' ')
    ok(/2일차 끝! 2일 연속이에요/.test(txt), '오늘까지 이어 센 날 수')
    ok(/90%/.test(txt) && /1문장/.test(txt) && /10분/.test(txt), '정답률 · 말한 문장 · 걸린 시간')
    await shot(page, 'done')
    await page.locator('button', { hasText: '홈으로' }).click()
    await page.waitForTimeout(400)
    ok((await page.locator('.home__hello').innerText()).includes('3일차'), '다음 날로 넘어감')
    await ctx.close()
  },

  async '보기 순서가 섞인다'({ openAt, ok }) {
    // 1일차의 문법 고르기 화면들에서 정답이 늘 첫 버튼이면 안 된다
    let first = 0
    let n = 0
    for (let idx = 2; idx < 22 && n < 8; idx += 1) {
      const { ctx, page } = await openAt(1, idx)
      const bank = page.locator('.quiz__bank .quiz__piece')
      if ((await page.locator('.picks').count()) && (await bank.count()) === 2) {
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
        await page.locator('button', { hasText: '틀린 곳 없어요' }).click()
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
        const txt = await page.locator('.scr__body').innerText()
        ok(/[가-힣]/.test(txt.split('\n').filter(Boolean)[1] ?? '') && /_/.test(txt), `앞면이 뜻 + 뼈대: ${txt.replace(/\n+/g, ' / ').slice(0, 50)}`)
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
        const said = (await page.evaluate(() => window.__spoken))[0]
        ok((await title(page)).includes('뜻만 보고 말하기'), '다음은 뜻만 보고 말하기')
        ok(!(await page.locator('main').innerText()).includes(said), '영어 문장이 가려짐')
        await page.locator('button', { hasText: '말해 봤어요' }).click()
        await page.waitForTimeout(200)
        ok((await page.locator('main').innerText()).includes(said), '말한 뒤 원문이 보임')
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

  async '녹음해서 비교하기'({ openAt, ok, title, shot }) {
    // 10일차에 돌아온 문장 — 뜻만 보고 녹음하며 말한다
    const speakLog = [{ kind: 'produce', en: 'I have lived here for a year.', ko: '여기 산 지 일 년 됐어요.', grade: 'red', day: 4, at: 5 }]
    const { ctx, page } = await openAt(10, 2, { state: { speakLog } })
    await page.evaluate(() => {
      window.__mic = []
      window.__speechMs = 900 // 빠르기를 견주려면 원어민 소리에도 길이가 있어야 한다
      const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
      navigator.mediaDevices.getUserMedia = async (c) => {
        const st = await real(c)
        window.__mic.push(st)
        return st
      }
      window.__heard = []
      const play = HTMLMediaElement.prototype.play
      HTMLMediaElement.prototype.play = function () {
        if (this.src.startsWith('blob:')) window.__heard.push(this)
        return play.call(this)
      }
    })
    await page.locator('button', { hasText: '녹음하며 말하기' }).click()
    await page.locator('button', { hasText: '다 말했으면 누르세요' }).waitFor()
    ok(await page.locator('button', { hasText: '말해 봤어요' }).isDisabled(), '녹음하는 동안에는 넘어가지 않음')
    await shot(page, 'recording')
    await page.waitForTimeout(1600)
    await page.locator('button', { hasText: '다 말했으면 누르세요' }).click()
    await page.locator('.compare__pair').waitFor()
    ok((await page.locator('main').innerText()).includes('I have lived here for a year.'), '녹음을 끝내면 원문이 보임')
    ok(await page.evaluate(() => window.__mic[0].getTracks().every((t) => t.readyState === 'ended')), '들려주기 전에 마이크를 닫음')
    await page.waitForFunction(() => window.__heard.length > 0 && window.__heard[0].currentTime > 0.1, null, { timeout: 5000 }).catch(() => {})
    const heard = await page.evaluate(() => ({ spoken: window.__spoken, n: window.__heard.length, at: window.__heard[0]?.currentTime }))
    ok(heard.spoken.at(-1) === 'I have lived here for a year.' && heard.n === 1 && heard.at > 0.1, `원어민 다음에 내 소리가 나옴 (${heard.at?.toFixed(2)}초 지점)`)
    await page.waitForFunction(() => /원어민 [\d.]+초 · 나 [\d.]+초/.test(document.querySelector('.compare')?.innerText ?? ''), null, { timeout: 6000 }).catch(() => {})
    ok(/원어민 [\d.]+초 · 나 [\d.]+초/.test(await page.locator('.compare').innerText()), '다 듣고 나면 걸린 시간을 견줌')
    await shot(page, 'compare')
    const saved = await page.evaluate(() => JSON.stringify(localStorage))
    ok(!/blob:|audio\//.test(saved), '녹음은 저장되지 않음')
    await page.locator('button', { hasText: '술술 했어요' }).click()
    await page.waitForTimeout(300)
    ok((await page.evaluate(() => JSON.parse(localStorage.getItem('script-study.v1')).plan.session.speak.length)) === 1, '말한 문장으로 기록됨')
    await ctx.close()

    // 마이크를 거절해도 수업은 이어진다
    const no = await openAt(10, 2, { state: { speakLog } })
    await no.page.evaluate(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError')) })
    await no.page.locator('button', { hasText: '녹음하며 말하기' }).click()
    await no.page.waitForTimeout(200)
    ok((await no.page.locator('main').innerText()).includes('마이크를 쓸 수 없어요'), '거절하면 까닭을 알려 줌')
    await no.page.locator('button', { hasText: '말해 봤어요' }).click()
    await no.page.waitForTimeout(200)
    ok((await no.page.locator('main').innerText()).includes('I have lived here for a year.'), '녹음 없이도 이어짐')
    await no.ctx.close()
  },

  async '빈칸 직접 채우기 (시험)'({ openAt, ok, title, shot }) {
    // 7일차 관문 시험 — 문법 1의 빈칸 문항은 조각으로 채운다
    let seen = false
    for (let idx = 2; idx < 10 && !seen; idx += 1) {
      const { ctx, page } = await openAt(7, idx)
      if ((await title(page)) !== '빈칸 채우기') { await ctx.close(); continue }
      seen = true
      const tiles = await page.locator('.quiz__bank .quiz__piece').allTextContents()
      ok(tiles.length >= 4, `조각 ${tiles.length}개: ${tiles.join(', ')}`)
      ok((await page.locator('.chip', { hasText: '복습' }).count()) === 0, '시험 문항에는 유닛 꼬리표가 없음')
      ok((await page.locator('button', { hasText: '확인' }).isDisabled()), '조각을 올리기 전에는 확인할 수 없음')
      ok((await page.locator('.quiz__tag').count()) === 0, '답하기 전에는 꼬리표가 없음')
      await shot(page, 'fill')
      // 형태가 틀린 조합을 올리면 오답이고, 원래 문항이 오답으로 남는다
      const sentence = await page.locator('.say').first().innerText()
      const fake = tiles.find((t) => ['needs', 'is', 'uses', 'was'].includes(t))
      await page.locator('.quiz__bank .quiz__piece', { hasText: new RegExp(`^${fake}$`) }).click()
      await page.locator('button', { hasText: '확인' }).click()
      await page.waitForTimeout(200)
      ok((await page.locator('.quiz__verdict.is-wrong').count()) === 1, `틀린 조합은 오답: ${sentence.replace(/\n/g, ' ')}`)
      ok((await page.locator('.quiz__tag').count()) === 1, `답한 뒤에 꼬리표가 보임: ${await page.locator('.quiz__tag').innerText()}`)
      await page.locator('button', { hasText: '다음' }).click()
      await page.waitForTimeout(300)
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('script-study.v1')).plan.session)
      ok(saved.wrong.length === 1 && saved.wrong[0].unitId === 'g-01' && /^gt-g01-/.test(saved.wrong[0].gateId), '오답이 원래 문항을 가리킴')
      await ctx.close()
    }
    ok(seen, '빈칸 직접 채우기 화면에 도달')
  },

  async '어제 고른 문장을 직접 만들기'({ openAt, ok, title, shot }) {
    /** 조각을 차례로 올리고 확인한다. */
    const fill = async (page, pieces) => {
      for (const w of pieces) await page.locator('.quiz__bank').getByRole('button', { name: w, exact: true }).click()
      await page.locator('button', { hasText: '확인' }).click()
      await page.waitForTimeout(200)
    }
    // 35일차 — 상황 한 줄을 보고 여러 조각으로 만든다
    const a = await openAt(35, 9)
    ok((await title(a.page)) === '빈칸 채우기', '배운 다음 날 직접 채우기가 나옴')
    ok((await a.page.locator('main').innerText()).includes('전부터 마음먹은 일이에요'), '답이 갈리는 문항에는 상황이 보임')
    await shot(a.page, 'fill-cue')
    await fill(a.page, ['am', 'going', 'to'])
    ok((await a.page.locator('.quiz__verdict.is-right').count()) === 1, 'am going to로 정답')
    await a.ctx.close()
    // 56일차 — 관사 자리를 비우는 것도 조각이다
    const b = await openAt(56, 9)
    ok((await b.page.locator('.quiz__bank').innerText()).includes('아무것도 안 붙여요'), '비우는 조각은 우리말로 보임')
    await fill(b.page, ['The'])
    const fixed = (await b.page.locator('.result .say').innerText()).trim()
    ok(fixed === 'Music helps me sleep.', `오답이면 고친 문장을 보임: ${fixed}`)
    await shot(b.page, 'fill-none')
    await b.ctx.close()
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
    ok((await page.locator('.tabbar__tab').count()) === 4, '인터넷이 끊겨도 앱이 열림')
    // 끊긴 채로 수업을 시작하고, 한 번도 안 연 화면(전체 → 문법)도 연다
    await page.locator('button', { hasText: '수업 시작하기' }).click()
    await page.waitForTimeout(1200)
    ok(/약 \d+분 남음/.test(await page.locator('.lesson__left').getAttribute('aria-label')), '끊긴 채로 수업이 시작됨')
    await page.locator('button[aria-label^="나가기"]').click()
    await page.locator('.tabbar__tab', { hasText: '전체' }).click()
    await page.locator('.rows__row', { hasText: '문법' }).click()
    await page.waitForTimeout(1000)
    ok((await page.locator('main').innerText()).length > 100, '끊긴 채로 처음 여는 화면도 열림')
    await ctx.close()
  },

  async '전체 메뉴'({ open, ok }) {
    const { ctx, page } = await open({ plan: { day: 3, checks: {}, history: {} } })
    const goAll = () => page.locator('.tabbar__tab', { hasText: '전체' }).click()
    for (const name of ['구문독해', '문법', '성장 기록', '오답 노트', '100일 커리큘럼', '설정']) {
      await goAll()
      await page.locator('.rows__row', { hasText: name }).click()
      await page.waitForTimeout(700)
      ok((await page.locator('.topbar__title').innerText()) === name && (await page.locator('main').innerText()).length > 25, `${name} 화면이 그려짐`)
      ok((await page.locator('.tabbar__tab[aria-selected="true"]').innerText()).trim() === '전체', '아래 탭은 전체에 머묾')
      await page.locator('button[aria-label="뒤로"]').click()
      await page.waitForTimeout(100)
      ok((await page.locator('.rows__row').count()) === 6, '뒤로 오면 전체 메뉴')
    }
    await ctx.close()
  },

  async '단어 카드'({ open, ok, shot }) {
    const { ctx, page } = await open({ plan: { day: 3, checks: {}, history: {} } })
    await page.locator('.tabbar__tab', { hasText: '단어' }).click()
    await page.locator('button', { hasText: '시작하기' }).click()
    await page.waitForTimeout(300)
    ok(!(await page.locator('.tabbar').isVisible()), '카드를 넘길 때는 아래 탭이 없음')
    ok(/^1 \/ \d+$/.test(await page.locator('.lesson__left').innerText()), `몇 장째인지: ${await page.locator('.lesson__left').innerText()}`)
    await page.locator('.flashcard').click()
    await page.waitForTimeout(150)
    ok((await page.locator('.flashcard__meaning').count()) === 1, '누르면 뜻이 보임')
    await shot(page, 'card')
    await page.locator('button', { hasText: '알아요' }).click()
    await page.waitForTimeout(500)
    ok(/^2 \//.test(await page.locator('.lesson__left').innerText()), '알아요를 누르면 다음 카드')
    const box = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('script-study.v1')).progress ?? {})[0]?.reviewCount)
    ok(box === 1, '넘긴 결과가 저장됨')
    await page.locator('button[aria-label="나가기"]').click()
    await page.waitForTimeout(200)
    ok(await page.locator('.tabbar').isVisible(), '나가면 단어 화면')
    await ctx.close()
  },
}
