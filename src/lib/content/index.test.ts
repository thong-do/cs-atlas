import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { DesignDoc, DesignExercise, EstimateDoc, ProblemDoc, QuizDoc, QuizExercise } from '@/lib/types'
import { isProblem } from '@/lib/types'
import { formatAmount } from '@/lib/logic/estimate'
import { getCatalog, getExercise, getExerciseDoc, getLessonDoc, getPlacement, placementTracks } from './index'

const ALGORITHMS_ORDER = ['arrays-hashing', 'two-pointers', 'stack', 'sliding-window', 'binary-search', 'linked-list', 'recursion', 'sorting', 'trees', 'tries', 'heap', 'backtracking', 'intervals', 'greedy', 'graphs', 'dp-1d', 'advanced-graphs', 'dp-2d', 'bit-manipulation', 'math-geometry']
const FOUNDATIONS = ['arrays-hashing', 'two-pointers', 'stack', 'sliding-window', 'binary-search', 'linked-list', 'recursion', 'sorting']
const TREES_AND_SEARCH = ['trees', 'tries', 'heap', 'backtracking', 'intervals', 'greedy']
const GRAPHS_AND_MATH = ['graphs', 'dp-1d', 'advanced-graphs', 'dp-2d', 'bit-manipulation', 'math-geometry']
const AT_THE_BAR = [...FOUNDATIONS, ...TREES_AND_SEARCH, ...GRAPHS_AND_MATH]
const BAR_SECTIONS = ['Intuition', 'Visual', 'Template', 'Example', 'Complexity', 'Pitfalls', 'Tips & tricks']

describe('content accessors', () => {
  it('sorts tracks by order and lessons by track, module and position', () => {
    const { tracks, lessons } = getCatalog()
    expect(tracks.map((t) => t.order)).toEqual([...tracks.map((t) => t.order)].sort((a, b) => a - b))
    expect(lessons.map((l) => l.slug)).toEqual(tracks.flatMap((t) => t.modules.flatMap((m) => m.lessons)))
  })

  it('keeps the algorithms order exactly', () => {
    expect(getCatalog().lessons.filter((l) => l.track === 'algorithms').map((l) => l.slug)).toEqual(ALGORITHMS_ORDER)
  })

  it('exposes slim lesson metadata with the track derived from the folder', () => {
    const l = getCatalog().lessons[0]
    expect(l).not.toHaveProperty('body')
    expect(l).not.toHaveProperty('toc')
    expect(l.track).toBe('algorithms')
    expect(getLessonDoc('two-pointers')?.track).toBe('algorithms')
  })

  it('sorts exercises by primary lesson order, then ladderOrder', () => {
    const { exercises, lessons } = getCatalog()
    const rank = new Map(lessons.map((l, i) => [l.slug, i]))
    const keys = exercises.map((e) => [rank.get(e.lessons[0])!, e.ladderOrder])
    expect(keys).toEqual([...keys].sort((a, b) => a[0] - b[0] || a[1] - b[1]))
  })

  it('returns full quiz and design docs, and only the catalog fields in meta', () => {
    const quiz = getExerciseDoc('caching-quiz') as QuizDoc
    expect(quiz.type).toBe('quiz')
    expect(quiz.questions).toHaveLength(5)
    expect(quiz.questions[0]).toHaveProperty('choices')
    expect(quiz.questions[0]).toHaveProperty('answer')
    expect(getCatalog().exercises.find((e) => e.slug === 'caching-quiz')).toMatchObject({ questionCount: 5 })
    const metaQuiz = getCatalog().exercises.find((e) => e.slug === 'caching-quiz')!
    expect(metaQuiz).not.toHaveProperty('questions')
    expect((metaQuiz as QuizExercise).flashcardIds).toHaveLength(8)

    const design = getExerciseDoc('design-product-page-cache') as DesignDoc
    expect(design).toHaveProperty('reference')
    expect(design).toHaveProperty('hint')
    expect(design.rubricPoints).toHaveLength(5)
    const metaDesign = getCatalog().exercises.find((e) => e.slug === 'design-product-page-cache')!
    expect((metaDesign as DesignExercise).rubric).toHaveLength(5)
    expect(metaDesign).not.toHaveProperty('reference')
  })

  it('finds a lesson doc with compiled body and an exercise by slug', () => {
    expect(getLessonDoc('two-pointers')?.body.length).toBeGreaterThan(0)
    expect(getExercise('two-sum')).toMatchObject({ leetcodeId: 1 })
    expect(getExerciseDoc('two-sum')?.type).toBe('external-problem')
    expect(getExerciseDoc('missing')).toBeUndefined()
    expect(getExercise('two-sum')?.type).toBe('external-problem')
    expect(getExercise('missing')).toBeUndefined()
  })
})

