import { readFile, writeFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const dataDir = join(root, 'data')
const sourceBase =
  'https://raw.githubusercontent.com/honxinn/workday-cn/main/src/holidays'

const eventIdFor = date => `china-makeup-workday-${date}`

const parseWorkdays = source => {
  const match = source.match(/WORKDAYS_\d+\s*=\s*\[([\s\S]*?)\]/)
  if (!match) throw new Error('WORKDAYS export was not found')
  return [...match[1].matchAll(/'(\d{4}-\d{2}-\d{2})'/g)].map(m => m[1])
}

const dateParts = date => date.split('-').map(Number)

const dateString = parts =>
  parts.map(value => String(value).padStart(2, '0')).join('-')

const nextDateParts = date => {
  const [year, month, day] = dateParts(date)
  const next = new Date(Date.UTC(year, month - 1, day + 1))
  return [next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate()]
}

const isDateInCalendarYear = (date, academicYear) => {
  const year = Number(date.slice(0, 4))
  return year === academicYear || year === academicYear + 1
}

const eventFor = date => {
  const start = dateParts(date)
  const end = nextDateParts(date)
  return `    {
      "id": "${eventIdFor(date)}",
      "title": "[全国调休补班候选] 法定节假日调休补班",
      "description": "候选数据来自 workday-cn（${sourceBase}/${date.slice(0, 4)}.js），需核对武汉大学当年校历后再合入正式数据。",
      "start": [${start.join(', ')}],
      "end": [${end.join(', ')}],
      "busyStatus": "BUSY"
    }`
}

const sourceForYear = async year => {
  const response = await fetch(`${sourceBase}/${year}.js`)
  if (response.status === 404) return []
  if (!response.ok) {
    throw new Error(`Failed to fetch ${year}: ${response.status}`)
  }
  return parseWorkdays(await response.text())
}

const files = (await readdir(dataDir))
  .filter(file => /^\d{4}-\d{4}\.json$/.test(file))
  .sort()

const years = new Set()
for (const file of files) {
  const academicYear = Number(file.slice(0, 4))
  years.add(academicYear)
  years.add(academicYear + 1)
}

const workdays = new Set()
for (const year of [...years].sort()) {
  for (const date of await sourceForYear(year)) workdays.add(date)
}

let changedFiles = 0
let addedEvents = 0
for (const file of files) {
  const academicYear = Number(file.slice(0, 4))
  const path = join(dataDir, file)
  const raw = await readFile(path, 'utf8')
  const data = JSON.parse(raw)
  const existingIds = new Set(data.events.map(event => event.id))
  const existingDates = new Set(
    data.events
      .filter(event => event.busyStatus === 'BUSY')
      .map(event => dateString(event.start)),
  )
  const additions = [...workdays]
    .filter(date => isDateInCalendarYear(date, academicYear))
    .filter(date => !existingIds.has(eventIdFor(date)))
    .filter(date => !existingDates.has(date))
    .sort()

  if (additions.length === 0) continue
  const serialized = additions.map(eventFor).join(',\n')
  const marker = '\n  ],\n  "semesters"'
  if (!raw.includes(marker)) {
    throw new Error(`${file}: events/semesters boundary was not found`)
  }
  await writeFile(
    path,
    raw.replace(marker, `,\n${serialized}${marker}`),
  )
  changedFiles++
  addedEvents += additions.length
  console.log(`${file}: added ${additions.length} candidate event(s)`)
}

console.log(`Changed ${changedFiles} file(s), added ${addedEvents} candidate event(s).`)
