import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useLanguage } from '../contexts/LanguageContext'
import type { MonthlyTotal } from '../types'

const COLORS = ['#701a1a', '#d48a17', '#32684f', '#9a8872', '#bc5e57', '#eec052']

export function CashflowChart({
  data,
  height = 280,
  showLegend = true,
}: {
  data: MonthlyTotal[]
  height?: number
  showLegend?: boolean
}) {
  const { t, money } = useLanguage()
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 10, right: 8, left: -18, bottom: 0 }} barGap={4}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fontSize: 10, fill: 'var(--chart-axis)', fontWeight: 600 }}
          axisLine={false}
          tickLine={false}
          dy={8}
        />
        <YAxis
          tick={{ fontSize: 10, fill: 'var(--chart-tick)' }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(value) => `₹${value}`}
        />
        <Tooltip
          cursor={{ fill: 'var(--chart-cursor)' }}
          content={({ active, payload, label }) => {
            if (!active || !payload?.length) return null
            return (
              <div className="rounded-xl border border-cream-300 bg-white px-3 py-2 text-xs shadow-lg">
                <p className="mb-1.5 font-bold text-stone-800">{label}</p>
                {payload.map((item: any) => (
                  <p key={item.dataKey} className="flex items-center gap-2 text-stone-600">
                    <span
                      className="h-2 w-2 rounded-sm"
                      style={{ backgroundColor: item.color }}
                    />
                    {item.dataKey === 'income' ? t('transparency.income') : t('transparency.expenses')}:{' '}
                    <span className="font-semibold text-stone-800">{money(item.value)}</span>
                  </p>
                ))}
              </div>
            )
          }}
        />
        <Bar
          dataKey="income"
          name={t('transparency.income')}
          fill="var(--chart-income)"
          radius={[5, 5, 0, 0]}
          maxBarSize={30}
        />
        <Bar
          dataKey="expenses"
          name={t('transparency.expenses')}
          fill="#d48a17"
          radius={[5, 5, 0, 0]}
          maxBarSize={30}
        />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function ExpenseDonut({
  data,
  height = 220,
}: {
  data: { category: string; amount: number }[]
  height?: number
}) {
  const { money, t } = useLanguage()
  if (!data.length) {
    return (
      <div
        className="flex items-center justify-center text-xs text-stone-400"
        style={{ height }}
      >
        {t('transparency.noExpenses')}
      </div>
    )
  }
  return (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Pie
          data={data}
          dataKey="amount"
          nameKey="category"
          cx="50%"
          cy="50%"
          innerRadius={55}
          outerRadius={85}
          paddingAngle={3}
          stroke="none"
        >
          {data.map((entry, index) => (
            <Cell key={entry.category} fill={COLORS[index % COLORS.length]} />
          ))}
        </Pie>
        <Tooltip
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null
            const item: any = payload[0]
            return (
              <div className="rounded-xl border border-cream-300 bg-white px-3 py-2 text-xs shadow-lg">
                <p className="font-bold text-stone-800">{item.name}</p>
                <p className="text-stone-600">{money(item.value)}</p>
              </div>
            )
          }}
        />
      </PieChart>
    </ResponsiveContainer>
  )
}

export function ExpenseLegend({
  data,
}: {
  data: { category: string; amount: number }[]
}) {
  const { money } = useLanguage()
  const total = data.reduce((sum, item) => sum + Number(item.amount), 0)
  return (
    <div className="space-y-2.5">
      {data.slice(0, 6).map((item, index) => (
        <div key={item.category} className="flex items-center gap-3">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-sm"
            style={{ backgroundColor: COLORS[index % COLORS.length] }}
          />
          <span className="flex-1 truncate text-xs font-medium text-stone-600">
            {item.category}
          </span>
          <span className="text-xs font-bold text-stone-800">{money(item.amount)}</span>
          <span className="w-9 text-right text-[10px] text-stone-400">
            {total ? Math.round((Number(item.amount) / total) * 100) : 0}%
          </span>
        </div>
      ))}
    </div>
  )
}