describe('solutions', () => {
  it('puts the hook in the catalog only for problems with a solution file', () => {
    const { exercises } = getCatalog()
    const twoSum = exercises.find((e) => e.slug === 'two-sum')
    expect(twoSum && isProblem(twoSum) && twoSum.hook).toBeTruthy()
    for (const e of exercises) {
      const solution = isProblem(e) ? (getExerciseDoc(e.slug) as ProblemDoc).solution : undefined
      if (solution) expect(e, e.slug).toHaveProperty('hook')
      else expect(e, e.slug).not.toHaveProperty('hook')
    }
  })

  it('attaches the steps and body to the exercise doc', () => {
    const doc = getExerciseDoc('two-sum') as ProblemDoc
    expect(doc.solution?.steps).toEqual(['intuition', 'brute-force', 'optimal'])
    expect(doc.solution?.body.length).toBeGreaterThan(0)
    expect((getExerciseDoc('contains-duplicate') as ProblemDoc).solution?.steps).toEqual(['intuition', 'brute-force', 'better', 'optimal'])
  })

  it('keeps solution text out of the catalog', () => {
    const json = JSON.stringify(getCatalog())
    expect(json).not.toContain('you keep a notebook of every number you have seen')
    expect(json).not.toContain('data-step')
  })
})

