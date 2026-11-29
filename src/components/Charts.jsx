import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  BarChart, Bar, Cell, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, ReferenceLine,
} from 'recharts'
import { ChartTooltip } from './ui'
import { scoreTone, TONE_COLOR } from '../lib/utils'

const axis = { fontSize: 11, fill: '#6b8a8c' }
export const SERIES = ['#1a8f8c', '#7c6cf0', '#f5a524', '#ee5fa7', '#5b8def', '#14a39a']

/** data: [{bulan|label, rata, ...}]; lines: [{key, name, color}] */
export function TrendChart({ data, height = 230, xKey = 'bulan', lines = [{ key: 'rata', name: 'Rata-rata' }], kkm = 75 }) {
  const vals = data.flatMap((d) => lines.map((l) => d[l.key])).filter((v) => v != null)
  const min = Math.max(0, Math.floor(Math.min(...vals, 100) / 10) * 10 - 10)
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 6" stroke="rgba(18,54,59,0.1)" vertical={false} />
        <XAxis dataKey={xKey} tick={axis} axisLine={false} tickLine={false} />
        <YAxis domain={[min, 100]} tick={axis} axisLine={false} tickLine={false} />
        {kkm && <ReferenceLine y={kkm} stroke="#f27a85" strokeDasharray="4 4" label={{ value: `KKM ${kkm}`, fontSize: 10, fill: '#e05563', position: 'insideTopRight' }} />}
        <Tooltip content={<ChartTooltip />} />
        {lines.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {lines.map((l, i) => (
          <Line key={l.key} type="monotone" dataKey={l.key} name={l.name} stroke={l.color ?? SERIES[i]} strokeWidth={3} connectNulls
            dot={{ r: 4, fill: '#fff', stroke: l.color ?? SERIES[i], strokeWidth: 2 }} activeDot={{ r: 6 }} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  )
}

/** Bar horizontal berwarna sesuai capaian; data: [{nama, rata, kkm?}] */
export function ScoreBars({ data, height, labelWidth = 140 }) {
  const h = height ?? Math.max(160, data.length * 34 + 20)
  return (
    <ResponsiveContainer width="100%" height={h}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }} barCategoryGap={8}>
        <CartesianGrid strokeDasharray="3 6" stroke="rgba(18,54,59,0.08)" horizontal={false} />
        <XAxis type="number" domain={[0, 100]} tick={axis} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey="nama" width={labelWidth} tick={{ ...axis, fill: '#2d5357' }} axisLine={false} tickLine={false} />
        <ReferenceLine x={75} stroke="#f27a85" strokeDasharray="4 4" />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(255,255,255,0.4)' }} />
        <Bar dataKey="rata" name="Rata-rata" radius={[0, 8, 8, 0]} maxBarSize={18}>
          {data.map((d, i) => <Cell key={i} fill={TONE_COLOR[scoreTone(d.rata, d.kkm ?? 75) ?? 'cukup']} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

/** Bar vertikal multi-seri; data: [{label, a, b}], bars: [{key,name,color}] */
export function GroupBars({ data, bars, height = 240, domain = [0, 100], xKey = 'label', suffix = '' }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 6" stroke="rgba(18,54,59,0.08)" vertical={false} />
        <XAxis dataKey={xKey} tick={axis} axisLine={false} tickLine={false} />
        <YAxis domain={domain} tick={axis} axisLine={false} tickLine={false} />
        <Tooltip content={<ChartTooltip suffix={suffix} />} cursor={{ fill: 'rgba(255,255,255,0.4)' }} />
        {bars.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {bars.map((b, i) => <Bar key={b.key} dataKey={b.key} name={b.name} fill={b.color ?? SERIES[i]} radius={[6, 6, 0, 0]} maxBarSize={28} />)}
      </BarChart>
    </ResponsiveContainer>
  )
}

/** Radar; data: [{label, skor, kkm}] */
export function SkillRadar({ data, height = 260 }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <RadarChart data={data} outerRadius="72%">
        <defs>
          <linearGradient id="radarFill" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#26aaa4" stopOpacity={0.55} /><stop offset="1" stopColor="#7c6cf0" stopOpacity={0.4} />
          </linearGradient>
        </defs>
        <PolarGrid stroke="rgba(18,54,59,0.12)" />
        <PolarAngleAxis dataKey="label" tick={{ fontSize: 11, fill: '#2d5357' }} />
        <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
        <Radar name="Standar" dataKey="kkm" stroke="#f27a85" strokeDasharray="4 4" fill="none" />
        <Radar name="Capaian" dataKey="skor" stroke="#1a8f8c" strokeWidth={2} fill="url(#radarFill)" />
        <Tooltip content={<ChartTooltip />} />
      </RadarChart>
    </ResponsiveContainer>
  )
}

/** Bar bertumpuk ala "Games statistic"; items: [{label, value, color}] */
export function StackStat({ items }) {
  const total = items.reduce((s, i) => s + i.value, 0)
  return (
    <div>
      <div className="stack-bar">
        {total === 0 && <span style={{ flex: 1, background: 'rgba(18,54,59,0.08)' }} />}
        {items.map((i) => i.value > 0 && <span key={i.label} style={{ flex: i.value, background: i.color }} title={`${i.label}: ${i.value}`} />)}
      </div>
      <div className="stat-strip" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
        {items.map((i) => (
          <div key={i.label}><small>{i.label}</small><b style={{ color: i.color }}>{i.value}</b></div>
        ))}
      </div>
    </div>
  )
}
