import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  BarChart, Bar, Cell, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, ReferenceLine,
} from 'recharts'
import { ChartTooltip } from './ui'
import { LEVELS, LEVEL_KEYS, levelOf } from '../lib/utils'

const axis = { fontSize: 11, fill: '#6b8a8c' }

export function TrendChart({ data, height = 220 }) {
  const min = Math.max(0, Math.floor(Math.min(...data.map((d) => d.rata), 100) / 10) * 10 - 10)
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id="trendLine" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#26aaa4" /><stop offset="1" stopColor="#7c6cf0" />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 6" stroke="rgba(18,54,59,0.1)" vertical={false} />
        <XAxis dataKey="bulan" tick={axis} axisLine={false} tickLine={false} />
        <YAxis domain={[min, 100]} tick={axis} axisLine={false} tickLine={false} />
        <ReferenceLine y={75} stroke="#f27a85" strokeDasharray="4 4" label={{ value: 'KKM 75', fontSize: 10, fill: '#e05563', position: 'insideTopRight' }} />
        <Tooltip content={<ChartTooltip />} />
        <Line type="monotone" dataKey="rata" name="Rata-rata" stroke="url(#trendLine)" strokeWidth={3}
          dot={{ r: 4, fill: '#fff', stroke: '#1a8f8c', strokeWidth: 2 }} activeDot={{ r: 6 }} />
      </LineChart>
    </ResponsiveContainer>
  )
}

/** Bar horizontal; data: [{nama, rata}] */
export function ScoreBars({ data, height }) {
  const h = height ?? Math.max(160, data.length * 38 + 20)
  return (
    <ResponsiveContainer width="100%" height={h}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }} barCategoryGap={8}>
        <CartesianGrid strokeDasharray="3 6" stroke="rgba(18,54,59,0.08)" horizontal={false} />
        <XAxis type="number" domain={[0, 100]} tick={axis} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey="nama" width={130} tick={{ ...axis, fill: '#2d5357' }} axisLine={false} tickLine={false} />
        <ReferenceLine x={75} stroke="#f27a85" strokeDasharray="4 4" />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(255,255,255,0.4)' }} />
        <Bar dataKey="rata" name="Rata-rata" radius={[0, 8, 8, 0]} maxBarSize={18}>
          {data.map((d, i) => <Cell key={i} fill={LEVELS[levelOf(d.rata) ?? 'cukup'].color} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

/** Radar; data: [{kategori, skor}] */
export function KategoriRadar({ data, height = 260 }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <RadarChart data={data} outerRadius="72%">
        <defs>
          <linearGradient id="radarFill" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#26aaa4" stopOpacity={0.55} /><stop offset="1" stopColor="#7c6cf0" stopOpacity={0.4} />
          </linearGradient>
        </defs>
        <PolarGrid stroke="rgba(18,54,59,0.12)" />
        <PolarAngleAxis dataKey="kategori" tick={{ fontSize: 11.5, fill: '#2d5357' }} />
        <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
        <Radar name="KKM" dataKey="kkm" stroke="#f27a85" strokeDasharray="4 4" fill="none" />
        <Radar name="Skor" dataKey="skor" stroke="#1a8f8c" strokeWidth={2} fill="url(#radarFill)" />
        <Tooltip content={<ChartTooltip />} />
      </RadarChart>
    </ResponsiveContainer>
  )
}

/** Bar statistik level ala "Games statistic" */
export function LevelStat({ counts }) {
  const total = LEVEL_KEYS.reduce((s, k) => s + counts[k], 0)
  return (
    <div>
      <div className="stack-bar">
        {total === 0 && <span style={{ flex: 1, background: 'rgba(18,54,59,0.08)' }} />}
        {LEVEL_KEYS.map((k) => counts[k] > 0 && (
          <span key={k} style={{ flex: counts[k], background: LEVELS[k].color }} title={`${LEVELS[k].label}: ${counts[k]}`} />
        ))}
      </div>
      <div className="stat-strip">
        {LEVEL_KEYS.map((k) => (
          <div key={k}>
            <small>{LEVELS[k].label}</small>
            <b style={{ color: LEVELS[k].color }}>{counts[k]}</b>
          </div>
        ))}
      </div>
    </div>
  )
}