describe('content inventory', () => {
  it('gives design-* prompts the design kind and diagnose-* prompts the diagnose kind', () => {
    const { exercises } = getCatalog()
    const prompts = exercises.filter((x) => x.type === 'design-prompt')
    const designs = prompts.filter((x) => x.slug.startsWith('design-'))
    const diagnoses = prompts.filter((x) => x.slug.startsWith('diagnose-'))
    expect(designs.length).toBeGreaterThan(0)
    expect(diagnoses.length).toBeGreaterThan(0)
    expect(designs.every((x) => x.type === 'design-prompt' && x.kind === 'design')).toBe(true)
    expect(diagnoses.every((x) => x.type === 'design-prompt' && x.kind === 'diagnose')).toBe(true)
    expect(designs.length + diagnoses.length).toBe(prompts.length)
  })
  it('has a System Design track with the Caching lesson and its full outline', () => {
    const { tracks, lessons, exercises } = getCatalog()
    expect(tracks.map((t) => t.slug).slice(0, 2)).toEqual(['algorithms', 'system-design'])
    const sd = tracks[1]
    expect(sd.modules.flatMap((m) => m.lessons)).toEqual(['client-server-http', 'dns-cdn', 'caching', 'sql-vs-nosql', 'estimation', 'load-balancing', 'replication-sharding', 'consistent-hashing', 'queues-streams', 'rate-limiting', 'resilience', 'consistency-models', 'consensus-raft', 'distributed-transactions', 'observability', 'url-shortener', 'news-feed', 'chat', 'video-streaming', 'payment-system'])
    expect(sd.modules.flatMap((m) => m.comingSoon)).toEqual([])
    expect(lessons.find((l) => l.slug === 'caching')).toMatchObject({ track: 'system-design', prerequisites: ['client-server-http'] })
    expect(getLessonDoc('caching')!.toc.map((t) => t.title)).toEqual(['Intuition', 'Visual', 'Example', 'Pitfalls', 'Tips & tricks'])
    expect(lessons.find((l) => l.slug === 'client-server-http')).toMatchObject({ track: 'system-design', prerequisites: [] })
    expect(getLessonDoc('client-server-http')!.toc.map((t) => t.title)).toEqual(['Intuition', 'Visual', 'Example', 'Pitfalls', 'Tips & tricks'])
    expect(exercises.filter((e) => e.lessons.includes('client-server-http')).map((e) => e.slug)).toEqual(['client-server-http-quiz'])
    expect(lessons.find((l) => l.slug === 'dns-cdn')).toMatchObject({ track: 'system-design', prerequisites: ['client-server-http'] })
    expect(getLessonDoc('dns-cdn')!.toc.map((t) => t.title)).toEqual(['Intuition', 'Visual', 'Example', 'Pitfalls', 'Tips & tricks'])
    expect(exercises.filter((e) => e.lessons.includes('dns-cdn')).map((e) => e.slug).sort()).toEqual(['design-global-static-site', 'dns-cdn-quiz', 'estimate-video-egress'])
    expect(exercises.filter((e) => e.lessons.includes('caching')).map((e) => e.slug).sort()).toEqual(['caching-quiz', 'design-product-page-cache', 'estimate-cache-memory', 'lru-cache', 'time-based-key-value-store'])
    expect(lessons.find((l) => l.slug === 'sql-vs-nosql')).toMatchObject({ track: 'system-design', prerequisites: ['client-server-http'] })
    expect(getLessonDoc('sql-vs-nosql')!.toc.map((t) => t.title)).toEqual(['Intuition', 'Visual', 'Example', 'Pitfalls', 'Tips & tricks'])
    expect(exercises.filter((e) => e.lessons.includes('sql-vs-nosql')).map((e) => e.slug).sort()).toEqual(['design-orders-and-activity-storage', 'estimate-photo-storage', 'sql-vs-nosql-quiz'])
    expect(lessons.find((l) => l.slug === 'load-balancing')).toMatchObject({ track: 'system-design', prerequisites: ['client-server-http'] })
    expect(getLessonDoc('load-balancing')!.toc.map((t) => t.title)).toEqual(['Intuition', 'Visual', 'Example', 'Pitfalls', 'Tips & tricks'])
    expect(exercises.filter((e) => e.lessons.includes('load-balancing')).map((e) => e.slug).sort()).toEqual(['design-checkout-load-balancing', 'estimate-peak-qps', 'load-balancing-quiz'])
    expect(lessons.find((l) => l.slug === 'replication-sharding')).toMatchObject({ track: 'system-design', prerequisites: ['sql-vs-nosql'] })
    expect(getLessonDoc('replication-sharding')!.toc.map((t) => t.title)).toEqual(['Intuition', 'Visual', 'Example', 'Pitfalls', 'Tips & tricks'])
    expect(exercises.filter((e) => e.lessons.includes('replication-sharding')).map((e) => e.slug).sort()).toEqual(['design-message-store-sharding', 'estimate-shard-count', 'replication-sharding-quiz'])
    expect(lessons.find((l) => l.slug === 'consistent-hashing')).toMatchObject({ track: 'system-design', prerequisites: ['replication-sharding'], level: 'intermediate' })
    expect(getLessonDoc('consistent-hashing')!.toc.map((t) => t.title)).toEqual(['Intuition', 'Visual', 'Example', 'Pitfalls', 'Tips & tricks'])
    expect(exercises.filter((e) => e.lessons.includes('consistent-hashing')).map((e) => e.slug).sort()).toEqual(['consistent-hashing-quiz', 'design-tile-cache-placement'])
    expect(lessons.find((l) => l.slug === 'queues-streams')).toMatchObject({ track: 'system-design', prerequisites: ['client-server-http'] })
    expect(getLessonDoc('queues-streams')!.toc.map((t) => t.title)).toEqual(['Intuition', 'Visual', 'Example', 'Pitfalls', 'Tips & tricks'])
    expect(exercises.filter((e) => e.lessons.includes('queues-streams')).map((e) => e.slug).sort()).toEqual(['design-order-email-pipeline', 'queues-streams-quiz'])
    expect(lessons.find((l) => l.slug === 'rate-limiting')).toMatchObject({ track: 'system-design', prerequisites: ['load-balancing'] })
    expect(getLessonDoc('rate-limiting')!.toc.map((t) => t.title)).toEqual(['Intuition', 'Visual', 'Example', 'Pitfalls', 'Tips & tricks'])
    expect(exercises.filter((e) => e.lessons.includes('rate-limiting')).map((e) => e.slug).sort()).toEqual(['design-api-rate-limiter', 'rate-limiting-quiz'])
    expect(lessons.find((l) => l.slug === 'resilience')).toMatchObject({ track: 'system-design', prerequisites: ['load-balancing', 'queues-streams'], background: ['processes-threads'], level: 'intermediate' })
    expect(getLessonDoc('resilience')!.toc.map((t) => t.title)).toEqual(['Intuition', 'Visual', 'Example', 'Pitfalls', 'Tips & tricks'])
    expect(exercises.filter((e) => e.lessons.includes('resilience')).map((e) => e.slug).sort()).toEqual(['design-flight-search-resilience', 'resilience-quiz'])
    expect(lessons.find((l) => l.slug === 'consistency-models')).toMatchObject({ track: 'system-design', prerequisites: ['replication-sharding'] })
    expect(getLessonDoc('consistency-models')!.toc.map((t) => t.title)).toEqual(['Intuition', 'Visual', 'Example', 'Pitfalls', 'Tips & tricks'])
    expect(exercises.filter((e) => e.lessons.includes('consistency-models')).map((e) => e.slug).sort()).toEqual(['consistency-models-quiz', 'design-collaborative-cart'])
    expect(lessons.find((l) => l.slug === 'consensus-raft')).toMatchObject({ track: 'system-design', prerequisites: ['consistency-models'] })
    expect(getLessonDoc('consensus-raft')!.toc.map((t) => t.title)).toEqual(['Intuition', 'Visual', 'Example', 'Pitfalls', 'Tips & tricks'])
    expect(exercises.filter((e) => e.lessons.includes('consensus-raft')).map((e) => e.slug).sort()).toEqual(['consensus-raft-quiz', 'design-config-service'])
    expect(lessons.find((l) => l.slug === 'distributed-transactions')).toMatchObject({ track: 'system-design', prerequisites: ['queues-streams', 'consistency-models'] })
    expect(getLessonDoc('distributed-transactions')!.toc.map((t) => t.title)).toEqual(['Intuition', 'Visual', 'Example', 'Pitfalls', 'Tips & tricks'])
    expect(exercises.filter((e) => e.lessons.includes('distributed-transactions')).map((e) => e.slug).sort()).toEqual(['design-money-transfer', 'distributed-transactions-quiz'])
    expect(lessons.find((l) => l.slug === 'observability')).toMatchObject({ track: 'system-design', prerequisites: ['load-balancing'] })
    expect(getLessonDoc('observability')!.toc.map((t) => t.title)).toEqual(['Intuition', 'Visual', 'Example', 'Pitfalls', 'Tips & tricks'])
    expect(exercises.filter((e) => e.lessons.includes('observability')).map((e) => e.slug).sort()).toEqual(['design-checkout-slos', 'estimate-log-volume', 'observability-quiz'])
    expect(lessons.find((l) => l.slug === 'url-shortener')).toMatchObject({ track: 'system-design', prerequisites: ['caching', 'sql-vs-nosql', 'estimation'] })
    expect(getLessonDoc('url-shortener')!.toc.map((t) => t.title)).toEqual(['Intuition', 'Requirements & estimates', 'Visual', 'Design walkthrough', 'Pitfalls', 'Tips & tricks'])
    expect(exercises.filter((e) => e.lessons.includes('url-shortener')).map((e) => e.slug).sort()).toEqual(['design-pastebin', 'url-shortener-quiz'])
    expect(lessons.find((l) => l.slug === 'news-feed')).toMatchObject({ track: 'system-design', prerequisites: ['caching', 'queues-streams', 'estimation'] })
    expect(getLessonDoc('news-feed')!.toc.map((t) => t.title)).toEqual(['Intuition', 'Requirements & estimates', 'Visual', 'Design walkthrough', 'Pitfalls', 'Tips & tricks'])
    expect(exercises.filter((e) => e.lessons.includes('news-feed')).map((e) => e.slug).sort()).toEqual(['design-notification-inbox', 'news-feed-quiz'])
    expect(lessons.find((l) => l.slug === 'chat')).toMatchObject({ track: 'system-design', prerequisites: ['queues-streams', 'load-balancing', 'estimation'] })
    expect(getLessonDoc('chat')!.toc.map((t) => t.title)).toEqual(['Intuition', 'Requirements & estimates', 'Visual', 'Design walkthrough', 'Pitfalls', 'Tips & tricks'])
    expect(exercises.filter((e) => e.lessons.includes('chat')).map((e) => e.slug).sort()).toEqual(['chat-quiz', 'design-live-comments'])
    expect(lessons.find((l) => l.slug === 'video-streaming')).toMatchObject({ track: 'system-design', prerequisites: ['dns-cdn', 'queues-streams', 'estimation'] })
    expect(getLessonDoc('video-streaming')!.toc.map((t) => t.title)).toEqual(['Intuition', 'Requirements & estimates', 'Visual', 'Design walkthrough', 'Pitfalls', 'Tips & tricks'])
    expect(exercises.filter((e) => e.lessons.includes('video-streaming')).map((e) => e.slug).sort()).toEqual(['design-podcast-hosting', 'video-streaming-quiz'])
    expect(lessons.find((l) => l.slug === 'payment-system')).toMatchObject({ track: 'system-design', prerequisites: ['distributed-transactions', 'queues-streams', 'estimation'] })
    expect(getLessonDoc('payment-system')!.toc.map((t) => t.title)).toEqual(['Intuition', 'Requirements & estimates', 'Visual', 'Design walkthrough', 'Pitfalls', 'Tips & tricks'])
    expect(exercises.filter((e) => e.lessons.includes('payment-system')).map((e) => e.slug).sort()).toEqual(['design-subscription-billing', 'payment-system-quiz'])
  })
  it('ships the consistent-hashing and resilience lessons with a 5-question quiz, 8 flashcards and a design prompt each', () => {
    const { exercises, flashcards } = getCatalog()
    for (const slug of ['consistent-hashing', 'resilience']) {
      expect(exercises.find((e) => e.slug === `${slug}-quiz`), slug).toMatchObject({ type: 'quiz', lessons: [slug], ladderOrder: 1, questionCount: 5 })
      expect((exercises.find((e) => e.slug === `${slug}-quiz`) as QuizExercise).flashcardIds, slug).toHaveLength(8)
    }
    for (const [slug, lesson] of [['design-tile-cache-placement', 'consistent-hashing'], ['design-flight-search-resilience', 'resilience']]) {
      expect(exercises.find((e) => e.slug === slug), slug).toMatchObject({ type: 'design-prompt', kind: 'design', lessons: [lesson], ladderOrder: 2 })
      expect((getExerciseDoc(slug) as DesignDoc).rubricPoints, slug).toHaveLength(5)
    }
    expect(flashcards['replication-sharding-quiz#routing-buckets']).toMatchObject({ lesson: 'replication-sharding' })
    expect(flashcards['consistent-hashing-quiz#virtual-nodes']).toMatchObject({ lesson: 'consistent-hashing' })
  })

  it('has the estimation lesson in System Design Foundations with its quiz', () => {
    const { lessons, exercises } = getCatalog()
    expect(lessons.find((l) => l.slug === 'estimation')).toMatchObject({ track: 'system-design', prerequisites: ['client-server-http'], level: 'beginner' })
    expect(getLessonDoc('estimation')!.toc.map((t) => t.title)).toEqual(['Intuition', 'Visual', 'Example', 'Pitfalls', 'Tips & tricks'])
    expect(exercises.find((e) => e.slug === 'estimation-quiz')).toMatchObject({ type: 'quiz', lessons: ['estimation'], ladderOrder: 1 })
  })

  it('has a CS Fundamentals track whose lessons, tables of contents and exercises match the inventory', () => {
    const { tracks, lessons, exercises } = getCatalog()
    expect(tracks.map((t) => t.slug)).toEqual(['algorithms', 'system-design', 'cs-fundamentals'])
    const csf = tracks[2]
    // Append one entry per new lesson, in track order.
    const { lessons: all } = getCatalog()
    const prereqs = (slug: string) => all.find((l) => l.slug === slug)!.prerequisites
    expect(prereqs('bit-manipulation')).toEqual(['arrays-hashing'])
    expect(prereqs('math-geometry')).toEqual(['arrays-hashing'])
    expect(prereqs('greedy')).toEqual(['arrays-hashing'])
    expect(prereqs('intervals')).toEqual(['arrays-hashing'])
    expect(prereqs('dp-2d')).toEqual(['dp-1d'])
    expect(prereqs('recursion')).toEqual(['linked-list'])
    expect(prereqs('sorting')).toEqual(['recursion'])
    expect(prereqs('trees')).toEqual(['binary-search', 'linked-list', 'recursion'])
    expect(all.find((l) => l.slug === 'recursion')!.background).toEqual(['complexity'])
    expect(all.find((l) => l.slug === 'sorting')!.background).toEqual(['complexity'])
    expect(all.find((l) => l.slug === 'arrays-hashing')!.background).toEqual(['complexity', 'data-in-memory', 'hash-tables-trees'])
    expect(all.find((l) => l.slug === 'trees')!.background).toEqual(['hash-tables-trees'])
    expect(all.find((l) => l.slug === 'heap')!.background).toEqual(['hash-tables-trees'])
    expect(all.find((l) => l.slug === 'caching')!.background).toEqual(['memory-hierarchy'])
    expect(all.find((l) => l.slug === 'replication-sharding')!.background).toEqual(['transactions-isolation'])
    const CSF: Record<string, { prerequisites: string[]; exercises: string[] }> = {
      complexity: { prerequisites: [], exercises: ['complexity-quiz', 'diagnose-slow-growth'] },
      'data-in-memory': { prerequisites: ['complexity'], exercises: ['data-in-memory-quiz', 'diagnose-shared-mutation'] },
      'hash-tables-trees': { prerequisites: ['data-in-memory'], exercises: ['hash-tables-trees-quiz', 'diagnose-cache-slows-at-steady-size'] },
      'processes-threads': { prerequisites: ['data-in-memory'], exercises: ['processes-threads-quiz', 'diagnose-thread-pool-starvation'] },
      'cpu-scheduling': { prerequisites: ['processes-threads'], exercises: ['cpu-scheduling-quiz', 'diagnose-cpu-throttling'] },
      'virtual-memory': { prerequisites: ['processes-threads'], exercises: ['virtual-memory-quiz', 'diagnose-prefork-memory'] },
      'concurrency-primitives': { prerequisites: ['processes-threads'], exercises: ['concurrency-primitives-quiz', 'diagnose-service-hang'] },
      'tcp-ip-stack': { prerequisites: [], exercises: ['tcp-ip-stack-quiz', 'diagnose-large-responses-hang'] },
      'tcp-vs-udp': { prerequisites: ['tcp-ip-stack'], exercises: ['tcp-vs-udp-quiz', 'diagnose-slow-long-distance-upload'] },
      tls: { prerequisites: ['tcp-vs-udp'], exercises: ['tls-quiz', 'diagnose-tls-clients-fail'] },
      'http-versions': { prerequisites: ['tcp-vs-udp', 'tls'], exercises: ['http-versions-quiz', 'diagnose-uneven-backend-load'] },
      'indexes-btrees': { prerequisites: ['data-in-memory'], exercises: ['indexes-btrees-quiz', 'diagnose-slowing-bulk-import'] },
      'transactions-isolation': { prerequisites: ['indexes-btrees'], exercises: ['transactions-isolation-quiz', 'diagnose-double-booking'] },
      'query-planning': { prerequisites: ['indexes-btrees'], exercises: ['query-planning-quiz', 'diagnose-slow-login'] },
      'cpu-execution': { prerequisites: ['data-in-memory'], exercises: ['cpu-execution-quiz', 'diagnose-workers-stop-scaling-at-eight'] },
      'memory-hierarchy': { prerequisites: ['data-in-memory', 'cpu-execution'], exercises: ['memory-hierarchy-quiz', 'diagnose-counters-dont-scale'] },
      'number-representation': { prerequisites: [], exercises: ['number-representation-quiz', 'diagnose-broken-order-links'] },
      'discrete-math-essentials': { prerequisites: [], exercises: ['discrete-math-essentials-quiz', 'diagnose-skewed-coupon-codes'] },
    }
    expect(csf.modules.flatMap((m) => m.lessons)).toEqual(Object.keys(CSF))
    expect(csf.modules.flatMap((m) => m.comingSoon)).toEqual([])
    expect(Object.keys(CSF)).toHaveLength(18)
    expect(lessons.find((l) => l.slug === 'tcp-ip-stack')!.prerequisites).toEqual([])
    for (const [slug, want] of Object.entries(CSF)) {
      expect(lessons.find((l) => l.slug === slug), slug).toMatchObject({ track: 'cs-fundamentals', prerequisites: want.prerequisites })
      expect(getLessonDoc(slug)!.toc.map((t) => t.title), slug).toEqual(['Intuition', 'Visual', 'Example', 'Pitfalls', 'Tips & tricks'])
      expect(exercises.filter((e) => e.lessons.includes(slug)).map((e) => e.slug).sort(), slug).toEqual([...want.exercises].sort())
    }
  })

  const { lessons, exercises: allExercises } = getCatalog()
  const exercises = allExercises.filter(isProblem)
  const algorithms = lessons.filter((l) => l.track === 'algorithms')

  it('has 20 algorithms lessons, all at the bar, with the standard sections in order', () => {
    expect(algorithms).toHaveLength(20)
    expect([...AT_THE_BAR].sort()).toEqual(algorithms.map((l) => l.slug).sort())
    for (const l of algorithms) {
      expect(getLessonDoc(l.slug)!.toc.map((t) => t.title), l.slug).toEqual(BAR_SECTIONS)
    }
  })

  it('opens each ladder at the bar with its quiz of 5 questions and 8 flashcards', () => {
    for (const slug of AT_THE_BAR) {
      const quizSlug = `${slug}-quiz`
      const ladder = allExercises.filter((e) => e.lessons[0] === slug)
      expect(ladder[0], slug).toMatchObject({ slug: quizSlug, type: 'quiz', lessons: [slug], ladderOrder: 0, questionCount: 5 })
      expect((ladder[0] as QuizExercise).flashcardIds, slug).toHaveLength(8)
      expect((getExerciseDoc(quizSlug) as QuizDoc).questions, slug).toHaveLength(5)
      expect(ladder.slice(1).every(isProblem), slug).toBe(true)
    }
  })

  it('has 150 exercises and every ladder is numbered 1..n', () => {
    expect(exercises).toHaveLength(150)
    for (const l of lessons) {
      const orders = exercises.filter((x) => x.lessons[0] === l.slug).map((x) => x.ladderOrder).sort((a, b) => a - b)
      expect(orders, l.slug).toEqual(orders.map((_, i) => i + 1))
    }
  })

  it('gives every algorithms lesson at least 5 ladder exercises', () => {
    for (const l of algorithms) {
      expect(exercises.filter((x) => x.lessons[0] === l.slug).length, l.slug).toBeGreaterThanOrEqual(5)
    }
  })

  it('maps every quiz flashcard to its quiz and lesson by review key', () => {
    const { flashcards, exercises } = getCatalog()
    const expected = exercises.reduce((n, x) => n + (x.type === 'quiz' ? (x as QuizExercise).flashcardIds.length : 0), 0)
    expect(Object.keys(flashcards)).toHaveLength(expected)
    expect(flashcards['client-server-http-quiz#idempotent']).toMatchObject({ quiz: 'client-server-http-quiz', lesson: 'client-server-http' })
    expect(flashcards['dns-cdn-quiz#dns-ttl']).toMatchObject({ quiz: 'dns-cdn-quiz', lesson: 'dns-cdn' })
    expect(flashcards['sql-vs-nosql-quiz#index']).toMatchObject({ quiz: 'sql-vs-nosql-quiz', lesson: 'sql-vs-nosql' })
    expect(flashcards['caching-quiz#ttl']).toMatchObject({ quiz: 'caching-quiz', lesson: 'caching' })
  })

  it('uses https leetcode problem URLs', () => {
    for (const e of exercises) expect(e.url, e.slug).toMatch(/^https:\/\/leetcode\.com\/problems\/[a-z0-9-]+\/$/)
  })

  it('has URL slugs matching exercise slugs, except an explicit allow-list', () => {
    const ALLOWED: Record<string, string> = { 'two-sum-ii': 'two-sum-ii-input-array-is-sorted' }
    for (const e of exercises) {
      const urlSlug = e.url.match(/\/problems\/([a-z0-9-]+)\/$/)![1]
      expect(urlSlug, e.slug).toBe(ALLOWED[e.slug] ?? e.slug)
    }
  })
})

