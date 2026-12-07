// Charts drawn by hand with SVG and CSS - no chart library.
import { useEffect, useRef, useState } from 'react'
import { formatMoney, formatShortDate } from '../utils'

const compact = new Intl.NumberFormat('en', { notation: 'compact' })
const day = (d) => formatShortDate(`${d.date}T00:00`)   // read the API's plain date as local time

// Track the width of the chart's container so the SVG is drawn at real pixel size.
function useWidth() {
  const ref = useRef(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  return [ref, width]
}

// A round step for the y axis (1, 2, 2.5 or 5 times a power of ten).
function niceStep(roughStep) {
  if (roughStep <= 0) return 1
  const power = 10 ** Math.floor(Math.log10(roughStep))
  return [1, 2, 2.5, 5, 10].map((m) => m * power).find((step) => step >= roughStep)
}

// Revenue per day. Move the pointer (or use the arrow keys) to read a day's numbers.
// data: [{ date: '2026-06-01', revenue: 12000, tickets: 5 }, ...]
export function RevenueChart({ data }) {
  const [ref, width] = useWidth()
  const [active, setActive] = useState(null)   // index of the highlighted day

  const height = 240
  const pad = { top: 12, right: 22, bottom: 28, left: 44 }
  const innerWidth = Math.max(width - pad.left - pad.right, 1)
  const innerHeight = height - pad.top - pad.bottom

  // at least Rs 1,000 tall, so a chart with no sales yet still gets whole-rupee grid lines
  const peak = Math.max(...data.map((d) => d.revenue), 1000)
  const step = niceStep(peak / 4)
  const ticks = Array.from({ length: Math.ceil(peak / step) + 1 }, (_, i) => i * step)
  const top = ticks[ticks.length - 1]

  const x = (i) => pad.left + (i * innerWidth) / (data.length - 1)
  const y = (value) => pad.top + innerHeight * (1 - value / top)
  const line = data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.revenue).toFixed(1)}`).join(' ')
  const baseline = y(0)
  const labelEvery = width < 520 ? 4 : 2
  const clamp = (i) => Math.min(Math.max(i, 0), data.length - 1)

  function handlePointer(event) {
    const box = event.currentTarget.getBoundingClientRect()
    setActive(clamp(Math.round(((event.clientX - box.left - pad.left) / innerWidth) * (data.length - 1))))
  }

  function handleKey(event) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    setActive(clamp((active ?? data.length - 1) + (event.key === 'ArrowLeft' ? -1 : 1)))
  }

  const point = active === null ? null : data[active]

  return (
    <div className="chart" ref={ref}>
      {width > 0 && (
        <svg width={width} height={height} role="img" tabIndex={0}
             aria-label="Line chart of revenue per day for the last 14 days. Use the left and right arrow keys to read each day."
             onPointerMove={handlePointer} onPointerLeave={() => setActive(null)}
             onFocus={() => setActive(data.length - 1)} onBlur={() => setActive(null)} onKeyDown={handleKey}>
          {ticks.map((tick) => (
            <g key={tick}>
              <line className="chart-grid" x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} />
              <text className="chart-tick" x={pad.left - 8} y={y(tick)} dy="0.32em" textAnchor="end">
                {compact.format(tick)}
              </text>
            </g>
          ))}
          {data.map((d, i) => (data.length - 1 - i) % labelEvery === 0 && (
            <text key={d.date} className="chart-tick" x={x(i)} y={height - 8} textAnchor="middle">
              {day(d)}
            </text>
          ))}
          <path className="chart-area" d={`${line} L${x(data.length - 1)},${baseline} L${x(0)},${baseline} Z`} />
          <path className="chart-line" d={line} />
          {point && (
            <>
              <line className="chart-crosshair" x1={x(active)} x2={x(active)} y1={pad.top} y2={baseline} />
              <circle className="chart-dot" cx={x(active)} cy={y(point.revenue)} r="5" />
            </>
          )}
        </svg>
      )}
      {point && (
        <div className="chart-tooltip"
             style={{ left: Math.min(Math.max(x(active), 84), width - 84), top: y(point.revenue) }}>
          <strong>{point.revenue ? formatMoney(point.revenue) : 'Rs 0'}</strong>
          <span>
            {day(point)} · {point.tickets} ticket{point.tickets === 1 ? '' : 's'}
          </span>
        </div>
      )}
      <details className="chart-table">
        <summary>View as table</summary>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Date</th><th className="num">Revenue</th><th className="num">Tickets</th></tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.date}>
                  <td>{day(d)}</td>
                  <td className="num">{d.revenue ? formatMoney(d.revenue) : 'Rs 0'}</td>
                  <td className="num">{d.tickets}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}

// Horizontal bars, one per item, each labelled with its value.
// items: [{ label, value, note }] - the note appears in the hover / focus tooltip.
export function BarList({ items, unit }) {
  const max = Math.max(...items.map((item) => item.value), 1)

  return (
    <ul className="bars">
      {items.map((item) => (
        <li key={item.label} tabIndex={0}>
          <span className="bar-label">{item.label}</span>
          <span className="bar-value">{item.value}</span>
          <span className="bar-track">
            <span className="bar" style={{ width: `${(item.value / max) * 100}%` }} />
          </span>
          <span className="bar-tip" role="tooltip">
            <strong>
              {item.value} {unit}
            </strong>
            {item.note && <span>{item.note}</span>}
          </span>
        </li>
      ))}
    </ul>
  )
}