it('ships contributor templates with the required sections and fields', () => {
  const lesson = readFileSync('templates/lesson.mdx', 'utf8')
  for (const h of ['Intuition', 'Visual', 'Example', 'Pitfalls', 'Tips & tricks']) expect(lesson).toContain(`\n## ${h}\n`)
  const exercise = readFileSync('templates/exercise.yaml', 'utf8')
  for (const f of ['slug', 'type', 'title', 'leetcodeId', 'url', 'difficulty', 'lessons', 'ladderOrder', 'recognitionPrompt', 'hint']) {
    expect(exercise).toMatch(new RegExp(`^${f}:`, 'm'))
  }
  const required: Record<string, string[]> = {
    'templates/quiz.yaml': ['slug', 'type', 'title', 'lessons', 'ladderOrder', 'questions', 'flashcards'],
    'templates/design-prompt.yaml': ['slug', 'type', 'title', 'lessons', 'ladderOrder', 'prompt', 'rubric', 'reference'],
  }
  for (const [file, fields] of Object.entries(required)) {
    const text = readFileSync(file, 'utf8')
    for (const f of fields) expect(text, `${file} ${f}`).toMatch(new RegExp(`^${f}:`, 'm'))
  }
  const entries = (file: string, key: string) => {
    const text = readFileSync(file, 'utf8')
    const body = text.split(new RegExp(`^${key}:.*$`, 'm'))[1]?.split(/^\S/m)[0] ?? ''
    return (body.match(/^\s+- id:/gm) ?? []).length
  }
  expect(entries('templates/quiz.yaml', 'questions')).toBeGreaterThanOrEqual(3)
  expect(entries('templates/design-prompt.yaml', 'rubric')).toBeGreaterThanOrEqual(3)
})

describe('placement quizzes', () => {
  const counts = (track: string) => {
    const out: Record<string, number> = {}
    for (const q of getPlacement(track)!.questions) out[q.module] = (out[q.module] ?? 0) + 1
    return out
  }
  it('ships the planned question counts per module', () => {
    expect([...placementTracks()].sort()).toEqual(['algorithms', 'cs-fundamentals', 'system-design'])
    expect(counts('cs-fundamentals')).toEqual({ foundations: 3, 'operating-systems': 2, networking: 2, databases: 3, 'machine-math': 3 })
    expect(counts('algorithms')).toEqual({ foundations: 3, 'trees-heaps': 2, 'search-greedy': 2, 'graphs-dp': 3, 'math-bits': 2 })
    expect(counts('system-design')).toEqual({ foundations: 3, scaling: 3, advanced: 3 })
  })
  it('varies answer positions with no run of three in every file', () => {
    for (const track of placementTracks()) {
      const keys = getPlacement(track)!.questions.map((q) => q.answer)
      for (const k of [0, 1, 2, 3]) expect(keys.filter((x) => x === k).length, `${track} key ${k}`).toBeGreaterThanOrEqual(2)
      for (let i = 2; i < keys.length; i++) expect(keys[i] === keys[i - 1] && keys[i] === keys[i - 2], `${track} run at ${i}`).toBe(false)
    }
  })
})

describe('estimation drills', () => {
  const DRILLS: [string, string][] = [
    ['estimate-peak-qps', 'load-balancing'], ['estimate-photo-storage', 'sql-vs-nosql'], ['estimate-cache-memory', 'caching'],
    ['estimate-video-egress', 'dns-cdn'], ['estimate-shard-count', 'replication-sharding'], ['estimate-log-volume', 'observability'],
  ]
  it('ships six drills in the estimation ladder, each also linking its topic lesson', () => {
    const { exercises } = getCatalog()
    for (const [i, [slug, also]] of DRILLS.entries()) {
      expect(exercises.find((e) => e.slug === slug), slug).toMatchObject({ type: 'estimate', lessons: ['estimation', also], ladderOrder: i + 2 })
    }
    expect(exercises.filter((e) => e.type === 'estimate')).toHaveLength(6)
  })
  it('gives every drill 2–4 steps with its answer shown in the worked arithmetic', () => {
    for (const [slug] of DRILLS) {
      const d = getExerciseDoc(slug) as EstimateDoc
      expect(d.steps.length, slug).toBeGreaterThanOrEqual(2)
      expect(d.steps.length, slug).toBeLessThanOrEqual(4)
      for (const st of d.steps) expect(st.work, `${slug}/${st.id}`).toContain(formatAmount(st.answer, st.unit))
    }
  })
})
